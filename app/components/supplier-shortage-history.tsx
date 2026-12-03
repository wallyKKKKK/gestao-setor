'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, PackageX, Plus, Search, Upload, X } from 'lucide-react';
import { SupplierShortageImport } from './supplier-shortage-import';
import { supabase } from '@/lib/supabase';
import { formatShortageTime, shortageDateRange, shortageDateTime, shortageLocalTime, shortageQuantities, shortageSearchPattern } from '@/lib/supplier-shortages';

type Product = { id: string; description: string; erp_code: string; ean: string };
type Shortage = {
  id: string; occurred_at: string; created_at: string; sector: string; created_by_name: string;
  product_name: string; product_code: string; product_ean: string; supplier: string;
  requested: number; confirmed: number; missing: number; reason: string; order_reference: string;
};
type Filters = { start: string; end: string; product: string; supplier: string; sector: string };
const columns = 'id,occurred_at,created_at,sector,created_by_name,product_name,product_code,product_ean,supplier,requested,confirmed,missing,reason,order_reference';
const pageSize = 50;
const inputClass = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50';
const primaryClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-semibold text-white disabled:opacity-50';

function initialFilters(): Filters {
  const today = shortageLocalTime().slice(0, 10);
  return { start: today, end: today, product: '', supplier: '', sector: '' };
}

function historyQuery(filters: Filters, count = false) {
  const range = shortageDateRange(filters.start, filters.end);
  if (!range) throw new Error('Período inválido.');
  let query = supabase.from('supplier_shortages').select(columns, count ? { count: 'exact' } : {});
  if (range.from) query = query.gte('occurred_at', range.from);
  if (range.until) query = query.lt('occurred_at', range.until);
  const product = shortageSearchPattern(filters.product);
  const supplier = shortageSearchPattern(filters.supplier);
  if (product) query = query.ilike('product_search', product);
  if (supplier) query = query.ilike('supplier', supplier);
  if (filters.sector) query = query.eq('sector', filters.sector);
  return query.order('occurred_at', { ascending: false }).order('id', { ascending: false });
}

