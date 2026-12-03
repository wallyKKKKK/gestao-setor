const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const output = ts.transpileModule(fs.readFileSync(path.join(root, 'lib/purchase-cost-fill.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exportsObject = {};
vm.runInNewContext(output, { exports: exportsObject, Date, Map, Set, Number, String, Math });
const { compareOrderCosts, DEFAULT_BLOCKED_COST_SUPPLIERS, normalizeCostSupplier, importedInvoiceDate, importedUnitCost, findCostHeader, readCostRecords } = exportsObject;
const item = (product = 'Produto A', changes = {}) => ({ row: 2, product, current: 99, formula: false, merged: false, ...changes });
const record = (changes = {}) => ({ row: 2, product: 'Produto A', supplier: 'Fornecedor permitido', date: '2026-12-01', cost: 12.672, ...changes });
const analyze = (records, items = [item()]) => compareOrderCosts(items, records, DEFAULT_BLOCKED_COST_SUPPLIERS);

test('manual decisions resolve conflicts per row, preserve kept cells and never override protected cells', () => {
  const records = [record(), record({ row: 3, cost: 10 })];
  const items = [item(), item('Produto A', { row: 3 }), item('Produto A', { row: 4, formula: true })];
  const result = compareOrderCosts(items, records, DEFAULT_BLOCKED_COST_SUPPLIERS, { 2: { mode: 'history', recordRow: 3 }, 3: { mode: 'keep' }, 4: { mode: 'manual', cost: 5 } });
  assert.equal(result.rows[0].cost, 10);
  assert.equal(result.rows[0].status, 'ready');
  assert.equal(result.rows[1].status, 'kept');
  assert.equal(result.rows[1].current, 99);
  assert.equal(result.rows[2].status, 'protected');
  assert.equal(result.ready, 1); assert.equal(result.kept, 1); assert.equal(result.pending, 1);
  const manual = compareOrderCosts([item()], [], [], { 2: { mode: 'manual', cost: 12.6721 } });
  assert.equal(manual.rows[0].cost, 12.67);
  assert.equal(manual.rows[0].supplier, 'Informado manualmente');
});

test('manual history selection cannot use blocked suppliers, other products or invalid costs', () => {
  for (const changes of [{ supplier: DEFAULT_BLOCKED_COST_SUPPLIERS[0] }, { product: 'Outro produto' }, { cost: null }, { cost: 0 }]) {
    const result = compareOrderCosts([item()], [record(changes)], DEFAULT_BLOCKED_COST_SUPPLIERS, { 2: { mode: 'history', recordRow: 2 } });
    assert.equal(result.rows[0].status, 'invalid'); assert.equal(result.ready, 0);
    assert.equal(exportsObject.costResolutionChoices('Produto A', [record(changes)], DEFAULT_BLOCKED_COST_SUPPLIERS).length, 0);
  }
  for (const cost of [0, -1, NaN, Infinity]) assert.equal(compareOrderCosts([item()], [], [], { 2: { mode: 'manual', cost } }).ready, 0);
  const invalidDate = compareOrderCosts([item()], [record({ date: null })], [], { 2: { mode: 'history', recordRow: 2 } });
  assert.equal(invalidDate.ready, 1);
  assert.match(invalidDate.rows[0].detail, /Data NF inválida/);
});

test('normalizes blocked supplier spelling without broad partial matches', () => {
  assert.equal(normalizeCostSupplier('Célidonio & Olivo Farmácia Ltda.. '), normalizeCostSupplier(DEFAULT_BLOCKED_COST_SUPPLIERS[0]));
  assert.equal(normalizeCostSupplier('R.O. MARTINS PEREIRA E CIA. LIMITADA'), normalizeCostSupplier(DEFAULT_BLOCKED_COST_SUPPLIERS[1]));
  assert.notEqual(normalizeCostSupplier('OUTRA CELIDONIO E OLIVO FARMACIA'), normalizeCostSupplier(DEFAULT_BLOCKED_COST_SUPPLIERS[0]));
});
test('uses latest allowed date, not lowest cost or latest blocked purchase', () => {
  const result = analyze([record({ date: '2026-11-30', cost: 1 }), record(), record({ date: '2026-12-02', cost: 2, supplier: DEFAULT_BLOCKED_COST_SUPPLIERS[0] })]);
  assert.equal(result.rows[0].cost, 12.67);
  assert.equal(result.rows[0].date, '2026-12-01');
  assert.equal(result.blockedCount, 1);
});
test('conflicting latest costs are not chosen; identical duplicates are allowed', () => {
  assert.equal(analyze([record(), record({ cost: 10 })]).rows[0].status, 'conflict');
  assert.equal(analyze([record(), record({ supplier: 'Outro fornecedor' })]).rows[0].status, 'ready');
});
test('invalid, blocked-only, missing, formulas and merges preserve original values', () => {
  assert.equal(analyze([record({ date: null })]).rows[0].status, 'invalid');
  assert.equal(analyze([record({ cost: null })]).rows[0].status, 'invalid');
  assert.equal(analyze([record({ supplier: '' })]).rows[0].status, 'invalid');
  assert.equal(analyze([record({ supplier: DEFAULT_BLOCKED_COST_SUPPLIERS[1] })]).rows[0].status, 'blocked');
  assert.equal(analyze([]).rows[0].status, 'missing');
  for (const change of [{ formula: true }, { merged: true }]) assert.equal(analyze([record()], [item('Produto A', change)]).rows[0].status, 'protected');
  assert.equal(analyze([record({ product: 'Produto AB' })]).rows[0].status, 'missing');
  assert.equal(analyze([record({ product: '  Próduto   a ' })]).rows[0].status, 'ready');
});
test('rounds unit costs to cents and preserves calendar invoice dates, including 1904 workbooks', () => {
  assert.equal(importedUnitCost('R$ 1.234,5678'), 1234.57);
  assert.equal(importedUnitCost(12.672), 12.67);
  assert.equal(importedUnitCost('16,6867'), 16.69);
  assert.equal(importedUnitCost('16,7167'), 16.72);
  assert.equal(importedUnitCost('16,7033'), 16.70);
  assert.equal(importedUnitCost('1,005'), 1.01);
  assert.equal(importedUnitCost('0,004'), null);
  assert.equal(analyze([record({ cost: 16.6867 }), record({ row: 3, cost: 16.689 })]).rows[0].status, 'ready');
  assert.equal(importedUnitCost(''), null);
  assert.equal(importedUnitCost('sem custo'), null);
  assert.equal(importedInvoiceDate(46170.902083333334), '2026-05-28');
  assert.equal(importedInvoiceDate('31/02/2026'), null);
  assert.equal(importedInvoiceDate('02/12/2026 23:59'), '2026-12-02');
  assert.equal(importedInvoiceDate(0, true), '1904-01-01');
  const rows = [['Produto', 'Custo', 'Custo Médio', 'Fornecedor N.F.', 'Data N.F.'], ['Produto A', 3, 900, 'Fornecedor permitido', 46170.9]];
  const header = findCostHeader(rows);
  assert.equal(header.columns.cost, 1);
  assert.equal(readCostRecords(rows, header)[0].cost, 3);
});

if (process.argv[2] && process.argv[3]) test('reads the actual examples without modifying the original workbooks', () => {
  const XLSX = require('xlsx');
  const costs = XLSX.readFile(process.argv[2]);
  const order = XLSX.readFile(process.argv[3]);
  const rows = XLSX.utils.sheet_to_json(costs.Sheets.Sheet0, { header: 1, defval: null, range: 0 });
  const records = readCostRecords(rows, findCostHeader(rows));
  assert.equal(records.length, 524);
  const orderRows = XLSX.utils.sheet_to_json(order.Sheets.Sheet0, { header: 1, defval: null, range: 0 });
  const items = orderRows.slice(1).filter(cells => cells[3]).map((cells, index) => item(cells[3], { row: index + 2, current: cells[5] }));
  const result = analyze(records, items);
  assert(result.ready > 0);
  assert(result.blockedCount > 0);
  for (const filled of result.rows.filter(row => row.status === 'ready')) {
    assert(filled.cost > 0);
    assert(!DEFAULT_BLOCKED_COST_SUPPLIERS.some(name => normalizeCostSupplier(name) === normalizeCostSupplier(filled.supplier)));
  }
  assert.equal(findCostHeader(XLSX.utils.sheet_to_json(order.Sheets.CUSTOS, { header: 1 })), null);
  console.log(JSON.stringify({ actualExample: { costRecords: records.length, orderLines: items.length, ready: result.ready, pending: result.pending, excludedHistoryRows: result.blockedCount } }));
});
