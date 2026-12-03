export type OrderDecision = 'buy' | 'shortage' | 'review';
export type SignalDecision = OrderDecision | 'ignore';
export const DEFAULT_SHORTAGE_TERMS = ['ruptura', 'rupturado', 'sem estoque', 's/ estoque', 'não tem', 'não temos', 'não disponível', 'indisponível', 'em falta', 'falta', 'sem produto', 'sem saldo'];
const AVAILABLE_TERMS = ['ok', 'disponível', 'em estoque', 'tem', 'atendido', 'disponível para compra'];
export const orderTextKey = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const storeKey = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();
export const cnpjText = (value: unknown) => String(value ?? '').replace(/[.\s/\-]/g, '');
export const validA7Cnpj = (value: string) => /^\d{14}$/.test(value) && !/^(\d)\1{13}$/.test(value);
export const validA7Barcode = (value: string) => /^\d{8,14}$/.test(value);
export type A7RegisteredStore = { name: string; code: string; cnpj: string; is_active: boolean };

export function registeredStoreCnpjs(branches: A7RegisteredStore[], additional = new Map<string, Set<string>>()) {
  const result = new Map<string, Set<string>>();
  const add = (alias: string, cnpj: string) => {
    const key = storeKey(alias);
    if (!key || !validA7Cnpj(cnpj)) return;
    const values = result.get(key) ?? new Set<string>();
    values.add(cnpj); result.set(key, values);
  };
  for (const branch of branches) {
    if (!branch.is_active) continue;
    const cnpj = cnpjText(branch.cnpj);
    for (const alias of [branch.name, branch.code, branch.code && branch.name ? `${branch.code} - ${branch.name}` : '']) add(alias, cnpj);
  }
  for (const [alias, values] of additional) for (const cnpj of values) add(alias, cnpj);
  return result;
}
const termCache = new WeakMap<string[], Set<string>>();
const availableKeys = new Set(AVAILABLE_TERMS.map(orderTextKey));

export function orderNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  let text = String(value ?? '').trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!/^\d+(?:[.,]\d+)*$/.test(text)) return null;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function orderQuantity(value: unknown) {
  if (typeof value === 'string' && /^\d{1,3}(\.\d{3})+$/.test(value.trim())) return null;
  return orderNumber(value);
}

export type A7Columns = { product: number; store: number; barcode: number; quantity: number; price: number };
export function detectA7Order(rows: unknown[][]) {
  for (let header = 0; header < Math.min(rows.length, 30); header++) {
    const keys = rows[header].map(orderTextKey);
    const columns: A7Columns = {
      product: keys.findIndex(key => ['PRODUTO', 'EMBALAGEM', 'DESCRICAO'].includes(key)),
      store: keys.findIndex(key => ['CNPJ', 'CNPJLOJA', 'APELIDOUNNEG', 'APELIDOUNNEGOCIO', 'LOJA', 'FILIAL', 'UNNEG'].includes(key)),
      barcode: keys.findIndex(key => ['EAN', 'CODIGOBARRAS', 'CODDEBARRAS', 'CODIGODEBARRAS', 'GTIN'].includes(key)),
      quantity: keys.findIndex(key => ['QTD', 'QTDE', 'QUANTIDADE', 'QTDPEDIDA'].includes(key)),
      price: keys.findIndex(key => ['PRECOCOMPRA', 'PRECODECOMPRA', 'PRECOUNITARIO', 'CUSTO', 'PRECO'].includes(key)),
    };
    if (columns.barcode >= 0 && columns.quantity >= 0) {
      // A store name is generally more useful than the ERP's numeric store code.
      const preferred = keys.findIndex(key => ['CNPJ', 'CNPJLOJA', 'APELIDOUNNEG', 'APELIDOUNNEGOCIO', 'LOJA', 'FILIAL'].includes(key));
      if (preferred >= 0) columns.store = preferred;
      return { header, columns };
    }
  }
  return null;
}

export function classifyOrderText(value: unknown, terms = DEFAULT_SHORTAGE_TERMS): OrderDecision | null {
  const text = orderTextKey(value);
  if (!text) return null;
  let keys = termCache.get(terms);
  if (!keys) { keys = new Set(terms.map(orderTextKey)); termCache.set(terms, keys); }
  if (keys.has(text)) return 'shortage';
  if (availableKeys.has(text)) return 'buy';
  return null;
}

