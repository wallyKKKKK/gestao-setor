'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Download, Loader2, Upload } from 'lucide-react';
import { compareOrderCosts, costResolutionChoices, DEFAULT_BLOCKED_COST_SUPPLIERS, findCostHeader, findOrderHeader, importedUnitCost, normalizeCostProduct, normalizeCostSupplier, readCostRecords, type CostFillResult, type CostFillStatus, type CostResolution } from '@/lib/purchase-cost-fill';
import { columnLabel, exportFilledCostWorkbook, orderCostItems, readCostWorkbook, type CostWorkbook } from '@/lib/purchase-cost-workbook';
import { costQuotationValues, detectCostQuotationColumns } from '@/lib/purchase-cost-quotation';

const RULES_KEY = 'purchase-cost-blocked-suppliers:v1';
const fieldClass = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-50';
const labels: Record<CostFillStatus, string> = { ready: 'Pronto', missing: 'Não encontrado', blocked: 'Fornecedor bloqueado', conflict: 'Custos conflitantes', invalid: 'Histórico inválido', protected: 'Célula protegida', kept: 'Valor mantido' };
const money = (value: unknown) => typeof value === 'number' ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(value ?? '—');
const dateLabel = (value: string | null) => value ? value.split('-').reverse().join('/') : '—';

