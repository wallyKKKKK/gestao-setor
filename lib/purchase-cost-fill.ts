export const DEFAULT_BLOCKED_COST_SUPPLIERS = [
  'CELIDONIO E OLIVO FARMACIA LTDA',
  'R. O. MARTINS PEREIRA & CIA LTDA',
];

export function normalizeCostProduct(value: unknown) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

export function normalizeCostSupplier(value: unknown) {
  return normalizeCostProduct(value).replace(/&/g, ' E ').replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\bCIA\b/g, 'COMPANHIA').replace(/\b(LTDA|LIMITADA|EIRELI|EPP|ME)\b/g, '').replace(/\s/g, '');
}

const headerKey = (value: unknown) => normalizeCostProduct(value).replace(/[^A-Z0-9]/g, '');
export type CostColumns = { product: number; cost: number; supplier: number; date: number };

export function findCostHeader(rows: unknown[][]) {
  for (let row = 0; row < Math.min(30, rows.length); row++) {
    const keys = rows[row].map(headerKey);
    const columns: CostColumns = {
      product: keys.findIndex(key => key === 'PRODUTO'),
      cost: keys.findIndex(key => key === 'CUSTO'),
      supplier: keys.findIndex(key => ['FORNECEDOR', 'FORNECEDORNF'].includes(key)),
      date: keys.findIndex(key => ['DATANF', 'DATANOTA', 'DATA'].includes(key)),
    };
    if (Object.values(columns).every(index => index >= 0)) return { row, columns };
  }
  return null;
}

export function findOrderHeader(rows: unknown[][]) {
  for (let row = 0; row < Math.min(30, rows.length); row++) {
    const product = rows[row].findIndex(value => ['PRODUTO', 'EMBALAGEM', 'DESCRICAO', 'DESCRICAODOPRODUTO'].includes(headerKey(value)));
    if (product >= 0) return { row, product, target: rows[row].findIndex(value => ['PRECOCOMPRA', 'PRECODECOMPRA', 'CUSTO'].includes(headerKey(value))) };
  }
  return null;
}

export function roundCostToCents(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const [coefficient, exponent = '0'] = String(value).split('e');
  const cents = Math.round(Number(`${coefficient}e${Number(exponent) + 2}`));
  return Number.isSafeInteger(cents) && cents > 0 ? cents / 100 : null;
}

export function importedUnitCost(value: unknown): number | null {
  if (typeof value === 'number') return roundCostToCents(value);
  let text = String(value ?? '').trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!/^\d+(?:[.,]\d+)*$/.test(text)) return null;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  const number = Number(text);
  return roundCostToCents(number);
}

