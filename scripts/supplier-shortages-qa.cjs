const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const XLSX = require('xlsx-js-style');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const artifactRoot = path.join(root, 'output', 'playwright');
  fs.mkdirSync(artifactRoot, { recursive: true });
  const directory = fs.mkdtempSync(path.join(artifactRoot, 'supplier-shortages-qa-'));
  const alias = {};
  for (const file of ['app/components/supplier-shortage-history.tsx', 'app/components/supplier-shortage-import.tsx', 'lib/supplier-shortages.ts', 'lib/supplier-shortage-import.ts']) {
    const output = path.join(directory, file.replace(/\.tsx?$/, '.js'));
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const parser = require(path.join(directory, 'lib/supplier-shortage-import.js'));
  const fixture = [
    ['Apelido Un. Neg.', 'Cód. de Barras', 'Embalagem', 'Qtd.', 'okajima', 'tt okajima'],
    ['Loja A', '7890000000001', 'Produto agrupado', 2, 'sem estoque', 0],
    ['Loja B', '7890000000001', 'Produto agrupado', 3, 'SEM ESTOQUE', 0],
    ['Loja A', '7890000000002', 'Produto com preço', 2, 5.99, 11.98],
    ['Loja A', '7890000000003', 'Produto com zero', 2, 0, 0],
    ['Loja A', '7890000000004', 'Produto vazio', 2, '', 0],
    ['Loja A', '', 'Sem EAN', 2, 'sem estoque', 0],
    ['Loja A', '7890000000005', 'Inválido', -2, 'sem estoque', 0],
  ];
  const header = parser.detectShortageColumns(fixture);
  const parsed = parser.analyzeShortageImport(fixture, header.headerRow, header.columns);
  assert.equal(parsed.rows.length, 4);
  assert.equal(parsed.rows.filter(row => row.included).length, 1);
  assert.equal(parsed.rows[0].requested, '5');
  assert.equal(parsed.priced, 1);
  assert.equal(parsed.issues.length, 1);
  const lifree = [
    ['Un. Neg.', 'Apelido Un. Neg.', 'Cód. de Barras', 'Embalagem', 'Qtd.', 'Preço Compra', 'Total', 'distrimix', 'Rótulos de Linha', 'Soma de Total'],
    ['01', 'Loja A', '7898656391695', 'Fralda teste', 2, 48.9, 97.8, 'não tem'],
    ['02', 'Loja B', '7898656391695', 'Fralda teste', 3, 48.9, 146.7, 'NAO TEM'],
    ['03', 'Loja C', '7898656391749', 'Outro item', 1, 60, 60, 56.99],
    ['04', 'Loja D', '7898656391756', 'Resposta incerta', 1, 80, 80, 'não tem desconto'],
  ];
  const lifreeHeader = parser.detectShortageColumns(lifree);
  assert.equal(lifreeHeader.columns.response, 7);
  const lifreeParsed = parser.analyzeShortageImport(lifree, lifreeHeader.headerRow, lifreeHeader.columns);
  assert.equal(lifreeParsed.rows.filter(row => row.included).length, 1);
  assert.equal(lifreeParsed.rows[0].requested, '5');
  assert.equal(lifreeParsed.priced, 1);
  assert.equal(lifreeParsed.rows[1].included, false);
  assert.equal(parser.detectShortageColumns(lifree.map((row, index) => index ? [...row.slice(0, 7), 56.99] : row)).columns.response, 7);
  const actualExamples = [];
  for (const file of process.argv.slice(2)) {
    const actual = XLSX.readFile(file);
    const sheet = actual.SheetNames.map(name => XLSX.utils.sheet_to_json(actual.Sheets[name], { header: 1, defval: '' })).find(data => parser.detectShortageColumns(data));
    const detected = parser.detectShortageColumns(sheet);
    const result = parser.analyzeShortageImport(sheet, detected.headerRow, detected.columns);
    const isLifree = detected.headers.includes('distrimix');
    const expected = isLifree ? { read: 42, priced: 32, products: 1, units: 83, sources: 10 } : { read: 54, priced: 30, products: 5, units: 733, sources: 24 };
    assert.equal(result.read, expected.read);
    assert.equal(result.priced, expected.priced);
    assert.equal(result.rows.length, expected.products);
    assert.equal(result.rows.reduce((sum, row) => sum + Number(row.requested), 0), expected.units);
    assert.equal(result.rows.reduce((sum, row) => sum + row.sourceRows.length, 0), expected.sources);
    assert(result.rows.every(row => row.included));
    if (isLifree) assert.equal(detected.columns.response, 7);
    actualExamples.push({ file, ...expected });
    console.log(JSON.stringify({ example: isLifree ? 'Lifree' : 'Okajima', ...expected }));
  }
  const dates = require(path.join(directory, 'lib/supplier-shortages.js'));
  assert.equal(dates.shortageDateTime('2026-02-30T12:00'), null);
  assert.deepEqual(dates.shortageDateRange('2026-11-18', '2026-11-18'), { from: '2026-11-18T03:00:00.000Z', until: '2026-11-19T03:00:00.000Z' });
  assert.equal(dates.shortageQuantities('50', '50'), null);
  assert.deepEqual(dates.shortageQuantities('50', '30'), { requested: 50, confirmed: 30, missing: 20 });

  const db = path.join(directory, 'db.js');
  fs.writeFileSync(db, `const rows=[];
    exports.supabase={from(table){const conditions=[]; let offset=0, limit=50;
      return {select(){return this},order(){return this},abortSignal(){return this},
        gte(k,v){conditions.push(r=>r[k]>=v);return this},lt(k,v){conditions.push(r=>r[k]<v);return this},lte(k,v){conditions.push(r=>r[k]<=v);return this},
        eq(k,v){conditions.push(r=>r[k]===v);return this},ilike(k,v){conditions.push(r=>r[k].toLowerCase().includes(v.slice(1,-1).toLowerCase()));return this},
        range(start,end){offset=start;limit=end-start+1;return this},limit(n){limit=n;return this},
        insert(value){window.lastInsert=value;const items=Array.isArray(value)?value:[value];if(items.some(item=>item.import_fingerprint&&rows.some(r=>r.import_fingerprint===item.import_fingerprint&&r.import_row===item.import_row)))return Promise.resolve({error:{code:'23505'}});for(const item of items)rows.unshift({...item,id:String(rows.length+1),created_by_name:'Maria Teste',sector:'Compras',created_at:new Date().toISOString(),missing:item.requested-item.confirmed,product_search:item.product_name+' '+item.product_code+' '+item.product_ean});return Promise.resolve({error:null})},
        then(resolve,reject){const data=(table==='reallocation_products'?[{id:'sku1',description:'Sabonete teste',erp_code:'1001',ean:'7890000000000',search_text:'SABONETE TESTE 1001 7890000000000'}]:rows).filter(r=>conditions.every(test=>test(r)));return Promise.resolve({data:data.slice(offset,offset+limit),count:data.length,error:null}).then(resolve,reject)}
      }}};`);
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, `const React=require('react');const {createRoot}=require('react-dom/client');const {SupplierShortageHistory}=require('./app/components/supplier-shortage-history');const root=createRoot(document.getElementById('root'));window.renderHistory=(canSeeAll=false)=>root.render(React.createElement(SupplierShortageHistory,{canSeeAll,sector:'Compras',sectors:['Compras','Geral']}));window.renderHistory();`);
  await new Promise((resolve, reject) => webpack({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js', chunkFilename: '[id].js', publicPath: '/' }, resolve: { alias: { ...alias, '@/lib/supabase': db }, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const cssPath = path.join(root, 'app/globals.css');
  const css = await postcss([tailwind({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath });
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-11-18T13:30:00Z') });
    await page.route('https://rupturas.test/**', route => {
      const file = new URL(route.request().url()).pathname.slice(1);
      return file.endsWith('.js') ? route.fulfill({ path: path.join(directory, file), contentType: 'text/javascript; charset=utf-8' }) : route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><body><div id="root" data-section-theme="RUPTURAS"></div></body></html>' });
    });
    await page.goto('https://rupturas.test/');
    await page.addStyleTag({ content: css.css });
    await page.addScriptTag({ url: 'https://rupturas.test/bundle.js' });
    await page.getByText('Nenhuma ruptura no período filtrado').waitFor({ timeout: 5000 }).catch(async error => {
      throw new Error(`${error.message}\n${errors.join('\n')}\n${await page.locator('body').innerText()}`);
    });
    assert.equal(await page.getByLabel('Setor', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Nova ruptura' }).click();
    const form = page.getByRole('dialog', { name: 'Nova ruptura' });
    assert.equal(await form.getByLabel(/Ocorrência/i).inputValue(), '2026-11-18T10:30');
    await form.getByLabel('Produto', { exact: true }).fill('1001');
    await form.getByRole('button', { name: /Sabonete teste/ }).click();
    await form.getByLabel('Fornecedor').fill('Fornecedor de teste');
    await form.getByLabel('Qtd. pedida').fill('50');
    await form.getByLabel('Qtd. confirmada').fill('50');
    await form.getByRole('button', { name: 'Registrar ruptura' }).click();
    await form.getByRole('alert').waitFor();
    await form.getByLabel('Qtd. confirmada').fill('30');
    await form.getByText('Em ruptura: 20 un.').waitFor();
    await form.getByRole('button', { name: 'Registrar ruptura' }).click();
    await form.waitFor({ state: 'detached' });
    await page.getByRole('row').filter({ hasText: 'Maria Teste' }).waitFor();
    assert.equal(await page.evaluate(() => 'created_by_name' in window.lastInsert || 'sector' in window.lastInsert), false);
    const filters = page.locator('form');
    await filters.getByLabel('Data inicial').fill('2026-11-17');
    await filters.getByLabel('Data final').fill('2026-11-17');
    await filters.getByRole('button', { name: 'Filtrar' }).click();
    await page.getByText('Nenhuma ruptura no período filtrado').waitFor();
    await filters.getByLabel('Data final').fill('2026-11-18');
    await filters.getByLabel('Produto, código ou EAN').fill('7890000000000');
    await filters.getByRole('button', { name: 'Filtrar' }).click();
    await page.getByRole('row').filter({ hasText: 'Maria Teste' }).waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Excel' }).click()]);
    const book = XLSX.readFile(await download.path());
    const [row] = XLSX.utils.sheet_to_json(book.Sheets.Rupturas);
    assert.equal(row['Lançado por'], 'Maria Teste');
    assert.equal(row.Ruptura, 20);
    const fixtureBook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(fixtureBook, XLSX.utils.aoa_to_sheet([['Rótulos de Linha', 'Soma de tt okajima'], ['Loja', 10]]), 'Resumo');
    XLSX.utils.book_append_sheet(fixtureBook, XLSX.utils.aoa_to_sheet(fixture), 'Itens');
    const upload = { name: 'retorno.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(fixtureBook, { type: 'buffer', bookType: 'xlsx' }) };
    await page.getByRole('button', { name: 'Importar planilha' }).click();
    const preview = page.getByRole('dialog', { name: 'Importar rupturas' });
    await preview.waitFor().catch(async error => { throw new Error(`${error.message}\n${errors.join('\n')}\n${await page.locator('body').innerText()}`); });
    await preview.locator('input[type="file"]').setInputFiles(upload);
    await preview.getByRole('tab', { name: 'Prévia (4)' }).waitFor();
    assert.equal(await preview.getByLabel('Fornecedor', { exact: true }).inputValue(), 'okajima');
    assert.equal(await preview.getByRole('checkbox', { checked: true }).count(), 1);
    assert.equal(await page.evaluate(() => Array.isArray(window.lastInsert)), false);
    await preview.getByLabel('Confirmada 7890000000001:shortage', { exact: true }).fill('1');
    await preview.getByText('1 selecionados · 4 un. em ruptura. Edite ou desmarque antes de confirmar.').waitFor();
    await preview.getByRole('button', { name: 'Confirmar importação (1)' }).click();
    await preview.waitFor({ state: 'detached' });
    const payload = await page.evaluate(() => window.lastInsert);
    assert.equal(payload.length, 1);
    assert.equal(payload[0].requested, 5);
    assert.equal(payload[0].confirmed, 1);
    assert.equal('sector' in payload[0], false);
    assert.equal('created_by' in payload[0], false);
    await page.getByRole('button', { name: 'Importar planilha' }).click();
    await preview.locator('input[type="file"]').setInputFiles(upload);
    await preview.getByRole('tab', { name: 'Prévia (4)' }).waitFor();
    await preview.getByRole('button', { name: 'Confirmar importação (1)' }).click();
    await preview.getByRole('alert').filter({ hasText: 'já foi registrado' }).waitFor();
    await page.screenshot({ path: path.join(directory, 'import-desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const footer = await preview.getByRole('button', { name: 'Cancelar' }).boundingBox();
    assert(footer.y + footer.height <= 844);
    await page.screenshot({ path: path.join(directory, 'import-mobile.png') });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.screenshot({ path: path.join(directory, 'import-mobile-dark.png') });
    await preview.getByRole('button', { name: 'Cancelar' }).click();
    await page.setViewportSize({ width: 1366, height: 800 });
    for (const example of actualExamples) {
      await page.getByRole('button', { name: 'Importar planilha' }).click();
      await preview.locator('input[type="file"]').setInputFiles(example.file);
      await preview.getByRole('tab', { name: `Prévia (${example.products})` }).waitFor();
      assert.equal(await preview.getByRole('checkbox', { checked: true }).count(), example.products);
      await preview.getByText(`${example.products} selecionados · ${example.units} un. em ruptura. Edite ou desmarque antes de confirmar.`).waitFor();
      await page.screenshot({ path: path.join(directory, 'actual-workbook-preview.png') });
      await preview.getByRole('button', { name: 'Cancelar' }).click();
    }
    await page.evaluate(() => window.renderHistory(true));
    await page.getByLabel('Setor', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(directory, 'desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.getByRole('button', { name: 'Nova ruptura' }).click();
    await page.screenshot({ path: path.join(directory, 'mobile.png') });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, screenshots: directory }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
