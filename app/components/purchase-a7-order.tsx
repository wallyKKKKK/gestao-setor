'use client';

import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Download, Loader2, Save, Upload } from 'lucide-react';
import { columnLabel, readCostWorkbook, type CostWorkbook } from '@/lib/purchase-cost-workbook';
import { readOrderColors } from '@/lib/purchase-order-colors';
import { buildA7Csv, classifyOrderText, cnpjText, colorSignalKey, DEFAULT_SHORTAGE_TERMS, detectA7Order, orderTextKey, readA7Lines, readStoreCnpjs, registeredStoreCnpjs, reviewA7Order, storeKey, validA7Cnpj, type A7RegisteredStore, type A7Columns, type A7LineEdit, type A7Rules, type OrderColor, type OrderDecision, type SignalDecision } from '@/lib/purchase-a7-order';

const field = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm';
const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-50';
const primary = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50';
const decisionLabels = { buy: 'Comprar', shortage: 'Ruptura', review: 'Conferir', ignore: 'Ignorar' };
const profileKey = 'purchase-a7-order-profiles:v2';
type Profile = { name: string; signature: string; columns: A7Columns; rules: A7Rules; priceMode: 'unit' | 'total' };
const emptyColumns: A7Columns = { product: -1, store: -1, barcode: -1, quantity: -1, price: -1 };
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function validProfile(value: unknown): value is Profile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as Profile;
  return typeof profile.name === 'string' && profile.name.length <= 120 && typeof profile.signature === 'string' &&
    ['unit', 'total'].includes(profile.priceMode) && Boolean(profile.columns) &&
    ['product', 'store', 'barcode', 'quantity', 'price'].every(key => Number.isInteger(profile.columns[key as keyof A7Columns]) && profile.columns[key as keyof A7Columns] >= -1 && profile.columns[key as keyof A7Columns] < 500) &&
    Array.isArray(profile.rules?.terms) && profile.rules.terms.length <= 100 && profile.rules.terms.every(term => typeof term === 'string' && term.length <= 200) &&
    Boolean(profile.rules.colors && typeof profile.rules.colors === 'object') && Object.values(profile.rules.colors).every(decision => ['buy', 'shortage', 'review', 'ignore'].includes(decision));
}