export function importedInvoiceDate(value: unknown, date1904 = false): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    const date = new Date(Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30) + Math.floor(value) * 86400000);
    if (date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 2200) return null;
    return date.toISOString().slice(0, 10);
  }
  const text = String(value ?? '').trim();
  const br = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (!br && !iso) return null;
  const [year, month, day] = br ? [Number(br[3]), Number(br[2]), Number(br[1])] : [Number(iso![1]), Number(iso![2]), Number(iso![3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2200 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

export type ImportedCostRecord = { row: number; product: string; cost: number | null; supplier: string; date: string | null };
export function readCostRecords(rows: unknown[][], header: { row: number; columns: CostColumns }, date1904 = false) {
  return rows.slice(header.row + 1).flatMap((cells, index): ImportedCostRecord[] => {
    const product = String(cells[header.columns.product] ?? '').trim();
    if (!product) return [];
    return [{ row: header.row + index + 2, product, cost: importedUnitCost(cells[header.columns.cost]), supplier: String(cells[header.columns.supplier] ?? '').trim(), date: importedInvoiceDate(cells[header.columns.date], date1904) }];
  });
}

export type OrderCostItem = { row: number; product: string; current: unknown; formula: boolean; merged: boolean };
export type CostFillStatus = 'ready' | 'missing' | 'blocked' | 'conflict' | 'invalid' | 'protected' | 'kept';
export type CostFillResult = OrderCostItem & { status: CostFillStatus; cost: number | null; date: string | null; supplier: string; detail: string };
export type CostResolution = { mode: 'history'; recordRow: number } | { mode: 'manual'; cost: number } | { mode: 'keep' };

export function costResolutionChoices(product: string, records: ImportedCostRecord[], blockedSuppliers: string[]) {
  const key = normalizeCostProduct(product);
  const blocked = new Set(blockedSuppliers.map(normalizeCostSupplier));
  return records.map(record => ({ ...record, cost: record.cost === null ? null : roundCostToCents(record.cost) })).filter(record => normalizeCostProduct(record.product) === key && record.cost !== null && record.supplier && !blocked.has(normalizeCostSupplier(record.supplier)))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.row - b.row);
}

export function compareOrderCosts(items: OrderCostItem[], records: ImportedCostRecord[], blockedSuppliers: string[], corrections: Record<number, CostResolution> = {}) {
  records = records.map(record => ({ ...record, cost: record.cost === null ? null : roundCostToCents(record.cost) }));
  const blockedKeys = new Set(blockedSuppliers.map(normalizeCostSupplier).filter(Boolean));
  const all = new Map<string, ImportedCostRecord[]>();
  let blockedCount = 0;
  for (const record of records) {
    const key = normalizeCostProduct(record.product);
    const list = all.get(key) ?? [];
    list.push(record);
    all.set(key, list);
    if (blockedKeys.has(normalizeCostSupplier(record.supplier))) blockedCount++;
  }
  // Resolve once per product: store lines in the order can repeat the same item.
  const resolved = new Map<string, Pick<CostFillResult, 'status' | 'cost' | 'date' | 'supplier' | 'detail'>>();
  const automaticRows: CostFillResult[] = items.map(item => {
    const empty = { cost: null, date: null, supplier: '' };
    if (item.formula || item.merged) return { ...item, ...empty, status: 'protected', detail: item.formula ? 'A célula de destino contém fórmula; valor preservado.' : 'A célula de destino é mesclada; valor preservado.' };
    const key = normalizeCostProduct(item.product);
    const cached = resolved.get(key);
    if (cached) return { ...item, ...cached };
    const matches = all.get(key) ?? [];
    const allowed = matches.filter(record => !blockedKeys.has(normalizeCostSupplier(record.supplier)));
    let result: Pick<CostFillResult, 'status' | 'cost' | 'date' | 'supplier' | 'detail'>;
    if (!matches.length) result = { ...empty, status: 'missing', detail: 'Produto não encontrado pelo nome exato no histórico.' };
    else if (!allowed.length) result = { ...empty, status: 'blocked', detail: 'Histórico encontrado apenas em fornecedores bloqueados.' };
    else if (allowed.some(record => !record.date)) result = { ...empty, status: 'invalid', detail: 'Há data NF inválida no histórico deste produto; não foi possível garantir a compra mais recente.' };
    else {
      const date = allowed.reduce((last, record) => record.date! > last ? record.date! : last, '');
      const latest = allowed.filter(record => record.date === date);
      const suppliers = [...new Set(latest.map(record => record.supplier))].join(' / ');
      if (latest.some(record => record.cost === null || !record.supplier)) result = { cost: null, date, supplier: suppliers, status: 'invalid', detail: 'Custo ou fornecedor ausente/inválido na data mais recente.' };
      else if (latest.some(record => Math.abs(record.cost! - latest[0].cost!) > 1e-8)) result = { cost: null, date, supplier: suppliers, status: 'conflict', detail: 'Há custos diferentes na mesma data NF mais recente.' };
      else result = { cost: latest[0].cost, date, supplier: suppliers, status: 'ready', detail: 'Custo da compra mais recente, após excluir fornecedores bloqueados.' };
    }
    resolved.set(key, result);
    return { ...item, ...result };
  });
  const recordsByRow = new Map(records.map(record => [record.row, record]));
  const rows: CostFillResult[] = automaticRows.map(row => {
    const correction = corrections[row.row];
    if (!correction || row.formula || row.merged) return row;
    if (correction.mode === 'keep') return { ...row, status: 'kept', cost: null, date: null, supplier: '', detail: 'Valor original mantido por decisão manual; esta célula não será alterada.' };
    if (correction.mode === 'manual' && roundCostToCents(correction.cost) !== null) return { ...row, status: 'ready', cost: roundCostToCents(correction.cost), date: null, supplier: 'Informado manualmente', detail: 'Custo unitário confirmado manualmente para esta linha.' };
    if (correction.mode === 'history') {
      const record = recordsByRow.get(correction.recordRow);
      if (record && normalizeCostProduct(record.product) === normalizeCostProduct(row.product) && record.cost !== null && Number.isFinite(record.cost) && record.cost > 0 && record.supplier && !blockedKeys.has(normalizeCostSupplier(record.supplier))) {
        return { ...row, status: 'ready', cost: record.cost, date: record.date, supplier: record.supplier, detail: `Custo escolhido manualmente na linha ${record.row} do histórico.${record.date ? '' : ' Data NF inválida no registro de origem.'}` };
      }
    }
    return { ...row, status: 'invalid', cost: null, detail: 'A correção não é mais válida. Revise o custo e os bloqueios antes de exportar.' };
  });
  return { rows, blockedCount, ready: rows.filter(row => row.status === 'ready').length, kept: rows.filter(row => row.status === 'kept').length, pending: rows.filter(row => row.status !== 'ready' && row.status !== 'kept').length };
}
