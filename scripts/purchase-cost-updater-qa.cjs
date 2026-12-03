const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const XLSX = require('xlsx-js-style');
const { unzipSync } = require('fflate');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const artifacts = path.join(root, 'output', 'playwright'); fs.mkdirSync(artifacts, { recursive: true });
  const directory = fs.mkdtempSync(path.join(artifacts, 'purchase-cost-updater-'));
  const alias = {};
  for (const file of ['app/components/purchase-cost-updater.tsx', 'lib/purchase-cost-fill.ts', 'lib/purchase-cost-workbook.ts', 'lib/purchase-cost-quotation.ts']) {
    const output = path.join(directory, path.basename(file).replace(/\.tsx?$/, '.js'));
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, `const React=require('react');const {createRoot}=require('react-dom/client');const {PurchaseCostUpdater}=require('./purchase-cost-updater');createRoot(document.getElementById('root')).render(React.createElement(PurchaseCostUpdater));`);
  await new Promise((resolve, reject) => webpack({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js' }, resolve: { alias, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const cssPath = path.join(root, 'app/globals.css');
  const css = await postcss([tailwind({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath });
  const order = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([
    ['Produto', 'Preço Compra', 'Total', 'Destino'],
    ['Produto A', 99, 198, ''], ['Produto B', 10, 20, ''], ['Produto C', 20, 40, ''],
    ['Produto D', 30, 60, ''], ['Produto E', 2, 4, ''], ['Produto F', 40, '', ''],
  ]);
  worksheet.C2 = { t: 'n', v: 198, f: 'B2*2' };
  worksheet.B6 = { t: 'n', v: 2, f: '1+1' };
  worksheet.B2.s = { numFmt: '0.0000', font: { bold: true, color: { rgb: '123456' } } };
  worksheet['!merges'] = [{ s: { r: 6, c: 1 }, e: { r: 6, c: 2 } }];
  XLSX.utils.book_append_sheet(order, worksheet, 'Pedido & Filiais');
  XLSX.utils.book_append_sheet(order, XLSX.utils.aoa_to_sheet([['Observações'], ['Não alterar esta aba.']]), 'Notas');
  const orderBytes = XLSX.write(order, { type: 'buffer', bookType: 'xlsx' });
  const costs = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(costs, XLSX.utils.aoa_to_sheet([
    ['Produto', 'Custo', 'Fornecedor N.F.', 'Data N.F.', 'Custo Médio'],
    ['Produto A', 1, 'Permitido', '01/11/2026', 900], ['Produto A', 12.672, 'Permitido', '01/12/2026', 900],
    ['Produto A', 1, 'CÉLIDONIO & OLIVO FARMÁCIA LTDA..', '02/12/2026', 900],
    ['Produto B', 9, 'R.O. MARTINS PEREIRA E CIA. LTDA', '02/12/2026', 900],
    ['Produto C', 7, 'Permitido', '01/12/2026', 900], ['Produto C', 8, 'Outro', '01/12/2026', 900],
    ['Produto E', 3, 'Permitido', '01/12/2026', 900], ['Produto F', 4, 'Permitido', '01/12/2026', 900],
  ]), 'Custos');
  const costsBytes = XLSX.write(costs, { type: 'buffer', bookType: 'xlsx' });
  const upload = (name, buffer) => ({ name, buffer, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('https://costs.test/**', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<html><body><div id="root" data-section-theme="COMPRAS_IA"></div></body></html>' }));
    async function mount() { await page.goto('https://costs.test/'); await page.addStyleTag({ content: css.css }); await page.addScriptTag({ path: path.join(directory, 'bundle.js') }); }
    await mount();
    const inputs = page.locator('input[type="file"]');
    await inputs.nth(0).setInputFiles(upload('pedido.xlsx', orderBytes));
    await page.getByLabel('Incluir totais e diferença/economia no Excel', { exact: true }).uncheck();
    await inputs.nth(1).setInputFiles(upload('custos.xlsx', costsBytes));
    await page.getByText('1 linhas prontas · 5 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Coluna para preencher').inputValue(), '1');
    await page.getByRole('button', { name: 'Pendências', exact: true }).click();
    assert.equal(await page.getByText('Produto A', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Todas', exact: true }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Confirmar e baixar pedido' }).click()]);
    const downloaded = fs.readFileSync(await download.path());
    const result = XLSX.read(downloaded, { type: 'buffer', cellNF: true });
    const filled = result.Sheets['Pedido & Filiais'];
    assert.equal(filled.B2.v, 12.67);
    assert.equal(filled.B2.z, '#,##0.00');
    for (const row of [3, 4, 5, 6, 7]) assert.equal(filled[`B${row}`].v, worksheet[`B${row}`].v);
    assert.equal(filled.C2.f, 'B2*2'); assert.equal(filled.B6.f, '1+1');
    assert.equal(result.Sheets.Notas.A2.v, 'Não alterar esta aba.');
    const originalZip = unzipSync(orderBytes), filledZip = unzipSync(downloaded);
    assert.deepEqual(Object.keys(filledZip).sort(), Object.keys(originalZip).sort());
    for (const key of Object.keys(originalZip)) if (!['xl/worksheets/sheet1.xml', 'xl/workbook.xml', 'xl/styles.xml'].includes(key)) assert.deepEqual(filledZip[key], originalZip[key], `Preserve ${key}`);
    assert.equal(await page.evaluate(({ before, after }) => {
      const parse = text => new DOMParser().parseFromString(text, 'application/xml');
      const original = parse(before), updated = parse(after);
      const oldFormats = original.getElementsByTagNameNS('*', 'cellXfs')[0].children;
      const newFormats = updated.getElementsByTagNameNS('*', 'cellXfs')[0].children;
      return [...oldFormats].every((node, index) => node.isEqualNode(newFormats[index])) &&
        ['fonts', 'fills', 'borders'].every(name => original.getElementsByTagNameNS('*', name)[0].isEqualNode(updated.getElementsByTagNameNS('*', name)[0]));
    }, { before: Buffer.from(originalZip['xl/styles.xml']).toString('utf8'), after: Buffer.from(filledZip['xl/styles.xml']).toString('utf8') }), true);
    await page.getByRole('button', { name: 'Corrigir linha 4', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Confirmar e baixar pedido' }).isDisabled(), true);
    await page.getByLabel('Registro do histórico').selectOption('6');
    await page.getByRole('button', { name: 'Salvar correção', exact: true }).click();
    await page.getByText('2 linhas prontas · 4 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Corrigir linha 5', exact: true }).click();
    await page.getByLabel('Custo unitário (R$)', { exact: true }).fill('0');
    await page.getByRole('button', { name: 'Salvar correção', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Informe um custo unitário positivo' }).waitFor();
    await page.getByLabel('Custo unitário (R$)', { exact: true }).fill('3,4567');
    await page.getByRole('button', { name: 'Salvar correção', exact: true }).click();
    await page.getByRole('button', { name: 'Corrigir linha 3', exact: true }).click();
    assert.equal(await page.getByLabel('Como corrigir').locator('option[value="history"]').isDisabled(), true);
    await page.getByLabel('Como corrigir').selectOption('keep');
    await page.getByRole('button', { name: 'Salvar correção', exact: true }).click();
    await page.getByText('3 linhas prontas · 2 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Corrigir linha 6', exact: true }).count(), 0);
    const [resolvedDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Confirmar e baixar pedido' }).click()]);
    const resolved = XLSX.readFile(await resolvedDownload.path()).Sheets['Pedido & Filiais'];
    assert.equal(resolved.B4.v, 7); assert.equal(resolved.B5.v, 3.46); assert.equal(resolved.B3.v, 10); assert.equal(resolved.B6.f, '1+1'); assert.equal(resolved.B7.v, 40);
    await page.getByRole('button', { name: 'Desfazer correção linha 4', exact: true }).click();
    await page.getByText('2 linhas prontas · 3 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    await page.getByLabel('Coluna para preencher').selectOption('3');
    await page.getByText('3 linhas prontas · 3 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    const [customDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Confirmar e baixar pedido' }).click()]);
    const custom = XLSX.readFile(await customDownload.path()).Sheets['Pedido & Filiais'];
    assert.equal(custom.D2.v, 12.67); assert.equal(custom.B2.v, 99); assert.equal(custom.D6.v, 3); assert.equal(custom.D7.v, 4);
    assert.equal(await page.getByRole('button', { name: 'Desfazer correção linha 5', exact: true }).count(), 0);
    const repeatedOrder = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(repeatedOrder, XLSX.utils.aoa_to_sheet([['Produto', 'Preço Compra'], ['Produto C', 20], ['Produto C', 21]]), 'Repetidos');
    await inputs.nth(0).setInputFiles(upload('repetidos.xlsx', XLSX.write(repeatedOrder, { type: 'buffer', bookType: 'xlsx' })));
    await page.getByText('0 linhas prontas · 2 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Corrigir linha 2', exact: true }).click();
    await page.getByLabel('Registro do histórico').selectOption('6');
    await page.getByLabel('Aplicar às 2 linhas deste mesmo produto').check();
    await page.getByRole('button', { name: 'Salvar correção', exact: true }).click();
    await page.getByText('2 linhas prontas · 0 pendências · 2 registros de custos bloqueados', { exact: true }).waitFor();
    const [repeatedDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Confirmar e baixar pedido' }).click()]);
    const repeated = XLSX.readFile(await repeatedDownload.path()).Sheets.Repetidos;
    assert.equal(repeated.B2.v, 7); assert.equal(repeated.B3.v, 7);
    await page.screenshot({ path: path.join(directory, 'corrections.png'), fullPage: true });
    const quotationOrder = XLSX.utils.book_new();
    const quotationSheet = XLSX.utils.aoa_to_sheet([
      ['Produto', 'Preço Compra', 'Qtd.', 'PREÇO MATEUS', 'Total existente'],
      ['Produto A', 99, 4, 16.69, 999], ['Produto C', 20, 2, 9, 999], ['Produto D', 30, 2, 9, 999],
      ['Produto A', 99, 3, 10, 999], ['Produto A', 99, 4, 0, 999], ['Produto A', 99, null, 10, 999],
      ['Produto A', 99, 2, 'R$ 8,29', 999], ['Produto A', 99, 2, null, 999], ['Produto A', 99, 1, 12.67, 999],
      ['Produto B', 10, 2, 20, 999],
    ]);
    quotationSheet.E5 = { t: 'n', v: 297, f: 'B5*C5' };
    XLSX.utils.book_append_sheet(quotationOrder, quotationSheet, 'Cotação');
    await inputs.nth(0).setInputFiles(upload('cotacao.xlsx', XLSX.write(quotationOrder, { type: 'buffer', bookType: 'xlsx' })));
    await page.getByText('cotacao.xlsx', { exact: true }).waitFor();
    await page.getByLabel('Incluir totais e diferença/economia no Excel', { exact: true }).check();
    assert.equal(await page.getByLabel('Quantidade da cotação').inputValue(), '2');
    assert.equal(await page.getByLabel('Preço unitário do fornecedor').inputValue(), '3');
    await page.getByRole('button', { name: 'Corrigir linha 11', exact: true }).click();
    await page.getByLabel('Como corrigir').selectOption('keep');
    await page.getByRole('button', { name: 'Salvar correção', exact: true }).click();
    await page.getByText('4 de 10 linhas com comparação', { exact: true }).waitFor();
    const [quotationDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Confirmar e baixar pedido' }).click()]);
    const quotation = XLSX.readFile(await quotationDownload.path(), { cellNF: true }).Sheets['Cotação'];
    assert.equal(quotation.F1.v, 'Total custo recente'); assert.equal(quotation.G1.v, 'Total fornecedor'); assert.equal(quotation.H1.v, 'Diferença / economia');
    assert.equal(quotation.F2.v, 50.68); assert.equal(quotation.G2.v, 66.76); assert.equal(quotation.H2.v, 16.08);
    assert.match(quotation.F2.f, /ROUND\(B2\*C2,2\)/); assert.match(quotation.H2.f, /ROUND\(G2-F2,2\)/);
    assert.equal(quotation.H5.v, -8.01); assert.equal(quotation.H10.v, 0); assert.equal(quotation.H11.v, 20);
    assert.match(quotation.H2.z, /\[Red\]/); assert.match(quotation.H5.z, /\[Green\]/);
    assert.equal(quotation.F3, undefined); assert.equal(quotation.F4, undefined);
    for (const row of [6, 7, 8, 9]) { assert.equal(quotation[`H${row}`].v, ''); assert.match(quotation[`F${row}`].f, /ISNUMBER/); }
    assert.equal(quotation.E2.v, 999); assert.equal(quotation.E5.f, 'B5*C5'); assert.equal(quotation['!ref'], 'A1:H11');
    await page.screenshot({ path: path.join(directory, 'quotation.png'), fullPage: true });
    await page.getByLabel('Incluir totais e diferença/economia no Excel', { exact: true }).uncheck();
    await page.locator('summary').click();
    await page.getByLabel('Nomes e variações bloqueadas — um por linha').fill('Permitido\nOutro');
    await page.getByRole('button', { name: 'Salvar bloqueios' }).click();
    await page.reload(); await page.addStyleTag({ content: css.css }); await page.addScriptTag({ path: path.join(directory, 'bundle.js') });
    await page.locator('summary').click();
    assert.equal(await page.getByLabel('Nomes e variações bloqueadas — um por linha').inputValue(), 'Permitido\nOutro');
    if (process.argv[2] && process.argv[3]) {
      await page.getByLabel('Nomes e variações bloqueadas — um por linha').fill('CELIDONIO E OLIVO FARMACIA LTDA\nR. O. MARTINS PEREIRA & CIA LTDA');
      await page.getByRole('button', { name: 'Salvar bloqueios' }).click();
      await inputs.nth(0).setInputFiles(process.argv[3]); await inputs.nth(1).setInputFiles(process.argv[2]);
      await page.getByText('88 linhas prontas · 95 pendências · 47 registros de custos bloqueados', { exact: true }).waitFor();
      assert.equal(await page.getByLabel('Coluna para preencher').inputValue(), '5');
      assert.equal(await page.getByRole('button', { name: 'Usar histórico dentro do pedido' }).isDisabled(), true);
      const [actualDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Confirmar e baixar pedido' }).click()]);
      const original = unzipSync(fs.readFileSync(process.argv[3])); const updated = unzipSync(fs.readFileSync(await actualDownload.path()));
      for (const key of Object.keys(original)) if (!['xl/worksheets/sheet1.xml', 'xl/workbook.xml', 'xl/styles.xml'].includes(key)) assert.deepEqual(updated[key], original[key], `Actual workbook: preserve ${key}`);
    }
    await page.screenshot({ path: path.join(directory, 'desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(directory, 'mobile-dark.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, screenshots: directory }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
