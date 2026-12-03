const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const webpackModule = require('next/dist/compiled/webpack/webpack');
const webpack = webpackModule.webpack || webpackModule.default;
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

(async () => {
  const root = path.resolve(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-sticky-qa-'));
  const alias = {};
  for (const file of ['app/components/app-shell-nav.tsx', 'app/components/app-sidebar.tsx', 'app/components/multi-checkbox-filter.tsx', 'app/components/task-drawer.tsx', 'app/constants.ts', 'lib/margin-flow-task.ts', 'lib/permissions.ts', 'lib/section-theme.ts', 'lib/task-priority.ts', 'lib/task-recurrence.ts']) {
    const output = path.join(directory, path.basename(file).replace(/\.tsx?$/, '.js'));
    fs.writeFileSync(output, ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText);
    alias['@/' + file.replace(/\.tsx?$/, '')] = output;
  }
  fs.writeFileSync(path.join(directory, 'api.js'), 'exports.fetchTradeTaskNotes=async()=>[];');
  alias['@/lib/api'] = path.join(directory, 'api.js');
  fs.writeFileSync(path.join(directory, 'supabase.js'), "exports.supabase={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})})})};");
  alias['@/lib/supabase'] = path.join(directory, 'supabase.js');
  fs.writeFileSync(path.join(directory, 'entry.js'), `const React=require('react');const {createRoot}=require('react-dom/client');const {AppShellNav}=require('./app-shell-nav');const noop=()=>{};function App(){const [tools,setTools]=React.useState(true);window.hideTools=()=>setTools(false);return React.createElement('div',{className:'app-responsive-root min-h-screen overflow-x-clip w-full'},React.createElement('div',{className:'md:pl-20'},React.createElement(AppShellNav,{section:'TAREFAS',sectionTitle:'Tarefas',sectionSubtitle:'HOJE',showTaskTools:tools,taskAction:React.createElement('button',{},'Lancar nova tarefa'),userId:'test',userRole:'admin',profiles:[],activeTab:'HOJE',filterUsers:[],userSector:'Geral',searchTerm:'',theme:'light',onActiveTabChange:noop,onFilterUsersChange:noop,onSearchTermChange:noop,onThemeToggle:noop,onOpenGlobalSearch:noop,onOpenProfile:noop,onOpenSettings:noop,onRefresh:noop,isRefreshing:false,notifications:[],unreadNotificationIds:[],browserNotificationPermission:'unsupported',notificationPreferences:{},onNotificationSelect:noop,onMarkAllNotificationsRead:noop,onRequestBrowserNotifications:noop,onNotificationPreferenceChange:noop}),React.createElement('div',{style:{height:3000}},'Conteudo de teste')));}createRoot(document.getElementById('root')).render(React.createElement(App));`);
  // Exercise the real navigation component with controlled tab and search state.
  const entryPath = path.join(directory, 'entry.js');
  const entry = fs.readFileSync(entryPath, 'utf8')
    .replace('window.hideTools=', "const [tab,setTab]=React.useState('HOJE');const [term,setTerm]=React.useState('');window.changeTab=setTab;window.hideTools=")
    .replace("activeTab:'HOJE'", 'activeTab:tab')
    .replace("searchTerm:''", 'searchTerm:term')
    .replace('onActiveTabChange:noop', 'onActiveTabChange:setTab')
    .replace('onSearchTermChange:noop', 'onSearchTermChange:setTerm')
    .replace("notifications:[],unreadNotificationIds:[],browserNotificationPermission:'unsupported'", "notifications:[{id:'test-notice',title:'Reuniao de teste',description:'Lembrete',tone:'amber',createdAt:'2026-11-17T13:00:00Z',section:'REUNIAO'}],unreadNotificationIds:[],browserNotificationPermission:'default'")
    .replace('const noop=', "const {AppSidebar}=require('./app-sidebar');const {TaskDrawer}=require('./task-drawer');const noop=")
    .replace("React.createElement('div',{className:'md:pl-20'}", "React.createElement(AppSidebar,{userId:'test',activeSection:'TAREFAS',availableSections:['TAREFAS','NOTAS'],onSectionChange:noop}),React.createElement('div',{className:'md:pl-20'}")
    .replace('function App(){', "function App(){const [task,setTask]=React.useState(null);window.openTask=()=>setTask({id:'test',title:'Detalhes da tarefa de teste',notes:'',category:'Geral',assigned_to:'test',sector:'Geral',priority:'normal',isDoneToday:false,repeat_days:'qui',repeat_interval:1});")
    .replace("React.createElement('div',{style:{height:3000}},'Conteudo de teste')", "React.createElement('div',{style:{height:3000}},'Conteudo de teste'),React.createElement(TaskDrawer,{task,profiles:[],user:{id:'test'},userRole:'admin',onClose:()=>setTask(null),onEdit:noop,onTradeNotesChanged:noop})");
  fs.writeFileSync(entryPath, entry);
  await new Promise((resolve,reject)=>webpack({mode:'development',entry:path.join(directory,'entry.js'),output:{path:directory,filename:'bundle.js'},resolve:{alias,modules:[path.join(root,'node_modules')]},devtool:false},(error,stats)=>error||stats.hasErrors()?reject(error||new Error(stats.toString())):resolve()));
  const css=await postcss([tailwind({base:root})]).process(fs.readFileSync(path.join(root,'app/globals.css'),'utf8'),{from:path.join(root,'app/globals.css')});
  const browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.setContent('<html><body><div id="root"></div></body></html>');
    await page.addStyleTag({content:css.css});await page.addScriptTag({path:path.join(directory,'bundle.js')});
    const search=page.getByRole('textbox',{name:'Buscar tarefas',exact:true});
    await search.waitFor();
    const header = page.locator('nav');
    const headerStyle = () => header.evaluate(el => {
      const { boxShadow, borderBottomColor } = getComputedStyle(el);
      return { boxShadow, borderBottomColor };
    });
    const flatHeader = { boxShadow: 'none', borderBottomColor: 'rgba(0, 0, 0, 0)' };
    assert.deepEqual(await headerStyle(), flatHeader);
    const refresh = page.getByRole('button', {name:'Atualizar dados do sistema'});
    const refreshBorder = () => refresh.evaluate(el => getComputedStyle(el).borderTopColor);
    assert.equal(await refreshBorder(), 'rgba(0, 0, 0, 0)');
    for (const theme of ['light', 'dark']) {
      for (const zoom of [1.1, 1.25, 1.75, 2.65, 1]) {
        await page.evaluate(({theme, zoom}) => {
          document.documentElement.dataset.theme = theme;
          document.documentElement.style.zoom = String(zoom);
        }, {theme, zoom});
        await header.evaluate(nav => {
          const sidebar = document.querySelector('.app-sidebar');
          const edge = sidebar.getBoundingClientRect().right;
          if (edge - nav.getBoundingClientRect().left < 2) throw new Error('Header does not overlap sidebar');
          if (getComputedStyle(nav).backgroundColor !== getComputedStyle(sidebar).backgroundColor) throw new Error('Header and sidebar backgrounds differ');
        });
      }
    }
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.style.zoom = '';
    });
    for (const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(350);
      await page.evaluate(()=>window.scrollTo(0,0));
      const before=await search.boundingBox();
      await page.evaluate(()=>window.scrollTo(0,800));
      await page.waitForFunction(()=>window.scrollY>=800);
      const after=await search.boundingBox();
      const nav=await page.locator('nav').boundingBox();
      assert.equal(nav.y,0);
      assert.equal(Math.round(after.y),Math.round(before.y));
      assert.ok(after.y+after.height<=height);
      await page.screenshot({path:path.join(directory,name+'.png')});
      await page.getByRole('button', {name:'Todas', exact:true}).click();
      await page.waitForFunction(()=>window.scrollY===0);
      await page.evaluate(()=>window.scrollTo(0,800));
      await page.waitForFunction(()=>window.scrollY>=800);
      await search.fill('teste');
      assert.ok(await page.evaluate(()=>window.scrollY>=800));
      await page.getByRole('button', {name:'Hoje', exact:true}).click();
      await page.waitForFunction(()=>window.scrollY===0);
      assert.equal(await search.inputValue(), 'teste');
      await page.evaluate(()=>window.scrollTo(0,800));
      await page.waitForFunction(()=>window.scrollY>=800);
      await page.evaluate(()=>window.changeTab('SEMANA'));
      await page.waitForFunction(()=>window.scrollY===0);
      await page.evaluate(()=>window.openTask());
      await page.getByRole('dialog', { name:'Detalhes da tarefa de teste' }).waitFor();
      await page.waitForTimeout(550);
      const drawer = await page.getByRole('dialog', { name:'Detalhes da tarefa de teste' }).boundingBox();
      const headerBox = await header.boundingBox();
      assert.equal(drawer.y, headerBox.y + headerBox.height);
      assert.ok(drawer.y + drawer.height <= height);
      assert.ok(await page.evaluate(()=>[110,200].every(y=>document.elementFromPoint(innerWidth-32,y)?.closest('[role="dialog"]'))));
      assert.equal(await page.evaluate(()=>Boolean(document.elementFromPoint(innerWidth-32,32)?.closest('nav'))),true);
      await page.screenshot({path:path.join(directory,name+'-drawer.png')});
      await page.getByRole('button',{name:'Fechar detalhes da tarefa',exact:true}).click();
      await page.getByRole('dialog').waitFor({state:'detached'});
    }
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>{
      document.documentElement.dataset.theme='dark';
      document.querySelector('.app-responsive-root').dataset.sectionTheme='TAREFAS';
    });
    assert.deepEqual(await headerStyle(), flatHeader);
    assert.equal(await refreshBorder(), 'rgba(0, 0, 0, 0)');
    await search.clear();
    await page.getByRole('button',{name:'Hoje',exact:true}).click();
    await page.waitForFunction(()=>{
      const active=[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Hoje');
      const tab=[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Semana');
      return active && getComputedStyle(active).backgroundColor==='rgb(32, 33, 38)' &&
        tab && getComputedStyle(tab).borderTopColor==='rgba(0, 0, 0, 0)';
    });
    const darkStyles=await search.evaluate(input=>{
      const tab=[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Hoje');
      const sibling=[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Semana');
      return {
        body: getComputedStyle(document.body).backgroundColor,
        workspace: getComputedStyle(input.closest('[data-section-theme]')).getPropertyValue('--app-bg').trim(),
        searchText: getComputedStyle(input).color,
        search: getComputedStyle(input).backgroundColor,
        searchBorder: getComputedStyle(input).borderTopColor,
        placeholder: getComputedStyle(input,'::placeholder').color,
        shadow: getComputedStyle(input).boxShadow,
        active: tab && getComputedStyle(tab).backgroundColor,
        activeBorder: tab && getComputedStyle(tab).borderTopColor,
        activeShadow: tab && getComputedStyle(tab).boxShadow,
        activeBottomBorder: tab && getComputedStyle(tab).borderBottomWidth,
        inactive: sibling && getComputedStyle(sibling).backgroundColor,
        inactiveBorder: sibling && getComputedStyle(sibling).borderTopColor,
        inactiveBottomBorder: sibling && getComputedStyle(sibling).borderBottomWidth,
      };
    });
    assert.equal(darkStyles.body,'rgb(24, 25, 29)');
    assert.equal(darkStyles.workspace,'#18191d');
    assert.equal(darkStyles.search,'rgb(32, 33, 38)');
    assert.equal(darkStyles.searchText,'rgb(183, 186, 194)');
    assert.equal(darkStyles.placeholder,'rgb(157, 161, 174)');
    assert.doesNotMatch(darkStyles.shadow,/7px 7px/);
    assert.equal(darkStyles.active,darkStyles.search);
    assert.equal(darkStyles.activeShadow,'none');
    assert.equal(darkStyles.activeBottomBorder,'0px');
    assert.equal(darkStyles.inactiveBottomBorder,'0px');
    assert.equal(darkStyles.inactive,'rgb(39, 40, 46)');
    assert.equal(darkStyles.inactiveBorder,'rgba(0, 0, 0, 0)');
    assert.equal(darkStyles.activeBorder,darkStyles.inactiveBorder);
    assert.equal(darkStyles.searchBorder,darkStyles.inactiveBorder);
    await page.screenshot({path:path.join(directory,'desktop-dark.png')});
    for (const zoom of [1, 1.25, 1.75, 3.5]) {
      await page.evaluate(value=>{ document.documentElement.style.zoom=String(value); },zoom);
      const tab=await page.getByRole('button',{name:'Hoje',exact:true}).boundingBox();
      const png=await page.screenshot({animations:'disabled'});
      const pixels=await page.evaluate(async ({data,x,y})=>{
        const img=new Image();
        img.src=`data:image/png;base64,${data}`;
        await img.decode();
        const canvas=document.createElement('canvas');
        canvas.width=img.width; canvas.height=img.height;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(img,0,0);
        return Array.from(ctx.getImageData(x,y-3,1,7).data);
      },{data:png.toString('base64'),x:Math.floor(tab.x+tab.width/2),y:Math.round(tab.y+tab.height)});
      const expected=pixels.slice(0,4);
      for (let offset=4;offset<pixels.length;offset+=4) assert.deepEqual(pixels.slice(offset,offset+4),expected,`Visible seam at zoom ${zoom}`);
    }
    await page.evaluate(()=>{ document.documentElement.style.zoom=''; });
    await page.getByRole('button', {name:'Abrir notificacoes'}).click();
    const notifications = page.getByRole('region', {name:'Notificações'});
    const background = locator => locator.evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(await notifications.locator('header').evaluate(el => getComputedStyle(el).backgroundImage), 'none');
    assert.equal(await background(notifications.locator('header')), 'rgb(39, 40, 46)');
    assert.equal(await background(notifications.locator('.overflow-y-auto')), 'rgb(24, 25, 29)');
    assert.equal(await background(notifications.getByRole('button', {name:/Avisos fora do sistema/i})), await notifications.evaluate(el => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--section-tint)';
      el.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    }));
    const markAllRead = notifications.getByRole('button', {name:'Marcar tudo como lido'});
    assert.equal(await markAllRead.isDisabled(), true);
    assert.equal(await background(markAllRead), 'rgb(48, 49, 56)');
    await page.screenshot({path:path.join(directory,'notifications-dark.png')});
    await page.keyboard.press('Escape');
    await notifications.waitFor({state:'detached'});
    await page.evaluate(()=>window.openTask());
    await page.getByRole('dialog',{name:'Detalhes da tarefa de teste'}).waitFor();
    await page.screenshot({path:path.join(directory,'desktop-dark-drawer.png'),animations:'disabled'});
    await page.getByRole('button',{name:'Fechar detalhes da tarefa',exact:true}).click();
    await page.getByRole('dialog').waitFor({state:'detached'});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(directory,'mobile-dark.png')});
    await page.evaluate(()=>window.hideTools());
    await search.waitFor({state:'detached'});
    assert.equal((await page.locator('nav').boundingBox()).y,0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({passed:true,screenshots:directory}));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
