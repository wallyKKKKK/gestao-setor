const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const vm = require('node:vm');
const exportsObject = {};
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/purchase-a7-order.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
vm.runInNewContext(source, { exports: exportsObject, Map, Set, WeakMap, String, Number, Math, Error });
const { classifyOrderText, DEFAULT_SHORTAGE_TERMS, readA7Lines, reviewA7Order, readStoreCnpjs, colorSignalKey, buildA7Csv } = exportsObject;
const headers = ['Loja', 'Produto', 'EAN', 'Quantidade', 'Preço Compra', 'Retorno'];
const columns = { store: 0, product: 1, barcode: 2, quantity: 3, price: 4 };
const registry = readStoreCnpjs([['Loja', 'CNPJ'], ['Loja A', '41634367000144'], ['Loja B', '01234567000189']], 0, 0, 1);
const rules = { terms: DEFAULT_SHORTAGE_TERMS, colors: {} };
const cells = (changes = []) => ['Loja A', 'Produto A', '7891058017507', 2, 10, '', ...changes];
const mark = { row: 2, column: 1, kind: 'font', color: '#FF0000' };
const read = (data, marks = []) => readA7Lines([headers, ...data], 0, columns, marks, 'unit');
const review = (lines, overrides = {}, edits = {}, customRules = rules) => reviewA7Order(lines, customRules, registry, overrides, edits);

test('registered stores match exact names, codes and code/name without guessing conflicting or inactive stores', () => {
  const branches = [
    { name: 'Loja Á', code: '01', cnpj: '41.634.367/0001-44', is_active: true },
    { name: 'Loja B', code: '02', cnpj: '01234567000189', is_active: false },
    { name: 'Inválida', code: '03', cnpj: '123', is_active: true },
  ];
  const map = exportsObject.registeredStoreCnpjs(branches);
  for (const name of ['loja a', '01', '01 - Loja Á']) {
    const row = cells(); row[0] = name;
    assert.equal(reviewA7Order(read([row]), rules, map, {}, {}).included[0]?.cnpj, '41634367000144');
  }
  assert.equal(map.has('LOJA B'), false);
  assert.equal(map.has('03'), false);
  const conflict = exportsObject.registeredStoreCnpjs([...branches, { ...branches[0], cnpj: '01234567000189' }]);
  assert.equal(reviewA7Order(read([cells()]), rules, conflict, {}, {}).pending.length, 1);
  const merged = exportsObject.registeredStoreCnpjs(branches, readStoreCnpjs([['Loja', 'CNPJ'], ['Loja A', '01234567000189']], 0, 0, 1));
  assert.equal(reviewA7Order(read([cells()]), rules, merged, {}, {}).pending.length, 1);
});

test('detects explicit shortage variations but not negations or unrelated sentences', () => {
  for (const text of ['SEM ESTOQUE!', 'Não tem', 'nao   temos', 'S/ ESTOQUE', 'ruptura', 'Indisponível']) assert.equal(classifyOrderText(text), 'shortage');
  for (const text of ['não tem desconto', 'sem ruptura', '0', '', 'R$ 0,00']) assert.equal(classifyOrderText(text), null);
});
test('colors require a decision and conflicting signals require review', () => {
  const lines = read([cells()], [mark]);
  assert.equal(review(lines).rows[0].decision, 'review');
  const colorRules = { ...rules, colors: { [colorSignalKey(mark)]: 'shortage' } };
  assert.equal(review(lines, {}, {}, colorRules).rows[0].decision, 'shortage');
  assert.equal(review(lines, {}, {}, { ...rules, colors: { [colorSignalKey(mark)]: 'ignore' } }).rows[0].decision, 'buy');
  const positive = cells(); positive[5] = 'disponível';
  assert.equal(review(read([positive], [mark]), {}, {}, colorRules).rows[0].decision, 'review');
  assert.equal(review(lines, {}, { 2: { decision: 'buy' } }, colorRules).rows[0].decision, 'buy');
});

