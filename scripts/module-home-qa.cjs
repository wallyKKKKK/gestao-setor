const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'module-home-qa-'));
  const alias = {};
  for (const file of ['app/components/module-home.tsx', 'lib/section-theme.ts']) {
    const output = path.join(directory, path.basename(file).replace(/\.tsx?$/, '.js'));
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, `const React=require('react');const {createRoot}=require('react-dom/client');const {ModuleHome}=require('./module-home');const {SECTION_THEMES}=require('./section-theme');const root=createRoot(document.getElementById('root'));window.renderHome=(availableSections=Object.keys(SECTION_THEMES))=>root.render(React.createElement(ModuleHome,{availableSections,dailyOverview:{todayTasks:3,overdueTasks:1,futureTasks:7,oneOffTasks:1,completedToday:2,meetingsToday:1,nextMeetingTitle:'',nextMeetingTime:'',unreadNotifications:2,focusItems:[{id:'late',title:'Revisar pedido pendente',detail:'Atrasada',tab:'ATRASADOS'}]},userName:'Wally Teste',userSector:'Compras Perfumaria',onOpenSection:(...args)=>window.openedModule=args,onOpenGlobalSearch:()=>window.openedSearch=true}));window.renderHome();`);
  await new Promise((resolve, reject) => webpack({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js' }, resolve: { alias, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const cssPath = path.join(root, 'app/globals.css');
  const css = await postcss([tailwind({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath });
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 900 } });
    await page.setContent('<html data-theme="light"><body><div class="flex h-dvh flex-col overflow-hidden"><header class="h-16 shrink-0">Início</header><div id="root" class="min-h-0 flex-1" data-section-theme="INICIO"></div></div></body></html>');
    await page.addStyleTag({ content: css.css });
    await page.addScriptTag({ path: path.join(directory, 'bundle.js') });
    const modules = page.getByRole('region', { name: 'Módulos', exact: true });
    const shortcuts = page.getByRole('region', { name: 'Resumo do dia' });
    await modules.getByRole('button', { name: 'Tarefas', exact: true }).waitFor();
    assert.equal(await modules.getByRole('button').count(), 16);
    const taskCard = modules.getByRole('button', { name: 'Tarefas', exact: true });
    const cardBox = await taskCard.boundingBox();
    assert.deepEqual(await taskCard.evaluate(el => [getComputedStyle(el).transitionProperty, getComputedStyle(el.parentElement, '::before').transitionProperty]), ['transform', 'opacity']);
    await taskCard.hover();
    await page.waitForFunction(({ x, y }) => {
      const box = document.getElementById('module-home-TAREFAS-title').closest('button').getBoundingClientRect();
      return box.y <= y - 3.9 && box.x >= x + 1.9;
    }, cardBox);
    assert.equal(await taskCard.locator('span > svg.lucide-arrow-up-right').evaluate(el => getComputedStyle(el).translate), 'none');
    await page.mouse.move(0, 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(({ x, y }) => {
      const box = document.getElementById('module-home-TAREFAS-title').closest('button').getBoundingClientRect();
      return box.x === x && box.y === y;
    }, cardBox);
    await taskCard.hover();
    const liftedBox = await taskCard.boundingBox();
    assert.equal(liftedBox.x, cardBox.x + 2);
    assert.equal(liftedBox.y, cardBox.y - 4);
    assert.equal(await taskCard.evaluate(el => getComputedStyle(el).transitionDuration), '0s');
    assert.equal(await taskCard.evaluate(el => getComputedStyle(el.parentElement, '::before').transitionDuration), '0s');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await modules.getByRole('button', { name: 'Tarefas', exact: true }).press('Enter');
    assert.deepEqual(await page.evaluate(() => window.openedModule), ['TAREFAS', 'HOJE']);
    await shortcuts.getByRole('button', { name: /Atrasadas/ }).click();
    assert.deepEqual(await page.evaluate(() => window.openedModule), ['TAREFAS', 'ATRASADOS']);
    assert.equal(await shortcuts.getByRole('button').count(), 5);
    await page.evaluate(() => { window.openedModule = null; });
    await page.getByRole('region', { name: 'Foco do dia' }).getByRole('button', { name: /Revisar pedido pendente/ }).click();
    assert.deepEqual(await page.evaluate(() => window.openedModule), ['TAREFAS', 'ATRASADOS']);
    await page.getByRole('button', { name: 'Buscar no sistema' }).click();
    assert.equal(await page.evaluate(() => window.openedSearch), true);
    await page.getByRole('region', { name: 'Foco do dia' }).locator('ul').evaluate(list => list.append(list.firstElementChild.cloneNode(true)));
    for (const [theme, width, height] of [['light', 1920, 864], ['dark', 1440, 900], ['dark', 390, 844], ['light', 320, 700]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), true);
      const scrollArea = page.getByRole('region', { name: 'Lista de módulos', exact: true });
      const summaryBefore = await shortcuts.boundingBox();
      const modulesBefore = await modules.boundingBox();
      const scrollSize = await scrollArea.evaluate(el => ({ client: el.clientHeight, scroll: el.scrollHeight }));
      assert(scrollSize.client > 100, `Modules need usable height at ${width}x${height}`);
      if (width >= 1440) assert(scrollSize.scroll <= scrollSize.client + 1, `Four complete module rows must fit without scrolling: ${JSON.stringify({ width, height, ...scrollSize })}`);
      await scrollArea.evaluate(el => { el.scrollTop = el.scrollHeight; });
      assert.deepEqual(await shortcuts.boundingBox(), summaryBefore);
      assert.deepEqual(await modules.boundingBox(), modulesBefore);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      const lastModule = await modules.getByRole('button').last().boundingBox();
      assert(lastModule.y + lastModule.height <= height);
      if (scrollSize.scroll > scrollSize.client) assert(await scrollArea.evaluate(el => el.scrollTop > 0));
      await scrollArea.evaluate(el => { el.scrollTop = 0; });
      const cardColors = await modules.getByRole('button').evaluateAll(buttons => buttons.map(button => {
        const style = getComputedStyle(button);
        const title = document.getElementById(button.getAttribute('aria-labelledby'));
        const description = document.getElementById(button.getAttribute('aria-describedby'));
        return {
          gradient: style.backgroundImage,
          title: getComputedStyle(title).color,
          description: getComputedStyle(description).color,
        };
      }));
      assert.equal(new Set(cardColors.map(card => card.gradient)).size, 16);
      for (const card of cardColors) {
        assert.match(card.gradient, /^linear-gradient/);
        assert.equal(card.title, 'rgb(255, 255, 255)');
        assert.equal(card.description, 'rgb(255, 255, 255)');
      }
      await page.screenshot({ path: path.join(directory, `${theme}-${width}.png`), fullPage: true });
      if (width === 1920) {
        await scrollArea.locator('ul').evaluate(grid => {
          for (let i = 0; i < 5; i++) { const copy = grid.firstElementChild.cloneNode(true); copy.dataset.testExtra = 'true'; grid.append(copy); }
        });
        assert(await scrollArea.evaluate(el => el.scrollHeight > el.clientHeight));
        const area = await scrollArea.boundingBox();
        const fifthRow = await scrollArea.locator('li').last().boundingBox();
        assert(fifthRow.y >= area.y + area.height - 1, `The fifth row must remain entirely below the visible area: ${JSON.stringify({ area, fifthRow, scroll: await scrollArea.evaluate(el => el.scrollTop) })}`);
        await scrollArea.locator('[data-test-extra]').evaluateAll(nodes => nodes.forEach(node => node.remove()));
      }
    }
    await page.evaluate(() => window.renderHome(['NOTAS']));
    await modules.getByRole('button', { name: 'Bloco de notas' }).waitFor();
    assert.equal(await modules.getByRole('button').count(), 1);
    assert.equal(await shortcuts.count(), 0);
    console.log(JSON.stringify({ passed: true, screenshots: directory }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
