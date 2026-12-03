const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'task-create-schedule-qa-'));
  const alias = {};
  for (const file of ['app/components/create-task-modal.tsx', 'app/constants.ts', 'lib/margin-flow-task.ts', 'lib/permissions.ts', 'lib/task-priority.ts', 'lib/task-recurrence.ts']) {
    const output = path.join(directory, path.basename(file).replace(/\.tsx?$/, '.js'));
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  const fields = path.join(directory, 'fields.js');
  fs.writeFileSync(fields, 'exports.MarginFlowTaskFields=()=>null;');
  alias['@/app/components/margin-flow-task-fields'] = fields;
  const entry = path.join(directory, 'entry.js');
  fs.writeFileSync(entry, `const React=require('react');const {createRoot}=require('react-dom/client');const {CreateTaskModal}=require('./create-task-modal');
    function App(){const [state,setState]=React.useState({taskTitle:'Teste',notes:'',assignedTo:'test',category:'Geral',taskPriority:'normal',taskScheduleMode:'pontual',oneOffDate:'2026-11-19',repeatInterval:1,selectedDays:[],tempSubtasks:[],displayDate:'19/11/2026',showAssignMenu:false,showCategoryMenu:false});const ref=React.useRef(null);window.scheduleState=state;const setters=Object.fromEntries(Object.keys(state).map(key=>['set'+key[0].toUpperCase()+key.slice(1),value=>setState(current=>({...current,[key]:value}))]));return React.createElement(CreateTaskModal,{...state,...setters,dateInputRef:ref,profiles:[],userRole:'admin',userSector:'Geral',marginRules:[],onToggleDay:()=>{},onClose:()=>{},onSave:()=>{},isSaving:false});}createRoot(document.getElementById('root')).render(React.createElement(App));`);
  await new Promise((resolve, reject) => webpack({ mode: 'development', entry, output: { path: directory, filename: 'bundle.js' }, resolve: { alias, modules: [path.join(root, 'node_modules')] }, devtool: false }, (error, stats) => error || stats.hasErrors() ? reject(error || new Error(stats.toString())) : resolve()));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<html><body><div id="root"></div></body></html>');
    await page.addScriptTag({ path: path.join(directory, 'bundle.js') });
    const date = page.locator('input[type="date"]');
    await date.waitFor();
    await date.fill('2026-11-25');
    await page.getByRole('button', { name: 'Mensal', exact: true }).click();
    await date.fill('2026-12-10');
    assert.deepEqual(await page.evaluate(() => window.scheduleState.selectedDays), ['10']);
    await page.getByRole('button', { name: 'Pontual', exact: true }).click();
    assert.equal(await date.inputValue(), '2026-11-25');
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Mensal', exact: true }).click();
      await page.getByRole('button', { name: 'Dia da semana', exact: true }).click();
      assert.equal(await date.count(), 0);
      await page.getByRole('button', { name: 'Dia fixo', exact: true }).click();
      await date.fill('2026-12-15');
      await page.getByRole('button', { name: 'Pontual', exact: true }).click();
      assert.equal(await date.inputValue(), '2026-11-25');
      await page.getByRole('button', { name: 'Semanal', exact: true }).click();
      assert.equal(await date.count(), 0);
      await page.getByRole('button', { name: 'Pontual', exact: true }).click();
    }
    assert.deepEqual(errors, []);
    console.log('Date mode switches preserve one-off dates and emit no React errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