export function SupplierShortageHistory({ sector, canSeeAll, sectors }: { sector: string; canSeeAll: boolean; sectors: string[] }) {
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(0);
  const [revision, reload] = useState(0);
  const [rows, setRows] = useState<Shortage[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const refresh = () => reload(value => value + 1);
    window.addEventListener('wally:app-refresh', refresh);
    return () => window.removeEventListener('wally:app-refresh', refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const result = await historyQuery(filters, true).range(page * pageSize, (page + 1) * pageSize - 1).abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (result.error) throw result.error;
        setRows(result.data);
        setTotal(result.count ?? 0);
      } catch {
        if (!controller.signal.aborted) {
          setRows([]);
          setTotal(0);
          setError('Não foi possível carregar o histórico de rupturas.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [filters, page, revision]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shortageDateRange(draft.start, draft.end)) {
      setFilterError('A data final deve ser igual ou posterior à inicial.');
      return;
    }
    setFilterError('');
    setPage(0);
    setFilters({ ...draft, sector: canSeeAll ? draft.sector : '' });
  }

  async function exportHistory() {
    setExporting(true);
    setError('');
    try {
      const snapshot = new Date().toISOString();
      const records: Shortage[] = [];
      const batch = 500;
      for (let offset = 0; ; offset += batch) {
        const { data, error: exportError } = await historyQuery(filters).lte('created_at', snapshot).range(offset, offset + batch - 1);
        if (exportError) throw exportError;
        records.push(...data);
        if (data.length < batch) break;
      }
      if (!records.length) { setNotice('Não há registros no filtro selecionado.'); return; }
      const XLSX = await import('xlsx-js-style');
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(records.map(row => ({
        Ocorrência: formatShortageTime(row.occurred_at), Produto: row.product_name, Código: row.product_code, EAN: row.product_ean,
        Fornecedor: row.supplier, Pedido: row.requested, Confirmado: row.confirmed, Ruptura: row.missing,
        Setor: row.sector, 'Lançado por': row.created_by_name, 'Lançado em': formatShortageTime(row.created_at),
        Referência: row.order_reference, Motivo: row.reason,
      })));
      worksheet['!autofilter'] = { ref: worksheet['!ref']! };
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Rupturas');
      XLSX.writeFile(workbook, `historico-rupturas-${shortageLocalTime().slice(0, 10)}.xlsx`);
    } catch {
      setError('Não foi possível exportar o histórico.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 p-4 text-slate-900 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-semibold">Histórico de rupturas</h1><p className="mt-1 text-sm text-slate-500">{canSeeAll ? 'Todos os setores' : sector}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} onClick={() => { setImporting(true); setNotice(''); }}><Upload size={16} /> Importar planilha</button>
          <button type="button" className={buttonClass} disabled={!total || loading || exporting} onClick={() => void exportHistory()}><Download size={16} /> {exporting ? 'Exportando…' : 'Exportar Excel'}</button>
          <button type="button" className={primaryClass} onClick={() => { setAdding(true); setNotice(''); }}><Plus size={17} /> Nova ruptura</button>
        </div>
      </div>
      <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-2 border-y border-slate-200 py-3">
        {([['start', 'Data inicial', 'date'], ['end', 'Data final', 'date'], ['supplier', 'Fornecedor', 'search'], ['product', 'Produto, código ou EAN', 'search']] as const).map(([key, label, type]) => (
          <label key={key} className={`grid min-w-0 gap-1 text-xs font-semibold ${type === 'date' ? 'w-36 max-w-full' : 'min-w-[9rem] flex-1'}`}>
            {label}<input type={type} className={inputClass} value={draft[key]} maxLength={120} onChange={event => setDraft(previous => ({ ...previous, [key]: event.target.value }))} />
          </label>
        ))}
        {canSeeAll && <div className="grid w-40 max-w-full gap-1 text-xs font-semibold"><label htmlFor="shortage-sector-filter">Setor</label><select id="shortage-sector-filter" className={inputClass} value={draft.sector} onChange={event => setDraft(previous => ({ ...previous, sector: event.target.value }))}><option value="">Todos</option>{sectors.map(value => <option key={value}>{value}</option>)}</select></div>}
        <button className={buttonClass}><Search size={15} /> Filtrar</button>
      </form>
      {(filterError || error) && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-700">{filterError || error}{error && <button type="button" onClick={() => reload(value => value + 1)} className={buttonClass}>Tentar novamente</button>}</div>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white" aria-busy={loading}>
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead><tr>{['Ocorrência', 'Produto', 'Fornecedor', 'Pedido', 'Confirmado', 'Ruptura', 'Lançado por', 'Setor', 'Motivo / referência'].map(label => <th key={label} scope="col" className="whitespace-nowrap px-3 py-2 text-xs font-semibold">{label}</th>)}</tr></thead>
          <tbody>
            {loading || !rows.length ? <tr><td colSpan={9} className="px-3 py-8 text-slate-500"><span className="flex items-center gap-2"><PackageX size={17} /> {loading ? 'Carregando histórico…' : error ? 'Histórico indisponível' : 'Nenhuma ruptura no período filtrado'}</span></td></tr> : rows.map(row => (
              <tr key={row.id} className="border-b border-slate-100 last:border-0">
                <td className="whitespace-nowrap px-3 py-2">{formatShortageTime(row.occurred_at)}</td>
                <td className="min-w-48 px-3 py-2"><span className="font-semibold">{row.product_name}</span><span className="block text-xs text-slate-500">{[row.product_code, row.product_ean].filter(Boolean).join(' · ')}</span></td>
                <td className="px-3 py-2">{row.supplier}</td><td className="px-3 py-2 tabular-nums">{row.requested}</td><td className="px-3 py-2 tabular-nums">{row.confirmed}</td><td className="px-3 py-2 font-semibold tabular-nums text-red-700">{row.missing}</td>
                <td className="min-w-36 px-3 py-2">{row.created_by_name}<span className="block text-xs text-slate-500">{formatShortageTime(row.created_at)}</span></td>
                <td className="px-3 py-2">{row.sector}</td><td className="min-w-32 break-words px-3 py-2">{[row.reason, row.order_reference].filter(Boolean).join(' · ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500"><span>{total} {total === 1 ? 'registro' : 'registros'}</span><div className="flex items-center gap-2"><button type="button" className={buttonClass} disabled={loading || page === 0} onClick={() => setPage(page - 1)}>Anterior</button><span>{page + 1} / {Math.max(1, Math.ceil(total / pageSize))}</span><button type="button" className={buttonClass} disabled={loading || (page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>Próxima</button></div></div>
      {importing && <SupplierShortageImport sector={sector} onClose={() => setImporting(false)} onSaved={() => {
        setImporting(false);
        setNotice('Importação registrada. A lista mantém os filtros selecionados.');
        setPage(0);
        reload(value => value + 1);
      }} />}
      {adding && <ShortageForm sector={sector} onClose={() => setAdding(false)} onSaved={() => {
        setAdding(false);
        setNotice('Ruptura registrada. A lista mantém os filtros selecionados.');
        setPage(0);
        reload(value => value + 1);
      }} />}
    </main>
  );
}

function ShortageForm({ sector, onClose, onSaved }: { sector: string; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [matches, setMatches] = useState<Product[]>([]);
  const [selected, setSelected] = useState<Product | null>(null);
  const [requested, setRequested] = useState('');
  const [confirmed, setConfirmed] = useState('0');
  const [occurred, setOccurred] = useState(shortageLocalTime);
  const quantities = shortageQuantities(requested, confirmed);

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (selected || name.trim().length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const pattern = shortageSearchPattern(name.normalize('NFD').replace(/\p{Diacritic}/gu, ''));
      if (!pattern) return;
      const { data } = await supabase.from('reallocation_products').select('id,description,erp_code,ean').ilike('search_text', pattern).limit(8).abortSignal(controller.signal);
      if (!controller.signal.aborted) setMatches(data || []);
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [name, selected]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) || '').trim();
    const timestamp = shortageDateTime(occurred);
    if (!name.trim() || !field('supplier') || !timestamp || !quantities) {
      setError('Preencha produto, fornecedor e data. A quantidade confirmada deve ser menor que a pedida.');
      return;
    }
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await supabase.from('supplier_shortages').insert({
        product_id: selected?.id ?? null, product_name: name.trim(), product_code: field('code'), product_ean: field('ean'),
        supplier: field('supplier'), occurred_at: timestamp, requested: quantities.requested, confirmed: quantities.confirmed,
        order_reference: field('reference'), reason: field('reason'),
      });
      if (result.error) throw result.error;
      onSaved();
    } catch {
      setError('Não foi possível registrar a ruptura. Os dados digitados foram mantidos.');
    } finally { saving.current = false; setBusy(false); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="shortage-form-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(620px,calc(100%-2rem))] overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 text-slate-900 backdrop:bg-black/45 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-2"><div><h2 id="shortage-form-title" className="text-lg font-semibold">Nova ruptura</h2><p className="text-xs text-slate-500">Setor: {sector}</p></div><button type="button" title="Fechar" aria-label="Fechar" className={buttonClass} disabled={busy} onClick={onClose}><X size={16} /></button></div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-3">
          <label className="col-span-2 grid gap-1 text-xs font-semibold">Produto<input className={inputClass} placeholder="Nome, código ou EAN" maxLength={300} required value={name} onChange={event => { setName(event.target.value); setSelected(null); setMatches([]); }} /></label>
          {!selected && matches.length > 0 && <ul aria-label="Produtos encontrados" className="col-span-2 max-h-36 overflow-y-auto rounded-md border border-slate-200">{matches.map(product => <li key={product.id}><button type="button" className="w-full px-3 py-1.5 text-left text-sm hover:bg-slate-50" onClick={() => { setSelected(product); setName(product.description); setMatches([]); }}>{product.description}<span className="ml-2 text-xs text-slate-500">{product.erp_code} · {product.ean}</span></button></li>)}</ul>}
          {([['code', 'Código ERP', 64, selected?.erp_code], ['ean', 'EAN', 32, selected?.ean]] as const).map(([key, label, max, value]) => <label key={`${key}:${selected?.id ?? 'manual'}`} className="grid gap-1 text-xs font-semibold">{label}<input name={key} className={inputClass} maxLength={max} defaultValue={value} readOnly={Boolean(selected)} /></label>)}
          <label className="col-span-2 grid gap-1 text-xs font-semibold sm:col-span-1">Fornecedor<input name="supplier" className={inputClass} maxLength={200} required /></label>
          <label className="col-span-2 grid gap-1 text-xs font-semibold sm:col-span-1">Ocorrência (Fortaleza)<input type="datetime-local" className={inputClass} value={occurred} onChange={event => setOccurred(event.target.value)} required /></label>
          <label className="grid gap-1 text-xs font-semibold">Qtd. pedida<input type="number" min={1} max={2147483647} step={1} className={inputClass} value={requested} onChange={event => setRequested(event.target.value)} required /></label>
          <label className="grid gap-1 text-xs font-semibold">Qtd. confirmada<input type="number" min={0} max={2147483647} step={1} className={inputClass} value={confirmed} onChange={event => setConfirmed(event.target.value)} required /></label>
          <output className="col-span-2 text-sm font-semibold text-red-700">Em ruptura: {quantities ? `${quantities.missing} un.` : '—'}</output>
          <label className="col-span-2 grid gap-1 text-xs font-semibold">Referência do pedido (opcional)<input name="reference" className={inputClass} maxLength={100} /></label>
          <label className="col-span-2 grid gap-1 text-xs font-semibold">Motivo (opcional)<textarea name="reason" className={`${inputClass} h-auto py-2`} rows={2} maxLength={500} /></label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" className={buttonClass} onClick={onClose} disabled={busy}>Cancelar</button><button className={primaryClass} disabled={busy}>{busy ? 'Registrando…' : 'Registrar ruptura'}</button></div>
      </form>
    </dialog>
  );
}