export function PurchaseCostUpdater() {
  const [order, setOrder] = useState<CostWorkbook | null>(null);
  const [costs, setCosts] = useState<CostWorkbook | null>(null);
  const [orderSheet, setOrderSheet] = useState(0);
  const [costSheet, setCostSheet] = useState(0);
  const [productColumn, setProductColumn] = useState(0);
  const [targetColumn, setTargetColumn] = useState(-1);
  const [headerRow, setHeaderRow] = useState(0);
  const [quotationEnabled, setQuotationEnabled] = useState(true);
  const [quantityColumn, setQuantityColumn] = useState(-1);
  const [supplierColumn, setSupplierColumn] = useState(-1);
  const [blocked, setBlocked] = useState<string[]>(DEFAULT_BLOCKED_COST_SUPPLIERS);
  const [ruleDraft, setRuleDraft] = useState(DEFAULT_BLOCKED_COST_SUPPLIERS.join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<'all' | 'ready' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [corrections, setCorrections] = useState<Record<number, CostResolution>>({});
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [correctionMode, setCorrectionMode] = useState<'history' | 'manual' | 'keep'>('history');
  const [recordRow, setRecordRow] = useState('');
  const [manualCost, setManualCost] = useState('');
  const [applyToProduct, setApplyToProduct] = useState(false);
  const [correctionError, setCorrectionError] = useState('');
  const correctionPanelRef = useRef<HTMLElement>(null);
  useEffect(() => { if (editingRow !== null) correctionPanelRef.current?.focus(); }, [editingRow]);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(RULES_KEY) ?? 'null');
      if (Array.isArray(stored) && stored.length <= 100 && stored.every(value => typeof value === 'string' && value.length <= 250)) {
        queueMicrotask(() => { setBlocked(stored); setRuleDraft(stored.join('\n')); });
      }
    } catch { /* A damaged browser preference must not prevent importing files. */ }
  }, []);

  const sheet = order?.sheets[orderSheet];
  const historySheet = costs?.sheets[costSheet];
  const costHeader = useMemo(() => historySheet ? findCostHeader(historySheet.rows) : null, [historySheet]);
  const records = useMemo(() => historySheet && costHeader ? readCostRecords(historySheet.rows, costHeader, costs?.date1904) : [], [historySheet, costHeader, costs?.date1904]);
  const items = useMemo(() => order && sheet && targetColumn >= 0 && targetColumn !== productColumn ? orderCostItems(order, sheet, productColumn, targetColumn, headerRow) : [], [order, sheet, productColumn, targetColumn, headerRow]);
  const analysis = useMemo(() => compareOrderCosts(items, records, blocked, corrections), [items, records, blocked, corrections]);
  const visible = analysis.rows.filter(row => (filter === 'all' || (filter === 'ready' ? row.status === 'ready' || row.status === 'kept' : row.status !== 'ready' && row.status !== 'kept')) && row.product.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
  const editing = analysis.rows.find(row => row.row === editingRow);
  const choices = useMemo(() => editing ? costResolutionChoices(editing.product, records, blocked) : [], [editing, records, blocked]);
  const repeated = editing ? items.filter(item => !item.formula && !item.merged && normalizeCostProduct(item.product) === normalizeCostProduct(editing.product)).length : 0;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / 100) - 1));
  const pageRows = visible.slice(currentPage * 100, currentPage * 100 + 100);
  const rulesChanged = ruleDraft.trim() !== blocked.join('\n');
  const embeddedCosts = order?.sheets.findIndex(candidate => Boolean(findCostHeader(candidate.rows))) ?? -1;
  const hasInputs = Boolean(order && costs && costHeader && targetColumn >= 0 && targetColumn !== productColumn);
  const quotationInvalid = quotationEnabled && (quantityColumn < 0 || supplierColumn < 0 || quantityColumn === supplierColumn || quantityColumn === targetColumn || supplierColumn === targetColumn);
  const quotationSummary = useMemo(() => {
    if (!sheet || !quotationEnabled || quotationInvalid) return null;
    const values = analysis.rows.map(row => costQuotationValues(row, sheet.rows[row.row - 1] ?? [], { headerRow, quantityColumn, supplierColumn }));
    return { count: values.filter(value => value.difference !== null).length, cost: values.reduce((sum, value) => sum + (value.costTotal ?? 0), 0), supplier: values.reduce((sum, value) => sum + (value.supplierTotal ?? 0), 0), difference: values.reduce((sum, value) => sum + (value.difference ?? 0), 0) };
  }, [sheet, quotationEnabled, quotationInvalid, analysis.rows, headerRow, quantityColumn, supplierColumn]);

  function resetCorrections() { setCorrections({}); setEditingRow(null); setCorrectionError(''); }
  function openCorrection(row: CostFillResult) {
    const previous = corrections[row.row];
    setEditingRow(row.row); setCorrectionMode(previous?.mode ?? (costResolutionChoices(row.product, records, blocked).length ? 'history' : 'manual'));
    setRecordRow(previous?.mode === 'history' ? String(previous.recordRow) : '');
    setManualCost(previous?.mode === 'manual' ? String(previous.cost).replace('.', ',') : '');
    setApplyToProduct(false); setCorrectionError(''); setNotice('');
  }
  function saveCorrection() {
    if (!editing || editing.formula || editing.merged || busy || rulesChanged) return;
    let correction: CostResolution;
    if (correctionMode === 'manual') {
      const cost = importedUnitCost(manualCost);
      if (cost === null) { setCorrectionError('Informe um custo unitário positivo, como 12,99.'); return; }
      correction = { mode: 'manual', cost };
    } else if (correctionMode === 'history') {
      const record = choices.find(item => item.row === Number(recordRow));
      if (!record) { setCorrectionError('Escolha um registro válido do histórico.'); return; }
      correction = { mode: 'history', recordRow: record.row };
    } else correction = { mode: 'keep' };
    const targets = items.filter(item => !item.formula && !item.merged && (applyToProduct ? normalizeCostProduct(item.product) === normalizeCostProduct(editing.product) : item.row === editing.row));
    setCorrections(previous => ({ ...previous, ...Object.fromEntries(targets.map(item => [item.row, correction])) }));
    setEditingRow(null); setCorrectionError(''); setNotice(`Decisão aplicada a ${targets.length} linha(s). A prévia e a exportação foram atualizadas.`);
  }

  function chooseOrderSheet(workbook: CostWorkbook, index: number) {
    resetCorrections();
    const header = findOrderHeader(workbook.sheets[index].rows);
    const quotationColumns = detectCostQuotationColumns(workbook.sheets[index].rows[header?.row ?? 0] ?? [], header?.target ?? -1);
    setQuantityColumn(quotationColumns.quantityColumn); setSupplierColumn(quotationColumns.supplierColumn);
    setOrderSheet(index); setHeaderRow(header?.row ?? 0); setProductColumn(header?.product ?? 0); setTargetColumn(header?.target ?? -1); setNotice('');
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>, kind: 'order' | 'costs') {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Use uma planilha com até 15 MB.');
      const workbook = readCostWorkbook(file.name, new Uint8Array(await file.arrayBuffer()));
      if (kind === 'order') {
        const index = workbook.sheets.findIndex(candidate => Boolean(findOrderHeader(candidate.rows)));
        setOrder(workbook); chooseOrderSheet(workbook, Math.max(0, index));
      } else {
        const index = workbook.sheets.findIndex(candidate => Boolean(findCostHeader(candidate.rows)));
        if (index < 0) throw new Error('O histórico precisa conter Produto, Custo, Fornecedor (ou Fornecedor N.F.) e Data NF. O arquivo anterior, se houver, foi mantido.');
        setCosts(workbook); setCostSheet(index); resetCorrections();
      }
      setFilter('all');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível ler a planilha.'); }
    finally { setBusy(false); }
  }

  function saveRules() {
    const list = ruleDraft.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    if (list.length > 100 || list.some(value => value.length > 250 || !normalizeCostSupplier(value))) { setError('Use até 100 nomes de fornecedores, com até 250 caracteres cada.'); return; }
    const unique = [...new Map(list.map(name => [normalizeCostSupplier(name), name])).values()];
    setBlocked(unique); setRuleDraft(unique.join('\n')); setError(''); resetCorrections();
    try { localStorage.setItem(RULES_KEY, JSON.stringify(unique)); setNotice('Bloqueios salvos neste navegador. A prévia foi recalculada.'); }
    catch { setError('Os bloqueios estão ativos nesta tela, mas o navegador não permitiu salvá-los para a próxima visita.'); }
  }

  async function download() {
    if (!order || !sheet || (!analysis.ready && !analysis.kept) || busy || !hasInputs || rulesChanged || editingRow !== null || quotationInvalid) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const bytes = exportFilledCostWorkbook(order, sheet.name, targetColumn, analysis.rows, quotationEnabled ? { headerRow, quantityColumn, supplierColumn } : undefined);
      const buffer = new ArrayBuffer(bytes.length); new Uint8Array(buffer).set(bytes);
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a'); link.href = url; link.download = order.name.replace(/\.xlsx$/i, '-custos-atualizados.xlsx'); link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setNotice(`Pedido gerado: ${analysis.ready} linhas preenchidas; ${analysis.pending} pendências preservadas. A prévia continua disponível.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o pedido. Os arquivos e a prévia foram mantidos.'); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-4 py-4 text-slate-900 sm:px-6">
    <header><h1 className="text-xl font-semibold">Atualizar custos do pedido</h1><p className="mt-1 text-sm text-slate-600">Última compra por produto, com exclusão de fornecedores bloqueados.</p></header>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 md:grid-cols-2">
      <section aria-labelledby="cost-order-title" className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
        <h2 id="cost-order-title" className="mb-3 font-semibold">Pedido</h2>
        <label className="grid min-w-0 gap-2 text-sm"><span className="flex items-center gap-2"><Upload size={16} /> Importar pedido (.xlsx)</span><input type="file" accept=".xlsx" onChange={event => void importFile(event, 'order')} className="max-w-full text-xs" /></label>
        {order && sheet && <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
          <p className="break-words text-xs text-slate-600 sm:col-span-2">{order.name}</p>
          <label className="grid min-w-0 gap-1 text-xs font-semibold">Aba do pedido<select className={fieldClass} value={orderSheet} onChange={event => chooseOrderSheet(order, Number(event.target.value))}>{order.sheets.map((candidate, index) => <option key={candidate.name} value={index}>{candidate.name}</option>)}</select></label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold">Linha do cabeçalho<input type="number" className={fieldClass} min={1} max={Math.min(30, sheet.rows.length)} value={headerRow + 1} onChange={event => { setHeaderRow(Math.max(0, Math.min(29, Number(event.target.value) - 1))); resetCorrections(); setNotice(''); }} /></label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold">Coluna do produto<select className={fieldClass} value={productColumn} onChange={event => { setProductColumn(Number(event.target.value)); resetCorrections(); setNotice(''); }}>{Array.from({ length: sheet.columns }, (_, column) => <option key={column} value={column}>{columnLabel(sheet, headerRow, column)}</option>)}</select></label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold">Coluna para preencher<select className={fieldClass} value={targetColumn} onChange={event => { setTargetColumn(Number(event.target.value)); resetCorrections(); setNotice(''); }}><option value={-1}>Escolha a coluna</option>{Array.from({ length: sheet.columns }, (_, column) => <option disabled={column === productColumn} key={column} value={column}>{columnLabel(sheet, headerRow, column)}</option>)}</select></label>
        </div>}
      </section>
      <section aria-labelledby="cost-history-title" className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
        <h2 id="cost-history-title" className="mb-3 font-semibold">Custos</h2>
        <label className="grid min-w-0 gap-2 text-sm"><span className="flex items-center gap-2"><Upload size={16} /> Importar histórico de custos (.xlsx)</span><input type="file" accept=".xlsx" onChange={event => void importFile(event, 'costs')} className="max-w-full text-xs" /></label>
        {order && <div className="mt-3"><button type="button" className={buttonClass} disabled={embeddedCosts < 0} onClick={() => { setCosts(order); setCostSheet(embeddedCosts); resetCorrections(); setNotice(''); }}>Usar histórico dentro do pedido</button>{embeddedCosts < 0 && <p className="mt-2 text-xs text-slate-600">Nenhuma aba do pedido contém as quatro colunas obrigatórias, incluindo fornecedor.</p>}</div>}
        {costs && <div className="mt-3 grid min-w-0 gap-2"><p className="break-words text-xs text-slate-600">{costs.name}</p><label className="grid min-w-0 gap-1 text-xs font-semibold">Aba de custos<select className={fieldClass} value={costSheet} onChange={event => { setCostSheet(Number(event.target.value)); resetCorrections(); setNotice(''); }}>{costs.sheets.map((candidate, index) => <option key={candidate.name} value={index}>{candidate.name}</option>)}</select></label>{costHeader ? <p className="text-xs text-slate-600">{records.length} registros · Produto, Custo, Fornecedor N.F. e Data N.F.</p> : <p role="alert" className="text-sm text-red-800">Esta aba não contém as quatro colunas obrigatórias.</p>}</div>}
      </section>
    </fieldset>
    {order && sheet && <section aria-label="Cálculos da cotação" className="rounded-lg border border-slate-200 bg-white p-4">
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={quotationEnabled} disabled={busy} onChange={event => { setQuotationEnabled(event.target.checked); setNotice(''); }} />Incluir totais e diferença/economia no Excel</label>
      {quotationEnabled && <>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{([['quantity', 'Quantidade da cotação', quantityColumn], ['supplier', 'Preço unitário do fornecedor', supplierColumn]] as const).map(([key, label, value]) => <label key={key} className="grid min-w-0 gap-1 text-xs font-semibold">{label}<select className={fieldClass} value={value} disabled={busy} onChange={event => { (key === 'quantity' ? setQuantityColumn : setSupplierColumn)(Number(event.target.value)); setNotice(''); }}><option value={-1}>Escolha a coluna</option>{Array.from({ length: sheet.columns }, (_, column) => <option key={column} disabled={column === targetColumn} value={column}>{columnLabel(sheet, headerRow, column)}</option>)}</select></label>)}</div>
        <p className="mt-2 text-xs text-slate-600">Serão adicionadas três colunas ao final da aba, sem substituir os totais existentes. Positivo em vermelho = mais caro; negativo em verde = economia. Linhas com custo pendente, quantidade ou preço inválido ficam sem cálculo.</p>
        {quotationInvalid && <p className="mt-2 text-sm text-amber-900">Selecione colunas diferentes para quantidade, preço do fornecedor e custo recente antes de baixar, ou desative os cálculos.</p>}
        {quotationSummary && hasInputs && <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm"><p>{quotationSummary.count} de {analysis.rows.length} linhas com comparação</p><p>Custo recente: <strong>{money(quotationSummary.cost)}</strong></p><p>Fornecedor: <strong>{money(quotationSummary.supplier)}</strong></p><p className={quotationSummary.difference > 0 ? 'text-red-700' : quotationSummary.difference < 0 ? 'text-emerald-700' : ''}>Diferença / economia: <strong>{money(quotationSummary.difference)}</strong></p></div>}
      </>}
    </section>}
    <details className="border-y border-slate-200 py-3"><summary className="cursor-pointer text-sm font-semibold">Fornecedores bloqueados ({blocked.length})</summary><div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]"><label className="grid gap-1 text-xs font-semibold">Nomes e variações bloqueadas — um por linha<textarea className={`${fieldClass} h-28 py-2`} maxLength={25100} value={ruleDraft} disabled={busy} onChange={event => setRuleDraft(event.target.value)} /></label><div className="flex flex-col items-start justify-end gap-2"><p className="max-w-sm text-xs text-slate-600">Acentos, pontuação, espaços e sufixos como LTDA são normalizados. A lista fica salva neste navegador.</p><button className={buttonClass} type="button" disabled={busy} onClick={saveRules}>Salvar bloqueios</button></div></div></details>
    {rulesChanged && <p className="text-sm text-amber-900">Há alterações nos fornecedores bloqueados. Salve os bloqueios antes de baixar o pedido.</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" /> Processando planilha…</p>}
    <section aria-labelledby="cost-preview-title" className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="cost-preview-title" className="font-semibold">Prévia do preenchimento</h2><button type="button" disabled={busy || !hasInputs || (!analysis.ready && !analysis.kept) || rulesChanged || editingRow !== null || quotationInvalid} onClick={() => void download()} className="inline-flex min-h-9 items-center gap-2 rounded-md bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50"><Download size={16} /> Confirmar e baixar pedido</button></div>
      {!hasInputs ? <p className="py-8 text-sm text-slate-600">Importe o pedido e os custos, depois escolha a coluna que será preenchida.</p> : <>
        <p className="my-3 text-sm">{analysis.ready} linhas prontas · {analysis.pending} pendências · {analysis.blockedCount} registros de custos bloqueados</p>
        {analysis.kept > 0 && <p className="mb-3 text-sm">{analysis.kept} linha(s) com valor original mantido por decisão manual.</p>}
        {editing && <section ref={correctionPanelRef} tabIndex={-1} aria-label={`Corrigir linha ${editing.row}`} className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="font-semibold">Corrigir linha {editing.row} · {editing.product}</h3>
          <p className="mt-1 text-xs text-slate-600">Valor atual: {money(editing.current)}. {editing.detail}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold">Como corrigir<select className={fieldClass} value={correctionMode} onChange={event => { setCorrectionMode(event.target.value as typeof correctionMode); setCorrectionError(''); }}><option value="history" disabled={!choices.length}>Escolher custo do histórico</option><option value="manual">Informar custo manualmente</option><option value="keep">Manter valor atual sem alterar</option></select></label>
            {correctionMode === 'history' && <label className="grid min-w-0 gap-1 text-xs font-semibold">Registro do histórico<select className={fieldClass} value={recordRow} onChange={event => setRecordRow(event.target.value)}><option value="">Escolha o custo</option>{choices.map(record => <option key={record.row} value={record.row}>{money(record.cost)} · {record.date ? dateLabel(record.date) : 'Data NF inválida'} · {record.supplier} · linha {record.row}</option>)}</select></label>}
            {correctionMode === 'manual' && <label className="grid gap-1 text-xs font-semibold">Custo unitário (R$)<input className={fieldClass} inputMode="decimal" maxLength={30} value={manualCost} placeholder="0,00" onChange={event => setManualCost(event.target.value)} /></label>}
          </div>
          <p className="mt-2 text-xs text-slate-600">A escolha é manual e pode substituir a sugestão automática. Fornecedores bloqueados não aparecem nas opções do histórico. Os arquivos de origem não serão modificados.</p>
          {repeated > 1 && <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={applyToProduct} onChange={event => setApplyToProduct(event.target.checked)} />Aplicar às {repeated} linhas deste mesmo produto</label>}
          {correctionError && <p role="alert" className="mt-2 text-sm text-red-800">{correctionError}</p>}
          <div className="mt-3 flex gap-2"><button type="button" className={buttonClass} disabled={busy || rulesChanged} onClick={saveCorrection}>Salvar correção</button><button type="button" className={buttonClass} onClick={() => { setEditingRow(null); setCorrectionError(''); }}>Cancelar</button></div>
        </section>}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Filtrar prévia" className="flex flex-wrap gap-1">
            {([['all', 'Todas'], ['ready', 'Prontas'], ['pending', 'Pendências']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} className={`${buttonClass} ${filter === key ? 'bg-slate-100' : ''}`} onClick={() => { setFilter(key); setPage(0); }}>{label}</button>)}
          </div>
          <input type="search" aria-label="Buscar produto na prévia" placeholder="Buscar produto" className={`${fieldClass} max-w-sm`} value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
        </div>
        <div className="max-h-[550px] overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[1000px] text-left text-sm">
            <thead className="sticky top-0 bg-slate-50"><tr>{['Linha', 'Produto', 'Valor atual', 'Custo encontrado', 'Data NF', 'Fornecedor', 'Situação', 'Correção'].map(label => <th key={label} scope="col" className="px-3 py-2 text-xs">{label}</th>)}</tr></thead>
            <tbody>{pageRows.map(row => <tr key={row.row} className="border-t border-slate-100">
              <td className="px-3 py-2">{row.row}</td>
              <td className="min-w-56 px-3 py-2 font-semibold">{row.product}</td>
              <td className="whitespace-nowrap px-3 py-2">{money(row.current)}</td>
              <td className="whitespace-nowrap px-3 py-2 font-semibold">{row.cost === null ? '—' : money(row.cost)}</td>
              <td className="whitespace-nowrap px-3 py-2">{dateLabel(row.date)}</td>
              <td className="min-w-48 px-3 py-2">{row.supplier || '—'}</td>
              <td className={`min-w-56 px-3 py-2 ${row.status === 'ready' ? 'text-emerald-800' : 'text-amber-900'}`}><span className="font-semibold">{labels[row.status]}</span><span className="block text-xs">{row.detail}</span></td>
              <td className="px-3 py-2">{row.formula || row.merged ? <span className="text-xs text-slate-600">Preservada</span> : <div className="flex gap-2"><button type="button" aria-label={`Corrigir linha ${row.row}`} className={buttonClass} disabled={busy || rulesChanged} onClick={() => openCorrection(row)}>{corrections[row.row] ? 'Editar' : 'Corrigir'}</button>{corrections[row.row] && <button type="button" aria-label={`Desfazer correção linha ${row.row}`} className={buttonClass} disabled={busy} onClick={() => { setCorrections(previous => { const next = { ...previous }; delete next[row.row]; return next; }); setEditingRow(null); setNotice('Correção desfeita. A análise automática foi restaurada para esta linha.'); }}>Desfazer</button>}</div>}</td>
            </tr>)}</tbody>
          </table>
          {!visible.length && <p className="p-6 text-sm text-slate-600">Nenhuma linha neste filtro.</p>}
        </div>
        {visible.length > 100 && <div className="mt-2 flex items-center justify-end gap-2 text-sm"><button className={buttonClass} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {Math.ceil(visible.length / 100)}</span><button className={buttonClass} disabled={(currentPage + 1) * 100 >= visible.length} onClick={() => setPage(currentPage + 1)}>Próxima</button></div>}
        <p className="mt-3 text-xs text-slate-600">Somente as linhas prontas serão preenchidas. Pendências, fórmulas e células mescladas são preservadas. As demais abas e a formatação são mantidas; fórmulas dependentes recalculam ao abrir no Excel. Totais já gravados como números não são alterados. Os arquivos originais não são alterados.</p>
      </>}
    </section>
  </main>;
}
