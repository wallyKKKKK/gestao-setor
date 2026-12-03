const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const XLSX = require('xlsx-js-style');
const { unzipSync, zipSync, strToU8, strFromU8 } = require('fflate');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..'); const artifacts = path.join(root, 'output', 'playwright'); fs.mkdirSync(artifacts, { recursive: true });
  const directory = fs.mkdtempSync(path.join(artifacts, 'purchase-a7-order-')); const alias = {};
  for (const file of ['app/components/purchase-a7-order.tsx', 'lib/purchase-a7-order.ts', 'lib/purchase-order-colors.ts', 'lib/purchase-cost-workbook.ts', 'lib/purchase-cost-fill.ts', 'lib/purchase-cost-quotation.ts']) {
    const output = path.join(directory, file.replace(/\.tsx?$/, '.js')); fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, `const React=require('react');const {createRoot}=require('react-dom/client');const {PurchaseA7Order}=require('./app/components/purchase-a7-order');createRoot(document.getElementById('root')).render(React.createElement(PurchaseA7Order,{branches:[{name:'Loja A',code:'01',cnpj:'41.634.367/0001-44',is_active:true}]}));`);
  await new Promise((resolve, reject) => webpack({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js' }, resolve: { alias, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const cssPath = path.join(root, 'app/globals.css'); const css = await postcss([tailwind({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath });
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Loja', 'Produto', 'EAN', 'Quantidade', 'Preço Compra', 'Retorno'],
    ['Loja A', 'Item normal', '7891058017507', 2, 10, ''],
    ['Loja A', 'Ruptura por texto', '7891058017507', 3, 10, 'SEM ESTOQUE'],
    ['Loja A', 'Ruptura vermelha', '7891058017507', 4, 10, ''],
    ['Loja A', 'Fundo amarelo', '7891058017507', 5, 10, ''],
    ['Loja A', 'Não tem', '7891058017507', 6, 10, 'não tem'],
    ['Loja A', 'Quantidade fracionada', '7891058017507', 1.5, 10, ''],
    ['Outra loja', 'Loja sem vínculo', '7891058017507', 1, 10, ''],
    ['Loja A', 'Sinais conflitantes', '7891058017507', 2, 10, 'disponível'],
  ]);
  sheet.B4.s = { font: { color: { rgb: 'FF0000' } } }; sheet.E9.s = { font: { color: { rgb: 'FF0000' } } };
  sheet.B5.s = { fill: { patternType: 'solid', fgColor: { rgb: 'FFFF00' } } };
  XLSX.utils.book_append_sheet(book, sheet, 'Pedido');
  const bytes = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
  const registry = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(registry, XLSX.utils.aoa_to_sheet([['Loja', 'CNPJ'], ['Loja A', '41634367000144']]), 'Lojas');
  const upload = (name, buffer) => ({ name, buffer, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true }); page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('https://a7.test/**', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><body><div id="root" data-section-theme="COMPRAS_IA"></div></body></html>' }));
    async function mount() { await page.goto('https://a7.test/'); await page.addStyleTag({ content: css.css }); await page.addScriptTag({ path: path.join(directory, 'bundle.js') }); }
    await mount(); const files = page.locator('input[type="file"]');
    await files.nth(0).setInputFiles(upload('pedido.xlsx', bytes));
    await page.getByText('1 lojas ativas com CNPJ disponíveis de Cadastros.', { exact: true }).waitFor();
    await page.getByText('1 linhas válidas para comprar · 2 rupturas · 5 pendências · 2 unidades · 1 lojas', { exact: true }).waitFor();
    await page.getByText('Usar uma planilha de lojas como alternativa', { exact: true }).click();
    await files.nth(1).setInputFiles(upload('lojas.xlsx', XLSX.write(registry, { type: 'buffer', bookType: 'xlsx' })));
    await page.getByText('1 linhas válidas para comprar · 2 rupturas · 5 pendências · 2 unidades · 1 lojas', { exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Análise por linha', exact: true }).waitFor();
    assert.equal(await page.getByText('Colunas de resposta', { exact: true }).count(), 0);
    const red = page.getByLabel('Significado font:#FF0000', { exact: true });
    const yellow = page.getByLabel('Significado fill:#FFFF00', { exact: true });
    assert.equal(await red.inputValue(), 'review'); assert.equal(await yellow.inputValue(), 'review');
    await red.selectOption('shortage'); await yellow.selectOption('ignore');
    await page.getByText('2 linhas válidas para comprar · 3 rupturas · 3 pendências · 7 unidades · 1 lojas', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Decisão linha 9', { exact: true }).inputValue(), 'review');
    await page.getByLabel('Decisão linha 9', { exact: true }).selectOption('shortage');
    await page.getByLabel('Quantidade linha 7', { exact: true }).fill('7');
    await page.getByText('Vínculo das lojas (2)', { exact: true }).click();
    await page.getByLabel('CNPJ para Outra loja', { exact: true }).fill('41634367000144');
    await page.getByText('4 linhas válidas para comprar · 4 rupturas · 0 pendências · 15 unidades · 1 lojas', { exact: true }).waitFor();
    const downloadButton = page.getByRole('button', { name: 'Baixar pedido (.csv)', exact: true });
    assert.equal(await downloadButton.isDisabled(), true);
    await page.getByLabel('Revisei a prévia: rupturas e pendências ficarão fora do CSV.', { exact: true }).check();
    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
    assert.equal(fs.readFileSync(await download.path(), 'utf8'), 'cnpj;codigobarras;quantidade\r\n41634367000144;7891058017507;15\r\n');
    assert.equal(await page.getByRole('table').count(), 1);
    await page.getByText('Modelo do fornecedor · salvo neste navegador', { exact: true }).click();
    await page.getByLabel('Nome do modelo', { exact: true }).fill('Fornecedor teste');
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await page.screenshot({ path: path.join(directory, 'desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(directory, 'mobile-dark.png'), fullPage: true });
    await mount(); await files.nth(0).setInputFiles(upload('pedido.xlsx', bytes));
    await page.getByText('Modelo do fornecedor · salvo neste navegador', { exact: true }).click();
    await page.getByLabel('Modelo salvo', { exact: true }).selectOption('Fornecedor teste');
    await page.getByRole('button', { name: 'Aplicar modelo', exact: true }).click();
    assert.equal(await red.inputValue(), 'shortage'); assert.equal(await yellow.inputValue(), 'ignore');
    const conditionalZip = unzipSync(bytes);
    conditionalZip['xl/worksheets/sheet1.xml'] = strToU8(strFromU8(conditionalZip['xl/worksheets/sheet1.xml']).replace('</worksheet>', '<conditionalFormatting sqref="B2"><cfRule type="expression" priority="1"><formula>1=1</formula></cfRule></conditionalFormatting></worksheet>'));
    await files.nth(0).setInputFiles(upload('condicional.xlsx', Buffer.from(zipSync(conditionalZip))));
    const conditionalReview = page.getByLabel(/Há formatação condicional nesta aba/);
    await conditionalReview.waitFor();
    await page.getByText('Vínculo das lojas (2)', { exact: true }).click();
    await page.getByLabel('CNPJ para Loja A', { exact: true }).fill('41634367000144');
    await page.getByLabel('Revisei a prévia: rupturas e pendências ficarão fora do CSV.', { exact: true }).check();
    assert.equal(await downloadButton.isDisabled(), true);
    await conditionalReview.check();
    await page.getByLabel('Revisei a prévia: rupturas e pendências ficarão fora do CSV.', { exact: true }).check();
    assert.equal(await downloadButton.isEnabled(), true);
    book.Sheets.Pedido.F1.v = 'Outro retorno';
    await files.nth(0).setInputFiles(upload('outro-layout.xlsx', XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })));
    await page.getByRole('button', { name: 'Aplicar modelo', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'cabeçalhos deste arquivo diferem' }).waitFor();
    assert.equal(await downloadButton.isDisabled(), true);
    XLSX.utils.sheet_add_aoa(sheet, [['Campo extra', 'Outro campo'], ['sem estoque', ''], ['', 'disponível']], { origin: 'G1' });
    await files.nth(0).setInputFiles(upload('sinais-em-qualquer-celula.xlsx', XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })));
    await page.getByText('sinais-em-qualquer-celula.xlsx', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Decisão linha 2', { exact: true }).inputValue(), 'shortage');
    assert.equal(await page.getByLabel('Decisão linha 3', { exact: true }).inputValue(), 'review');
    await page.getByLabel('Decisão linha 2', { exact: true }).selectOption('buy');
    assert.equal(await page.getByLabel('Decisão linha 3', { exact: true }).inputValue(), 'review');
    assert.equal(await red.count(), 1);
    assert.deepEqual(errors, []); console.log(JSON.stringify({ passed: true, screenshots: directory }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
