import type { CostFillResult } from './purchase-cost-fill';

export type CostQuotationConfig = { headerRow: number; quantityColumn: number; supplierColumn: number };

const headerKey = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export function detectCostQuotationColumns(header: unknown[], targetColumn: number) {
  return {
    quantityColumn: header.findIndex(value => ['QTD', 'QTDE', 'QUANTIDADE', 'QTDPEDIDA'].includes(headerKey(value))),
    supplierColumn: header.findIndex((value, column) => column !== targetColumn && (headerKey(value).startsWith('PRECO') || ['VALORUNITARIO', 'VALORFORNECEDOR'].includes(headerKey(value)))),
  };
}

function cents(value: number) {
  if (!Number.isFinite(value)) return null;
  const [coefficient, exponent = '0'] = String(Math.abs(value)).split('e');
  const integer = Math.round(Number(`${coefficient}e${Number(exponent) + 2}`));
  return Number.isSafeInteger(integer) ? Math.sign(value) * integer / 100 : null;
}

export function costQuotationValues(row: CostFillResult, cells: unknown[], config: CostQuotationConfig) {
  const cost = row.status === 'ready' ? row.cost : row.status === 'kept' ? row.current : null;
  const quantity = cells[config.quantityColumn];
  const supplier = cells[config.supplierColumn];
  const empty = { costTotal: null, supplierTotal: null, difference: null };
  if (![cost, quantity, supplier].every(value => typeof value === 'number' && Number.isFinite(value) && value > 0)) return empty;
  const costTotal = cents((cost as number) * (quantity as number));
  const supplierTotal = cents((supplier as number) * (quantity as number));
  if (costTotal === null || supplierTotal === null) return empty;
  return { costTotal, supplierTotal, difference: cents(supplierTotal - costTotal) };
}