const noBranches: A7RegisteredStore[] = [];
export function PurchaseA7Order({ branches = noBranches, branchesLoading = false, branchesError = '', onReloadBranches }: { branches?: A7RegisteredStore[]; branchesLoading?: boolean; branchesError?: string; onReloadBranches?: () => void }) {
  const [order, setOrder] = useState<CostWorkbook | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [header, setHeader] = useState(0);
  const [columns, setColumns] = useState<A7Columns>(emptyColumns);
  const [colors, setColors] = useState<ReturnType<typeof readOrderColors>>({ marks: [], conditional: false });
  const [rules, setRules] = useState<A7Rules>({ terms: DEFAULT_SHORTAGE_TERMS, colors: {} });
  const [priceMode, setPriceMode] = useState<'unit' | 'total'>('unit');
  const [registry, setRegistry] = useState<CostWorkbook | null>(null);
  const [registrySheet, setRegistrySheet] = useState(0);
  const [registryHeader, setRegistryHeader] = useState(0);
  const [registryName, setRegistryName] = useState(0);
  const [registryCnpj, setRegistryCnpj] = useState(-1);
  const [storeOverrides, setStoreOverrides] = useState<Record<string, string>>({});
  const [edits, setEdits] = useState<Record<number, A7LineEdit>>({});
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileName, setProfileName] = useState('');
  const [chosenProfile, setChosenProfile] = useState('');
  const [ack, setAck] = useState(false);
  const [conditionalReviewed, setConditionalReviewed] = useState(false);
  const [filter, setFilter] = useState<'all' | OrderDecision>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(profileKey) ?? '[]');
      if (Array.isArray(stored)) queueMicrotask(() => setProfiles(stored.filter(validProfile).slice(0, 30)));
      if (!localStorage.getItem(profileKey) && localStorage.getItem('purchase-a7-order-profiles:v1')) queueMicrotask(() => setNotice('A análise agora é por linha. Confirme novamente as cores e salve seus modelos; os modelos antigos por coluna não serão aplicados.'));
    } catch { /* Fall back to explicit analysis when browser preferences are unavailable. */ }
  }, []);

  const sheet = order?.sheets[sheetIndex];
  const registryTab = registry?.sheets[registrySheet];
  const stores = useMemo(() => registeredStoreCnpjs(branches, registryTab && registryCnpj >= 0 ? readStoreCnpjs(registryTab.rows, registryHeader, registryName, registryCnpj) : undefined), [branches, registryTab, registryHeader, registryName, registryCnpj]);
  useEffect(() => { queueMicrotask(() => setAck(false)); }, [stores]);
  const lines = useMemo(() => sheet && columns.barcode >= 0 && columns.quantity >= 0 ? readA7Lines(sheet.rows, header, columns, colors.marks.filter(mark => mark.row > header + 1), priceMode) : [], [sheet, header, columns, colors.marks, priceMode]);
  const analysis = useMemo(() => reviewA7Order(lines, rules, stores, storeOverrides, edits), [lines, rules, stores, storeOverrides, edits]);
  const visible = analysis.rows.filter(row => (filter === 'all' || (filter === 'review' ? row.decision === 'review' || (row.decision === 'buy' && !row.valid) : row.decision === filter)) && `${row.product} ${row.barcode} ${row.store}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / 100) - 1));
  const signature = sheet ? JSON.stringify(sheet.rows[header]?.map(orderTextKey) ?? []) : '';
  const signalGroups = useMemo(() => {
    const result = new Map<string, { mark: OrderColor; rows: Set<number> }>();
    for (const line of lines) for (const mark of line.colors) {
      const key = colorSignalKey(mark); const group = result.get(key) ?? { mark, rows: new Set<number>() }; group.rows.add(line.row); result.set(key, group);
    }
    return [...result.entries()];
  }, [lines]);
  const textGroups = useMemo(() => {
    const result = new Map<string, { text: string; rows: Set<number> }>();
    for (const line of lines) for (const signal of line.textSignals) if (classifyOrderText(signal.text, rules.terms)) {
      const key = orderTextKey(signal.text);
      const group = result.get(key) ?? { text: signal.text, rows: new Set<number>() }; group.rows.add(line.row); result.set(key, group);
    }
    return [...result.values()];
  }, [lines, rules.terms]);
  const storeNames = [...new Set(lines.map(line => line.store))];

  function invalidate() { setAck(false); setConditionalReviewed(false); setNotice(''); }
  function changeRules(next: A7Rules) { setRules(next); invalidate(); }
  function selectSheet(workbook: CostWorkbook, index: number) {
    const selected = workbook.sheets[index]; const detected = detectA7Order(selected.rows);
    const nextColumns = detected?.columns ?? emptyColumns;
    const nextHeader = detected?.header ?? 0;
    const nextColors = readOrderColors(workbook, selected.name);
    setSheetIndex(index); setHeader(nextHeader); setColumns(nextColumns); setColors(nextColors);
    setRules({ terms: DEFAULT_SHORTAGE_TERMS, colors: {} }); setEdits({}); setStoreOverrides({}); setPage(0); invalidate();
  }
  function selectRegistry(workbook: CostWorkbook, index: number) {
    const rows = workbook.sheets[index].rows;
    const row = rows.slice(0, 30).findIndex(cells => cells.some(value => orderTextKey(value).startsWith('CNPJ')));
    const keys = rows[Math.max(0, row)]?.map(orderTextKey) ?? [];
    setRegistrySheet(index); setRegistryHeader(Math.max(0, row));
    setRegistryCnpj(keys.findIndex(value => value.startsWith('CNPJ')));
    setRegistryName(Math.max(0, keys.findIndex(value => ['LOJA', 'FILIAL', 'NOME', 'APELIDO', 'APELIDOUNNEG', 'APELIDOUNNEGOCIO', 'UNNEG', 'CODIGO'].includes(value))));
    setStoreOverrides({}); invalidate();
  }
  async function upload(event: ChangeEvent<HTMLInputElement>, kind: 'order' | 'registry') {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Use arquivos .xlsx com até 15 MB.');
      const workbook = readCostWorkbook(file.name, new Uint8Array(await file.arrayBuffer()));
      if (kind === 'order') { selectSheet(workbook, Math.max(0, workbook.sheets.findIndex(candidate => Boolean(detectA7Order(candidate.rows))))); setOrder(workbook); }
      else { selectRegistry(workbook, Math.max(0, workbook.sheets.findIndex(candidate => candidate.rows.slice(0, 30).some(row => row.some(value => orderTextKey(value).startsWith('CNPJ')))))); setRegistry(workbook); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível analisar a planilha.'); }
    finally { setBusy(false); }
  }
  function saveProfile() {
    if (!sheet || !profileName.trim()) { setError('Informe um nome para o fornecedor/modelo.'); return; }
    const profile: Profile = { name: profileName.trim(), signature, columns, rules, priceMode };
    const next = [...profiles.filter(item => item.name !== profile.name), profile].slice(-30);
    try { localStorage.setItem(profileKey, JSON.stringify(next)); setProfiles(next); setChosenProfile(profile.name); setNotice('Modelo salvo neste navegador. Classificações manuais de linhas e CNPJs não fazem parte do modelo.'); setError(''); }
    catch { setError('O navegador não permitiu salvar o modelo.'); }
  }
  function applyProfile() {
    const profile = profiles.find(item => item.name === chosenProfile);
    if (!profile || !sheet) return;
    if (profile.signature !== signature) { setError('Os cabeçalhos deste arquivo diferem do modelo salvo. Configure os sinais novamente para evitar aplicar regras na coluna errada.'); return; }
    setColumns(profile.columns); setRules(profile.rules); setPriceMode(profile.priceMode); setEdits({}); invalidate(); setError(''); setNotice('Modelo aplicado. Confira novamente a prévia antes de exportar.');
  }
  function editLine(row: number, patch: A7LineEdit) { setEdits(previous => ({ ...previous, [row]: { ...previous[row], ...patch } })); setAck(false); setNotice(''); }
  function download() {
    if (!ack || busy || branchesLoading || !analysis.included.length || (colors.conditional && !conditionalReviewed)) return;
    try {
      const csv = buildA7Csv(analysis.included);
      const url = URL.createObjectURL(new Blob([csv.text], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = (order?.name ?? 'pedido').replace(/\.xlsx$/i, '') + '-preparado.csv'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setError(''); setNotice(`CSV gerado: ${csv.lines} linhas agrupadas, ${analysis.units} unidades, ${analysis.stores} lojas. ${analysis.shortages.length} rupturas e ${analysis.pending.length} pendências ficaram fora. A prévia foi mantida.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o CSV.'); }
  }

  return <main className="mx-auto flex max-w-[1480px] flex-col gap-4 px-4 py-4 text-slate-900 sm:px-6">
    <header><h1 className="text-xl font-semibold">Preparar pedido</h1><p className="mt-1 text-sm text-slate-600">Revise os sinais e as lojas antes de gerar o CSV de compra.</p></header>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 lg:grid-cols-2">
      <section aria-labelledby="a7-order-title" className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
        <h2 id="a7-order-title" className="mb-3 font-semibold">Pedido e retorno do fornecedor</h2>
        <label className="grid min-w-0 gap-2 text-sm"><span className="flex items-center gap-2"><Upload size={16} /> Importar pedido (.xlsx)</span><input type="file" accept=".xlsx" className="max-w-full text-xs" onChange={event => void upload(event, 'order')} /></label>
        {order && sheet && <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
          <p className="break-words text-xs text-slate-600 sm:col-span-2">{order.name}</p>
          <label className="grid gap-1 text-xs font-semibold">Aba do pedido<select className={field} value={sheetIndex} onChange={event => { try { selectSheet(order, Number(event.target.value)); setError(''); } catch { setError('Não foi possível ler as cores desta aba.'); } }}>{order.sheets.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-semibold">Linha do cabeçalho<input type="number" className={field} min={1} max={30} value={header + 1} onChange={event => { setHeader(Math.max(0, Math.min(29, Number(event.target.value) - 1))); setEdits({}); invalidate(); }} /></label>
          {([['product', 'Produto'], ['store', 'Loja ou CNPJ'], ['barcode', 'Código de barras'], ['quantity', 'Quantidade'], ['price', 'Valor para comparar']] as const).map(([key, label]) => <label key={key} className="grid min-w-0 gap-1 text-xs font-semibold">{label}<select className={field} value={columns[key]} onChange={event => { setColumns(previous => ({ ...previous, [key]: Number(event.target.value) })); setEdits({}); invalidate(); }}><option value={-1}>Não informado</option>{Array.from({ length: sheet.columns }, (_, column) => <option key={column} value={column}>{columnLabel(sheet, header, column)}</option>)}</select></label>)}
          <label className="grid gap-1 text-xs font-semibold">Tipo do valor<select className={field} value={priceMode} onChange={event => { setPriceMode(event.target.value as 'unit' | 'total'); invalidate(); }}><option value="unit">Preço unitário × quantidade</option><option value="total">Total da linha</option></select></label>
        </div>}
      </section>
      <section aria-labelledby="a7-registry-title" className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
        <h2 id="a7-registry-title" className="mb-3 font-semibold">Lojas e CNPJs</h2>
        <p role="status" className="text-sm">{branchesLoading ? 'Carregando lojas de Cadastros…' : `${branches.filter(branch => branch.is_active && validA7Cnpj(cnpjText(branch.cnpj))).length} lojas ativas com CNPJ disponíveis de Cadastros.`}</p>
        <p className="mt-2 text-xs text-slate-600">O vínculo usa o nome ou código da loja cadastrada. Lojas sem correspondência e vínculos conflitantes devem ser confirmados na prévia.</p>
        {branchesError && <p role="alert" className="mt-2 text-sm text-red-800">{branchesError}</p>}
        {onReloadBranches && <button type="button" className={`${button} mt-3`} disabled={branchesLoading} onClick={() => { invalidate(); onReloadBranches(); }}>Atualizar lojas cadastradas</button>}
        <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold">Usar uma planilha de lojas como alternativa</summary><div className="mt-3">
        <label className="grid min-w-0 gap-2 text-sm"><span className="flex items-center gap-2"><Upload size={16} /> Importar relação de lojas (.xlsx)</span><input type="file" accept=".xlsx" className="max-w-full text-xs" onChange={event => void upload(event, 'registry')} /></label>
        <p className="mt-3 text-xs text-slate-600">Opcional. Se houver divergência com Cadastros, o vínculo exigirá confirmação manual.</p>
        {registry && registryTab && <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
          <p className="break-words text-xs text-slate-600 sm:col-span-2">{registry.name}</p>
          <label className="grid gap-1 text-xs font-semibold">Aba de lojas<select className={field} value={registrySheet} onChange={event => selectRegistry(registry, Number(event.target.value))}>{registry.sheets.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}</select></label>
          <label className="grid gap-1 text-xs font-semibold">Cabeçalho das lojas<input type="number" className={field} min={1} max={30} value={registryHeader + 1} onChange={event => { setRegistryHeader(Math.max(0, Math.min(29, Number(event.target.value) - 1))); setStoreOverrides({}); invalidate(); }} /></label>
          {([['name', 'Nome ou código da loja', registryName], ['cnpj', 'CNPJ da loja', registryCnpj]] as const).map(([key, label, value]) => <label key={key} className="grid min-w-0 gap-1 text-xs font-semibold">{label}<select className={field} value={value} onChange={event => { (key === 'name' ? setRegistryName : setRegistryCnpj)(Number(event.target.value)); setStoreOverrides({}); invalidate(); }}><option value={-1}>Escolha a coluna</option>{Array.from({ length: registryTab.columns }, (_, column) => <option key={column} value={column}>{columnLabel(registryTab, registryHeader, column)}</option>)}</select></label>)}
        </div>}
        </div></details>
      </section>
    </fieldset>
    {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" /> Analisando arquivo…</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {sheet && <>
      <section aria-labelledby="a7-signals-title" className="min-w-0 border-y border-slate-200 py-3">
        <h2 id="a7-signals-title" className="mb-2 font-semibold">Análise por linha</h2>
        <p className="mb-3 text-xs text-slate-600">Textos e cores são analisados na linha inteira. Confirme o significado das cores; sinais contraditórios ficam como Conferir. Cada linha pode ser corrigida individualmente na prévia.</p>
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <div><h3 className="mb-2 text-sm font-semibold">Textos encontrados nas linhas</h3>
            <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold">Expressões de ruptura</summary><textarea aria-label="Expressões de ruptura" className={`${field} mt-2 h-24 py-2`} value={rules.terms.join('\n')} maxLength={20000} onChange={event => changeRules({ ...rules, terms: event.target.value.split('\n').slice(0, 100) })} /></details>
            <div className="mt-3 max-h-32 overflow-auto text-xs">{textGroups.map((signal, index) => <p key={index} className="py-1">“{signal.text}” · {signal.rows.size} linhas · {decisionLabels[classifyOrderText(signal.text, rules.terms)!]}</p>)}{!textGroups.length && <p className="text-slate-600">Nenhuma expressão conhecida nas linhas do pedido.</p>}</div>
          </div>
          <div><h3 className="mb-2 text-sm font-semibold">Cores de fonte e fundo</h3><div className="max-h-64 overflow-auto">{signalGroups.map(([key, group]) => <label key={key} className="mb-2 grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2 text-xs"><span className="flex min-w-0 items-center gap-2"><span className="h-4 w-4 shrink-0 rounded-sm border border-slate-300" style={{ backgroundColor: group.mark.color.startsWith('#') ? group.mark.color : undefined }} /><span>{group.mark.kind === 'font' ? 'Fonte' : 'Fundo'} {group.mark.color} · {group.rows.size} linhas</span></span><select aria-label={`Significado ${key}`} className={field} value={rules.colors[key] ?? 'review'} onChange={event => changeRules({ ...rules, colors: { ...rules.colors, [key]: event.target.value as SignalDecision } })}>{(['review', 'shortage', 'buy', 'ignore'] as const).map(value => <option key={value} value={value}>{decisionLabels[value]}</option>)}</select></label>)}{!signalGroups.length && <p className="text-xs text-slate-600">Nenhuma cor não neutra encontrada nas células de dados.</p>}</div></div>
        </div>
        {colors.conditional && <label className="mt-3 flex items-start gap-2 rounded-md bg-amber-50 p-3 text-xs text-amber-900"><input type="checkbox" checked={conditionalReviewed} onChange={event => { setConditionalReviewed(event.target.checked); setAck(false); }} />Há formatação condicional nesta aba. Essas cores não são calculadas automaticamente. Confirme que revisou esse tipo de marcação e classificou as linhas na prévia.</label>}
      </section>
      <details className="border-b border-slate-200 pb-3"><summary className="cursor-pointer text-sm font-semibold">Vínculo das lojas ({storeNames.length})</summary><datalist id="a7-store-options">{[...new Set([...stores.values()].flatMap(values => [...values]))].map(value => <option key={value} value={value} />)}</datalist><div className="mt-3 grid max-h-64 gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3">{storeNames.map(name => {
        const key = storeKey(name); const candidates = stores.get(key); const direct = cnpjText(name); const value = storeOverrides[key] ?? (validA7Cnpj(direct) ? direct : candidates?.size === 1 ? [...candidates][0] : '');
        return <label key={name} className="grid min-w-0 gap-1 text-xs font-semibold">{name || 'Loja não informada'}<input aria-label={`CNPJ para ${name || 'loja não informada'}`} className={field} placeholder="CNPJ exato da loja" list="a7-store-options" value={value} onChange={event => { setStoreOverrides(previous => ({ ...previous, [key]: event.target.value })); setAck(false); setNotice(''); }} />{value && !validA7Cnpj(cnpjText(value)) && <span className="text-red-800">Use os 14 dígitos, sem completar números.</span>}</label>;
      })}</div></details>
      <details className="border-b border-slate-200 pb-3"><summary className="cursor-pointer text-sm font-semibold">Modelo do fornecedor · salvo neste navegador</summary><div className="mt-3 flex flex-wrap gap-2"><input aria-label="Nome do modelo" maxLength={120} className={`${field} max-w-xs`} placeholder="Fornecedor / modelo" value={profileName} onChange={event => setProfileName(event.target.value)} /><button className={button} onClick={saveProfile}><Save size={15} /> Salvar modelo</button><select aria-label="Modelo salvo" className={`${field} max-w-xs`} value={chosenProfile} onChange={event => setChosenProfile(event.target.value)}><option value="">Escolha um modelo</option>{profiles.map(profile => <option key={profile.name}>{profile.name}</option>)}</select><button className={button} disabled={!chosenProfile} onClick={applyProfile}>Aplicar modelo</button></div></details>
      <section aria-labelledby="a7-preview-title" className="min-w-0">
        <h2 id="a7-preview-title" className="mb-3 font-semibold">Prévia do pedido</h2>
        <div className="mb-3 grid gap-2 text-sm sm:grid-cols-3"><p>Antes: <strong>{money(analysis.beforeValue)}</strong></p><p>Retirado por ruptura: <strong>{money(analysis.shortageValue)}</strong>{!analysis.missingPrices && analysis.beforeValue > 0 ? ` (${(analysis.shortageValue / analysis.beforeValue * 100).toFixed(2)}%)` : ''}</p><p>Pedido exportável: <strong>{money(analysis.afterValue)}</strong></p></div>
        {analysis.missingPrices > 0 && <p className="mb-3 text-xs text-amber-900">Valores parciais: {analysis.missingPrices} linhas sem valor/quantidade para comparação. Não há estimativa de preço.</p>}
        {analysis.pending.length > 0 && <p className="mb-3 text-xs text-amber-900">Fora do CSV por pendências, além das rupturas: {money(analysis.pendingValue)}.</p>}
        {Math.abs(analysis.adjustmentValue) > 0.005 && <p className="mb-3 text-xs text-slate-700">Efeito dos ajustes de quantidade nos itens que serão comprados: {analysis.adjustmentValue > 0 ? '+' : ''}{money(analysis.adjustmentValue)}. Esse valor não faz parte da redução por ruptura.</p>}
        <p className="mb-3 text-sm">{analysis.included.length} linhas válidas para comprar · {analysis.shortages.length} rupturas · {analysis.pending.length} pendências · {analysis.units} unidades · {analysis.stores} lojas</p>
        <div className="mb-3 flex flex-wrap gap-2"><div role="group" aria-label="Filtrar pedido" className="flex flex-wrap gap-1">{(['all', 'buy', 'shortage', 'review'] as const).map(value => <button key={value} className={button} aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(0); }}>{value === 'all' ? 'Todas' : decisionLabels[value]}</button>)}</div><input type="search" aria-label="Buscar no pedido" className={`${field} max-w-xs`} placeholder="Produto, loja ou código" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} /></div>
        <div className="max-h-[550px] overflow-auto rounded-lg border border-slate-200 bg-white"><table className="w-full min-w-[1100px] text-left text-sm"><thead className="sticky top-0 bg-slate-50"><tr>{['Linha', 'Produto / loja', 'CNPJ', 'Código de barras', 'Qtd.', 'Valor', 'Decisão', 'Motivo'].map(label => <th key={label} className="px-2 py-2 text-xs">{label}</th>)}</tr></thead><tbody>{visible.slice(currentPage * 100, currentPage * 100 + 100).map(row => <tr key={row.row} className="border-t border-slate-100"><td className="px-2 py-2">{row.row}</td><td className="min-w-52 px-2 py-2"><strong>{row.product || 'Sem descrição'}</strong><span className="block text-xs">{row.store || 'Sem loja'}</span></td><td className="px-2 py-2 text-xs">{row.cnpj || 'Vincular loja'}</td><td className="min-w-40 p-1"><input aria-label={`Código de barras linha ${row.row}`} className={field} value={row.barcode} onChange={event => editLine(row.row, { barcode: event.target.value })} /></td><td className="min-w-24 p-1"><input aria-label={`Quantidade linha ${row.row}`} type="number" min={1} step={1} className={field} value={String(row.quantity ?? '')} onChange={event => editLine(row.row, { quantity: event.target.value })} /></td><td className="whitespace-nowrap px-2 py-2">{row.amount === null ? '—' : money(row.amount)}</td><td className="min-w-32 p-1"><select aria-label={`Decisão linha ${row.row}`} className={field} value={row.decision} onChange={event => editLine(row.row, { decision: event.target.value as OrderDecision })}>{(['buy', 'shortage', 'review'] as const).map(value => <option key={value} value={value}>{decisionLabels[value]}</option>)}</select></td><td className="min-w-64 px-2 py-2 text-xs">{row.reasons.map(reason => <p key={reason}>{reason}</p>)}{row.errors.map(message => <p key={message} className="text-red-800">{message}</p>)}</td></tr>)}</tbody></table>{!visible.length && <p className="p-5 text-sm text-slate-600">Nenhuma linha neste filtro.</p>}</div>
        {visible.length > 100 && <div className="mt-2 flex justify-end gap-2 text-sm"><button className={button} disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {Math.ceil(visible.length / 100)}</span><button className={button} disabled={(currentPage + 1) * 100 >= visible.length} onClick={() => setPage(currentPage + 1)}>Próxima</button></div>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={ack} onChange={event => setAck(event.target.checked)} />Revisei a prévia: rupturas e pendências ficarão fora do CSV.</label><button className={primary} disabled={busy || branchesLoading || !ack || !analysis.included.length || (colors.conditional && !conditionalReviewed)} onClick={download}><Download size={16} /> Baixar pedido (.csv)</button></div>
        <p className="mt-3 text-xs text-slate-600">Layout: cnpj;codigobarras;quantidade. Repetições do mesmo CNPJ e código de barras são somadas. Os identificadores devem estar cadastrados no A7; esta tela não consulta o ERP nem completa zeros. Apenas CNPJs numéricos de 14 dígitos são aceitos nesta versão. Os arquivos originais não são alterados.</p>
      </section>
    </>}
  </main>;
}
