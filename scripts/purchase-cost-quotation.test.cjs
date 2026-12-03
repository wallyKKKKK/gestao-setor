const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/purchase-cost-quotation.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: exportsObject, Number, String, Math });
const { costQuotationValues, detectCostQuotationColumns } = exportsObject;
const config = { headerRow: 0, quantityColumn: 0, supplierColumn: 1 };
const row = { status: 'ready', cost: 6.99, current: 20 };

test('quotation compares supplier total minus recent cost total, in cents', () => {
  const result = costQuotationValues(row, [4, 8.29], config);
  assert.equal(result.costTotal, 27.96); assert.equal(result.supplierTotal, 33.16); assert.equal(result.difference, 5.20);
  assert.equal(costQuotationValues(row, [4, 5], config).difference, -7.96);
  assert.equal(costQuotationValues(row, [4, 6.99], config).difference, 0);
});
test('pending rows and invalid inputs never produce false savings', () => {
  for (const status of ['missing', 'invalid', 'conflict', 'blocked', 'protected']) assert.equal(costQuotationValues({ ...row, status }, [4, 8.29], config).difference, null);
  for (const cells of [[0, 8], [4, 0], ['', 8], [4, 'R$ 8,29'], [4, null], [Infinity, 8], [-1, 8]]) assert.equal(costQuotationValues(row, cells, config).difference, null);
  assert.equal(costQuotationValues({ ...row, status: 'kept' }, [4, 8.29], config).costTotal, 80);
});
test('column detection excludes the cost destination and accepts quantity headers', () => {
  const columns = detectCostQuotationColumns(['Produto', 'Preço Compra', 'Qtd.', 'PREÇO MATEUS'], 1);
  assert.equal(columns.quantityColumn, 2); assert.equal(columns.supplierColumn, 3);
});