test('each row scans all columns, including custom terms outside known response columns', () => {
  const first = cells(); first[6] = 'sem estoque';
  const second = cells(); second[7] = 'disponível';
  const third = cells(); third[6] = 'Sem ruptura';
  const fourth = cells(); fourth[6] = 'cortado pelo fornecedor';
  const result = review(read([first, second, third, fourth]), {}, {}, { ...rules, terms: [...DEFAULT_SHORTAGE_TERMS, 'cortado pelo fornecedor'] });
  assert.equal(result.rows[0].decision, 'shortage');
  assert.equal(result.rows[1].decision, 'buy');
  assert.equal(result.rows[2].decision, 'buy');
  assert.equal(result.rows[3].decision, 'shortage');
  assert.match(result.rows[0].reasons.join(' '), /coluna 7/);
  const unknown = cells(); unknown[5] = 'consultar vendedor';
  assert.equal(review(read([unknown])).rows[0].decision, 'review');
  assert.equal(review(read([cells()])).rows[0].decision, 'buy');
});

test('one color meaning applies anywhere in each row without leaking decisions to other rows', () => {
  const marks = [mark, { ...mark, column: 3 }, { ...mark, row: 3, column: 4 }, { ...mark, row: 4, column: 0 }];
  const colorRules = { ...rules, colors: { [colorSignalKey(mark)]: 'shortage' } };
  const positive = cells(); positive[7] = 'disponível';
  const result = review(read([cells(), cells(), positive, cells()], marks), {}, { 2: { decision: 'buy' } }, colorRules);
  assert.equal(result.rows[0].decision, 'buy');
  assert.equal(result.rows[0].reasons.filter(text => text.startsWith('Fonte')).length, 1);
  assert.equal(result.rows[1].decision, 'shortage');
  assert.equal(result.rows[2].decision, 'review');
  assert.equal(result.rows[3].decision, 'buy');
  const conflict = review(read([cells()], [mark, { ...mark, kind: 'fill', color: '#00FF00' }]), {}, {}, { ...colorRules, colors: { ...colorRules.colors, 'fill:#00FF00': 'buy' } });
  assert.equal(conflict.rows[0].decision, 'review');
});
test('zero or blank price is not shortage; invalid quantities and identifiers stay out', () => {
  const zero = cells(); zero[4] = 0;
  assert.equal(review(read([zero])).rows[0].decision, 'buy');
  for (const value of [0, -1, 1.5, '', '1.000', 2147483648]) { const row = cells(); row[3] = value; assert.equal(review(read([row])).pending.length, 1); }
  const barcode = cells(); barcode[2] = '123'; assert.equal(review(read([barcode])).included.length, 0);
  const unknown = cells(); unknown[0] = 'Loja AA'; assert.equal(review(read([unknown])).included.length, 0);
  assert.equal(review(read([unknown]), { 'LOJA AA': '41634367000144' }).included.length, 1);
});
test('conflicting CNPJs do not match automatically, and lost leading zero is never guessed', () => {
  const conflicting = readStoreCnpjs([['Loja', 'CNPJ'], ['Loja A', '41634367000144'], ['Loja A', '01234567000189']], 0, 0, 1);
  assert.equal(reviewA7Order(read([cells()]), rules, conflicting, {}, {}).pending.length, 1);
  const bad = readStoreCnpjs([['Loja', 'CNPJ'], ['Loja A', 1234567000189]], 0, 0, 1);
  assert.equal(reviewA7Order(read([cells()]), rules, bad, {}, {}).included.length, 0);
});
test('CSV is semicolon-delimited, groups store/barcode and preserves zeros', () => {
  const second = cells(); second[3] = 3;
  const zero = cells(); zero[0] = 'Loja B'; zero[2] = '07891058017507';
  const result = review(read([cells(), second, zero]));
  const csv = buildA7Csv(result.included);
  assert.equal(csv.lines, 2);
  assert.equal(csv.text, 'cnpj;codigobarras;quantidade\r\n41634367000144;7891058017507;5\r\n01234567000189;07891058017507;2\r\n');
});
test('reports rupture reductions separately from unresolved rows and recalculates edited quantities', () => {
  const shortage = cells(); shortage[5] = 'sem estoque';
  const pending = cells(); pending[0] = 'Loja desconhecida';
  const result = review(read([cells(), shortage, pending]));
  assert.equal(result.beforeValue, 60); assert.equal(result.shortageValue, 20); assert.equal(result.afterValue, 20); assert.equal(result.pendingValue, 20);
  assert.equal(review(read([cells()]), {}, { 2: { quantity: '5' } }).afterValue, 50);
  assert.equal(review(read([cells()]), {}, { 2: { quantity: '5' } }).adjustmentValue, 30);
  const blank = cells(); blank[4] = ''; assert.equal(review(read([blank])).missingPrices, 1);
  assert.throws(() => buildA7Csv(result.rows), /Corrija/);
});
