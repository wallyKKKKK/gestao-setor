const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const compiledWebpack = require('next/dist/compiled/webpack/webpack');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(root, 'output', 'playwright', 'quotation-selection-'));
  const alias = {};
  for (const file of ['app/components/purchase-quotation-settlement.tsx', 'app/components/table-sort.tsx', 'lib/reallocation-table-sort.ts', 'lib/purchase-quotation-settlement.ts']) {
    const output = path.join(directory, file.replace(/\.tsx?$/, '.js'));
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const auth = path.join(directory, 'auth.js'); fs.writeFileSync(auth, 'exports.getAuthHeaders=async()=>({});'); alias['@/lib/auth-headers'] = auth;
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, "const React=require('react');const {createRoot}=require('react-dom/client');const {PurchaseQuotationSettlement}=require('./app/components/purchase-quotation-settlement');const noop=()=>{};createRoot(document.getElementById('root')).render(React.createElement(PurchaseQuotationSettlement,{active:true,roundId:'round',onClosed:noop,onDirtyChange:noop}));");
  await new Promise((resolve, reject) => (compiledWebpack.webpack || compiledWebpack.default)({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js' }, resolve: { alias, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const cssFile = path.join(root, 'app/globals.css'); const css = await postcss([tailwind({ base: root })]).process(fs.readFileSync(cssFile, 'utf8'), { from: cssFile });
  const item = { id: '1', code: '1', ean: '7891058017507', description: 'Produto A', quantity: 5 };
  const branch = { itemId: '1', branchCnpj: '0001', quantity: 2, a7Reference: 1, cost: { unitCost: 4 } };
  const round = { id: 'round', title: 'Teste', draft_revision: 1, supplier_items: [item], buyer_items: [branch, { ...branch, branchCnpj: '0002', quantity: 3 }] };
  const invites = [
    { supplier_id: 'partial', supplier_name: 'Parcial', minimum_order: 0, expires_at: '2027-01-01', revoked_at: null, submitted_at: '2026-12-01', proposal: { paymentDays: 30, deliveryDays: 2, offers: [{ itemId: '1', unitPrice: 3, available: 3, multiple: 1, note: 'Pronta entrega' }] } },
    { supplier_id: 'full', supplier_name: 'Completo', minimum_order: 0, expires_at: '2027-01-01', revoked_at: null, submitted_at: '2026-12-01', proposal: { paymentDays: 45, deliveryDays: 4, offers: [{ itemId: '1', unitPrice: 5, available: 9, multiple: 1, note: '' }] } },
  ];
  let posted;
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } }); page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('http://quotation-selection.test/**', route => {
      if (route.request().url().includes('/api/')) {
        if (route.request().method() === 'POST') { posted = route.request().postDataJSON(); return route.fulfill({ json: { settlement: { revision: 1, decisions: posted.decisions, orders: null, closed_at: null } } }); }
        return route.fulfill({ json: { round, invites, settlement: null } });
      }
      return route.fulfill({ contentType: 'text/html', body: '<html><body><div id="root"></div></body></html>' });
    });
    await page.goto('http://quotation-selection.test/'); await page.addStyleTag({ content: css.css }); await page.addScriptTag({ path: path.join(directory, 'bundle.js') });
    const partial = page.getByRole('checkbox', { name: 'Selecionar Parcial para Produto A', exact: true });
    const full = page.getByRole('checkbox', { name: 'Selecionar Completo para Produto A', exact: true });
    const close = page.getByRole('button', { name: 'Fechar e gerar pedidos', exact: true });
    await partial.waitFor(); assert.equal(await partial.isChecked(), false); assert.equal(await full.isChecked(), false); assert.equal(await close.isDisabled(), true);
    await page.getByLabel('Unidades por embalagem: Produto A', { exact: true }).fill('1');
    await page.getByText(/Economia.*25%/).waitFor(); await page.getByText(/Mais caro.*25%/).waitFor();
    await page.getByText('Atende parcialmente: 3 de 5 · faltam 2', { exact: true }).waitFor();
    await partial.check(); assert.equal(await full.isChecked(), false); assert.equal(await close.isDisabled(), true);
    await page.getByText(/Distribua no máximo 3 entre as lojas/).waitFor();
    await page.getByLabel('Quantidade para 0002: Produto A', { exact: true }).fill('1');
    await page.getByLabel('Motivo da alteração de fornecedor ou quantidade').fill('Distribuição do estoque parcial');
    assert.equal(await close.isEnabled(), true);
    await full.check(); assert.equal(await partial.isChecked(), false); assert.equal(await full.isChecked(), true); assert.equal(await close.isDisabled(), true);
    await page.getByLabel('Motivo para autorizar esta compra').fill('Risco de ruptura'); assert.equal(await close.isEnabled(), true);
    await partial.check(); assert.equal(await full.isChecked(), false); assert.equal(await close.isEnabled(), true);
    await page.getByLabel('Quantidade para 0002: Produto A', { exact: true }).fill('3'); assert.equal(await close.isDisabled(), true);
    await page.getByLabel('Quantidade para 0002: Produto A', { exact: true }).fill('1');
    await page.getByRole('button', { name: 'Salvar apuração', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('button') && [...document.querySelectorAll('button')].some(button => button.textContent.includes('Salvar apuração') && button.disabled));
    assert.equal(posted.decisions.items['1'].supplierId, 'partial'); assert.equal(posted.decisions.items['1'].quantities['0002'], 1);
    await page.screenshot({ path: path.join(directory, 'desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(directory, 'mobile.png'), fullPage: true });
    assert.deepEqual(errors, []); console.log(JSON.stringify({ passed: true, screenshots: directory }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