export type OrderColor = { row: number; column: number; kind: 'font' | 'fill'; color: string };
export const colorSignalKey = (mark: Pick<OrderColor, 'kind' | 'color'>) => `${mark.kind}:${mark.color}`;
export type A7SourceLine = { row: number; product: string; store: string; barcode: string; quantity: unknown; value: number | null; price: number | null; priceMode: 'unit' | 'total'; textSignals: Array<{ column: number; text: string; reviewUnknown: boolean }>; colors: OrderColor[] };
export type A7ReviewedLine = A7SourceLine & { cnpj: string; amount: number | null; decision: OrderDecision; valid: boolean; reasons: string[]; errors: string[]; units: number | null };
export type A7Rules = { terms: string[]; colors: Record<string, SignalDecision> };
export type A7LineEdit = { decision?: OrderDecision; barcode?: string; quantity?: string };

export function readA7Lines(rows: unknown[][], header: number, columns: A7Columns, marks: OrderColor[], priceMode: 'unit' | 'total'): A7SourceLine[] {
  const responseColumns = new Set((rows[header] ?? []).flatMap((label, column) =>
    ['RETORNO', 'RESPOSTA', 'STATUS', 'SITUACAO', 'DISPONIBILIDADE', 'OBSERVACAO', 'OBSERVACOES', 'OBS', 'MOTIVO'].includes(orderTextKey(label)) ? [column] : []));
  const marksByRow = new Map<number, OrderColor[]>();
  for (const mark of marks) { const list = marksByRow.get(mark.row) ?? []; list.push(mark); marksByRow.set(mark.row, list); }
  return rows.slice(header + 1).flatMap((cells, index): A7SourceLine[] => {
    const product = String(cells[columns.product] ?? '').trim();
    const barcode = String(cells[columns.barcode] ?? '').trim();
    const quantity = cells[columns.quantity];
    if ((!product && !barcode && (quantity === null || quantity === undefined || quantity === '')) || /^(TOTAL(?: GERAL)?|SUBTOTAL)$/i.test(product)) return [];
    const number = orderQuantity(quantity);
    const price = orderNumber(cells[columns.price]);
    const row = header + index + 2;
    return [{ row, product, store: String(cells[columns.store] ?? '').trim(), barcode, quantity, price: price !== null && price >= 0 ? price : null, priceMode,
      value: price !== null && price >= 0 && (priceMode === 'total' || (number !== null && number > 0)) ? (priceMode === 'total' ? price : price * number!) : null,
      textSignals: cells.flatMap((cell, column) => { const text = String(cell ?? '').trim(); return text ? [{ column, text, reviewUnknown: responseColumns.has(column) }] : []; }),
      colors: marksByRow.get(row) ?? [],
    }];
  });
}

export function readStoreCnpjs(rows: unknown[][], header: number, keyColumn: number, cnpjColumn: number) {
  const map = new Map<string, Set<string>>();
  for (const cells of rows.slice(header + 1)) {
    const key = storeKey(cells[keyColumn]); const cnpj = cnpjText(cells[cnpjColumn]);
    if (!key || !validA7Cnpj(cnpj)) continue;
    const values = map.get(key) ?? new Set<string>(); values.add(cnpj); map.set(key, values);
  }
  return map;
}

