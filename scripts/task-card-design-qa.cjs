const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const artifacts = path.join(root, 'output', 'playwright');
  fs.mkdirSync(artifacts, { recursive: true });
  const directory = fs.mkdtempSync(path.join(artifacts, 'task-card-design-'));
  const alias = {};
  for (const file of ['app/components/task-item.tsx', 'app/components/task-occurrence-notice.tsx', 'lib/task-card-tone.ts', 'lib/task-recurrence.ts', 'lib/task-priority.ts', 'lib/margin-flow-task.ts', 'lib/permissions.ts']) {
    const output = path.join(directory, path.basename(file).replace(/\.tsx?$/, '.js'));
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const api = path.join(directory, 'api.js');
  fs.writeFileSync(api, 'for(const name of ["addAuditLog","addTaskHistory","updateTaskCompletion","updateTaskSubtasks"]){exports[name]=async(...args)=>{window.lastMutation={name,args}}}');
  alias['@/lib/api'] = api;
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, `const React=require('react');const {createRoot}=require('react-dom/client');const {TaskItem}=require('./task-item');
    const base={assigned_to:'user',category:'Geral',priority:'alta',lastOcc:'2026-11-19',nextOcc:'2026-11-26',repeat_days:'qui',isDoneToday:false,notes:'Conferir pedido do fornecedor',subtasks:[{title:'Conferir itens',done:false},{title:'Enviar retorno',done:false}]};
    const variants=[['default','NIVEA',{}],['progress','Em andamento',{workflow_status:'em_andamento',workflow_started_by:'user',workflow_started_by_name:'Wally'}],['done','Concluída',{isDoneToday:true}],['late','Atrasada',{lastOcc:'2026-11-18'}],['previous','Pendência anterior',{previousIncompleteOccurrence:'2026-11-12'}],['advanced','Adiantada',{schedule_override_type:'advanced'}],['postponed','Adiada',{schedule_override_type:'postponed'}]];
    function App(){const [tasks,setTasks]=React.useState(variants.map(([id,title,changes])=>({...base,id,title,...changes,subtasks:base.subtasks.map(sub=>({...sub,done:!!changes.isDoneToday}))})));return React.createElement('main',{style:{maxWidth:1060,margin:'auto',padding:20},'data-section-theme':'TAREFAS'},tasks.map(task=>React.createElement(TaskItem,{key:task.id,task,profiles:[{id:'user',full_name:'Wally',sector:'Geral'}],userRole:'admin',currentUser:{id:'user'},canDelete:true,allowAdvance:true,onUpdate:()=>{},onView:t=>window.openedTask=t.id,onToggle:t=>setTasks(items=>items.map(item=>item.id===t.id?{...item,isDoneToday:!item.isDoneToday,subtasks:item.subtasks.map(sub=>({...sub,done:!item.isDoneToday}))}:item)),onEdit:t=>window.editedTask=t.id,onDelete:id=>window.deletedTask=id,onScheduleOverride:()=>{},onWorkflowChange:(t,status)=>window.workflow={id:t.id,status}})))}createRoot(document.getElementById('root')).render(React.createElement(App));`);
  await new Promise((resolve, reject) => webpack({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js' }, resolve: { alias, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const cssPath = path.join(root, 'app/globals.css');
  const css = await postcss([tailwind({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-11-19T15:00:00Z') });
    await page.setContent('<html data-theme="light"><body><div id="root"></div></body></html>');
    await page.addStyleTag({ content: css.css });
    await page.addScriptTag({ path: path.join(directory, 'bundle.js') });
    const cards = page.locator('[data-task-card]');
    await cards.nth(6).waitFor();
    const normal = page.locator('[data-task-tone="default"]');
    const initial = await normal.boundingBox();
    assert(initial.height >= 128 && initial.height <= 140, `Keep compact desktop height: ${initial.height}`);
    const border = await normal.evaluate(el => getComputedStyle(el).borderTopColor);
    await normal.hover();
    await page.waitForTimeout(250);
    assert.equal(await normal.evaluate(el => getComputedStyle(el).borderTopColor), border);
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(250);
      const restingShadow = await normal.evaluate(el => getComputedStyle(el).boxShadow);
      const restingBox = await normal.boundingBox();
      await normal.hover();
      await page.waitForTimeout(300);
      assert.notEqual(await normal.evaluate(el => getComputedStyle(el).boxShadow), restingShadow);
      assert.deepEqual(await normal.boundingBox(), restingBox);
      assert.equal(await normal.evaluate(el => getComputedStyle(el).borderTopColor), theme === 'light' ? border : await normal.evaluate(el => getComputedStyle(el).backgroundColor));
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      assert.equal(await normal.evaluate(el => getComputedStyle(el).boxShadow), restingShadow);
      const gradients = await cards.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundImage));
      assert.equal(new Set(gradients).size, 7);
      assert(gradients.every(gradient => gradient.startsWith('linear-gradient')));
      assert.equal(await normal.locator('.task-card-metadata .rounded-full').count(), 0);
      const relief = normal.getByRole('button', { name: 'Mostrar subtarefas' });
      assert.match(await relief.evaluate(el => getComputedStyle(el).backgroundImage), /^linear-gradient/);
      assert.notEqual(await relief.evaluate(el => getComputedStyle(el).boxShadow), 'none');
      assert((await relief.boundingBox()).width <= 180);
      const contrasts = await cards.evaluateAll(nodes => {
        const ctx = document.createElement('canvas').getContext('2d');
        function luminance(color) {
          ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
          const values = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
          return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
        }
        return nodes.flatMap(node => {
          const style = getComputedStyle(node);
          const backgrounds = ['--task-card-top', '--task-card-bottom'].map(key => luminance(style.getPropertyValue(key)));
          return [...node.querySelectorAll('h3, .task-card-metadata > span')].map(text => {
            const color = luminance(getComputedStyle(text).color);
            return { tone: node.dataset.taskTone, text: text.textContent, ratio: Math.min(...backgrounds.map(bg => (Math.max(color, bg) + 0.05) / (Math.min(color, bg) + 0.05))) };
          });
        });
      });
      assert(contrasts.every(item => item.ratio >= 4.5), `Low contrast in ${theme}: ${JSON.stringify(contrasts.filter(item => item.ratio < 4.5))}`);
      await page.screenshot({ path: path.join(directory, `${theme}-desktop.png`), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.screenshot({ path: path.join(directory, `${theme}-mobile.png`), fullPage: true });
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
    await normal.getByRole('button', { name: 'Mostrar subtarefas' }).click();
    await normal.getByText('Conferir itens', { exact: true }).click();
    await normal.getByText('1/2', { exact: true }).waitFor();
    await normal.getByRole('button', { name: 'Ocultar subtarefas' }).click();
    await normal.getByRole('button', { name: /^NIVEA/ }).click();
    assert.equal(await page.evaluate(() => window.openedTask), 'default');
    await normal.hover();
    await normal.getByTitle('Marcar em andamento', { exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.workflow), { id: 'default', status: 'em_andamento' });
    await normal.getByRole('button', { name: 'Editar tarefa', exact: true }).click();
    assert.equal(await page.evaluate(() => window.editedTask), 'default');
    await normal.getByRole('button', { name: 'Concluir tarefa', exact: true }).click();
    await page.locator('[data-task-card]').first().getByText('2/2', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, screenshots: directory }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