export function reviewA7Order(lines: A7SourceLine[], rules: A7Rules, stores: Map<string, Set<string>>, storeOverrides: Record<string, string>, edits: Record<number, A7LineEdit>) {
  const reviewed: A7ReviewedLine[] = lines.map(line => {
    const signals: OrderDecision[] = []; const reasons: string[] = [];
    for (const signal of line.textSignals) {
      const classification = classifyOrderText(signal.text, rules.terms);
      if (classification) { signals.push(classification); reasons.push(`Texto na coluna ${signal.column + 1}: ${signal.text}`); }
      else if (signal.reviewUnknown && orderNumber(signal.text) === null) { signals.push('review'); reasons.push(`Retorno não reconhecido na coluna ${signal.column + 1}: ${signal.text}`); }
    }
    const seenColors = new Set<string>();
    for (const mark of line.colors) {
      const key = colorSignalKey(mark);
      if (seenColors.has(key)) continue;
      seenColors.add(key);
      const decision = rules.colors[key] ?? 'review';
      if (decision !== 'ignore') { signals.push(decision); reasons.push(`${mark.kind === 'font' ? 'Fonte' : 'Fundo'} ${mark.color} na linha: ${decision === 'review' ? 'confirmar significado' : decision === 'shortage' ? 'ruptura' : 'comprar'}`); }
    }
    let decision: OrderDecision = signals.includes('review') || (signals.includes('buy') && signals.includes('shortage')) ? 'review' : signals.includes('shortage') ? 'shortage' : 'buy';
    if (!reasons.length) reasons.push('Sem sinal de ruptura na linha.');
    const edit = edits[line.row];
    if (edit?.decision) { decision = edit.decision; reasons.unshift('Classificação ajustada manualmente.'); }
    const barcode = edit?.barcode ?? line.barcode;
    const units = orderQuantity(edit?.quantity ?? line.quantity);
    const direct = cnpjText(line.store);
    const candidates = stores.get(storeKey(line.store));
    const override = storeOverrides[storeKey(line.store)];
    const cnpj = override !== undefined ? cnpjText(override) : validA7Cnpj(direct) ? direct : candidates?.size === 1 ? [...candidates][0] : '';
    const errors: string[] = [];
    if (!validA7Cnpj(cnpj)) errors.push(candidates && candidates.size > 1 ? 'Loja com CNPJs conflitantes; escolha o vínculo.' : 'CNPJ da loja ausente ou inválido.');
    if (!validA7Barcode(barcode)) errors.push('Código de barras inválido; use de 8 a 14 dígitos, sem completar zeros.');
    if (!Number.isSafeInteger(units) || units === null || units <= 0 || units > 2147483647) errors.push('Quantidade deve ser um inteiro positivo.');
    const amount = line.price === null ? null : line.priceMode === 'total' ? line.price : units !== null && units > 0 ? line.price * units : null;
    return { ...line, barcode, quantity: edit?.quantity ?? line.quantity, units, cnpj, amount, decision, reasons, errors, valid: !errors.length };
  });
  const included = reviewed.filter(line => line.decision === 'buy' && line.valid);
  const shortages = reviewed.filter(line => line.decision === 'shortage');
  const pending = reviewed.filter(line => line.decision === 'review' || (line.decision === 'buy' && !line.valid));
  const sum = (rows: A7ReviewedLine[]) => rows.reduce((value, row) => value + (row.amount ?? 0), 0);
  return { rows: reviewed, included, shortages, pending, beforeValue: reviewed.reduce((sum, row) => sum + (row.value ?? 0), 0), shortageValue: shortages.reduce((sum, row) => sum + (row.value ?? 0), 0), afterValue: sum(included), pendingValue: pending.reduce((sum, row) => sum + (row.value ?? 0), 0), adjustmentValue: included.reduce((sum, row) => sum + (row.amount ?? 0) - (row.value ?? 0), 0), missingPrices: reviewed.filter(row => row.value === null || row.amount === null).length,
    units: included.reduce((value, row) => value + row.units!, 0), stores: new Set(included.map(row => row.cnpj)).size };
}

export function buildA7Csv(lines: A7ReviewedLine[]) {
  const groups = new Map<string, { cnpj: string; barcode: string; quantity: number }>();
  for (const line of lines) {
    if (line.decision !== 'buy') continue;
    if (!line.valid || !validA7Cnpj(line.cnpj) || !validA7Barcode(line.barcode) || !Number.isSafeInteger(line.units) || line.units! <= 0) throw new Error(`Corrija a linha ${line.row} antes de exportar.`);
    const key = `${line.cnpj}:${line.barcode}`;
    const group = groups.get(key) ?? { cnpj: line.cnpj, barcode: line.barcode, quantity: 0 };
    group.quantity += line.units!;
    if (group.quantity > 2147483647) throw new Error('A quantidade agrupada de um produto excede o limite.');
    groups.set(key, group);
  }
  if (!groups.size) throw new Error('Nenhum item válido confirmado como Comprar.');
  return { text: 'cnpj;codigobarras;quantidade\r\n' + [...groups.values()].map(row => `${row.cnpj};${row.barcode};${row.quantity}`).join('\r\n') + '\r\n', lines: groups.size };
}
