'use client';

import { useMemo, useRef, useState, useEffect, type ChangeEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { analyzeShortageImport, detectShortageColumns, type ShortageImportRow } from '@/lib/supplier-shortage-import';
import { shortageDateTime, shortageLocalTime, shortageQuantities } from '@/lib/supplier-shortages';

type Sheet = { name: string; data: unknown[][]; header: NonNullable<ReturnType<typeof detectShortageColumns>> };
const input = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-slate-50 px-2 text-sm';
const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-50';

async function digest(value: BufferSource) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', value))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function SupplierShortageImport({ sector, onClose, onSaved }: { sector: string; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileHash, setFileHash] = useState('');
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [responseColumn, setResponseColumn] = useState(-1);
  const [supplier, setSupplier] = useState('');
  const [occurred, setOccurred] = useState(shortageLocalTime);
  const [tab, setTab] = useState<'summary' | 'preview' | 'issues'>('preview');
  const [edits, setEdits] = useState<Record<string, Partial<ShortageImportRow>>>({});
  const sheet = sheets[sheetIndex];
  const analysis = useMemo(() => sheet ? analyzeShortageImport(sheet.data, sheet.header.headerRow, { ...sheet.header.columns, response: responseColumn }) : null, [sheet, responseColumn]);
  const rows = useMemo(() => analysis?.rows.map(row => ({ ...row, ...edits[row.key] })) ?? [], [analysis, edits]);
  const included = rows.filter(row => row.included);
  const invalid = included.some(row => !row.name.trim() || row.name.length > 300 || row.code.length > 64 || !/^\d{8,14}$/.test(row.ean) || !shortageQuantities(row.requested, row.confirmed));
  const missing = included.reduce((sum, row) => sum + (shortageQuantities(row.requested, row.confirmed)?.missing ?? 0), 0);

  useEffect(() => { dialog.current?.showModal(); }, []);

  function edit(key: string, patch: Partial<ShortageImportRow>) {
    setEdits(previous => ({ ...previous, [key]: { ...previous[key], ...patch } }));
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setSheets([]);
    setEdits({});
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Use um arquivo com até 10 MB.');
      const bytes = await file.arrayBuffer();
      const XLSX = await import('xlsx');
      const book = XLSX.read(bytes, { type: 'array', sheetRows: 10002 });
      const options: Sheet[] = [];
      for (const name of book.SheetNames) {
        const ws = book.Sheets[name];
        if (XLSX.utils.decode_range(ws['!fullref'] || ws['!ref'] || 'A1').e.r > 10000) throw new Error('Importe no máximo 10.000 linhas por arquivo.');
        const data = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
        const header = detectShortageColumns(data);
        if (header) options.push({ name, data, header });
      }
      if (!options.length) throw new Error('Não encontrei colunas de produto e quantidade. Use Embalagem/Produto, Qtd. e Cód. de Barras/EAN.');
      setFileName(file.name);
      setFileHash(await digest(bytes));
      setSheets(options);
      setSheetIndex(0);
      const response = options[0].header.columns.response;
      setResponseColumn(response);
      setSupplier(options[0].header.headers[response] || '');
      setTab('preview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível ler a planilha.');
    } finally { lock.current = false; setBusy(false); }
  }

  async function confirm() {
    if (lock.current || !sheet) return;
    const timestamp = shortageDateTime(occurred);
    if (!supplier.trim() || !timestamp || invalid || !included.length || included.length > 2000) {
      setError('Confira fornecedor, data, EANs e quantidades. Marque de 1 a 2.000 produtos válidos.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const fingerprint = await digest(new TextEncoder().encode(JSON.stringify([fileHash, sheet.name, responseColumn, supplier.trim().toLocaleLowerCase('pt-BR'), occurred.slice(0, 10)])));
      const payload = rows.flatMap((row, index) => row.included ? [{
        product_id: null, product_name: row.name.trim(), product_code: row.code.trim(), product_ean: row.ean.trim(),
        supplier: supplier.trim(), occurred_at: timestamp, requested: Number(row.requested), confirmed: Number(row.confirmed),
        reason: row.reason.trim(), order_reference: '', import_fingerprint: fingerprint, import_row: index,
      }] : []);
      const { error: importError } = await supabase.from('supplier_shortages').insert(payload);
      if (importError) {
        if (importError.code === '23505') throw new Error('Este arquivo já foi registrado para o mesmo fornecedor e dia. Confira o histórico antes de importar novamente.');
        throw new Error('Não foi possível confirmar a importação. A prévia foi mantida; confira a conexão e tente novamente.');
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar a importação.');
    } finally { lock.current = false; setBusy(false); }
  }

  return (
    <dialog ref={dialog} aria-labelledby="shortage-import-title" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} className="fixed inset-0 m-auto flex h-[min(760px,calc(100dvh-2rem))] w-[min(1100px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white p-0 text-slate-900 backdrop:bg-black/45">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4"><div className="min-w-0"><h2 id="shortage-import-title" className="text-lg font-semibold">Importar rupturas</h2><p className="break-words text-xs text-slate-500">{fileName || sector}</p></div><button type="button" className={button} disabled={busy} aria-label="Fechar importação" onClick={onClose}><X size={16} /></button></header>
      <fieldset disabled={busy} className="grid shrink-0 grid-cols-2 gap-2 border-b border-slate-200 p-3 sm:grid-cols-4">
        <label className="col-span-2 grid min-w-0 gap-1 text-xs font-semibold sm:col-span-1">Arquivo<input type="file" accept=".xlsx,.xls,.csv" onChange={event => void readFile(event)} className="w-full min-w-0 text-xs" /></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold">Fornecedor<input className={input} value={supplier} maxLength={200} onChange={event => setSupplier(event.target.value)} /></label>
        <label className="grid min-w-0 gap-1 text-xs font-semibold">Ocorrência (Fortaleza)<input type="datetime-local" className={input} value={occurred} onChange={event => setOccurred(event.target.value)} /></label>
        {sheet && <label className="grid min-w-0 gap-1 text-xs font-semibold">Coluna de resposta<select className={input} value={responseColumn} onChange={event => { setResponseColumn(Number(event.target.value)); setEdits({}); }}>{sheet.header.headers.map((header, index) => header && ![sheet.header.columns.ean, sheet.header.columns.quantity, sheet.header.columns.name, sheet.header.columns.code].includes(index) ? <option key={index} value={index}>{header}</option> : null)}</select></label>}
        {sheets.length > 1 && <label className="grid min-w-0 gap-1 text-xs font-semibold">Aba da planilha<select className={input} value={sheetIndex} onChange={event => { const index = Number(event.target.value); setSheetIndex(index); setResponseColumn(sheets[index].header.columns.response); setEdits({}); }}>{sheets.map((item, index) => <option key={index} value={index}>{item.name}</option>)}</select></label>}
      </fieldset>
      {analysis && <div role="tablist" aria-label="Prévia da importação" className="flex shrink-0 gap-1 border-b border-slate-200 p-2">{([['summary', 'Resumo'], ['preview', `Prévia (${rows.length})`], ['issues', `Pendências (${analysis.issues.length + rows.filter(row => row.uncertain).length})`]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} disabled={busy} onClick={() => setTab(id)} className={`rounded-md px-3 py-2 text-xs font-semibold ${tab === id ? 'bg-blue-600 text-white' : 'hover:bg-slate-50'}`}>{label}</button>)}</div>}
      <div className="min-h-0 flex-1 overflow-auto p-3" aria-busy={busy}>
        {!analysis ? <p className="p-5 text-sm text-slate-500">{busy ? 'Analisando planilha…' : 'Selecione a planilha de retorno do fornecedor.'}</p> : tab === 'summary' ? <div className="space-y-3 text-sm"><p>{analysis.read} linhas lidas · {rows.length} produtos para revisão · {analysis.priced} linhas com preço desconsideradas · {analysis.issues.length} linhas ignoradas</p><p>{included.length} produtos selecionados · {missing} unidades em ruptura</p><p className="text-slate-500">As lojas não são salvas. Linhas do mesmo EAN e tipo de resposta foram somadas. Respostas vazias, zero ou desconhecidas exigem revisão.</p></div> : tab === 'issues' ? <div className="space-y-2 text-sm">{!analysis.issues.length && !rows.some(row => row.uncertain) && <p>Sem pendências de leitura.</p>}{analysis.issues.map(issue => <p key={issue.row}>Linha {issue.row}: {issue.product || 'Sem produto'} — {issue.reason}</p>)}{rows.filter(row => row.uncertain).map(row => <p key={row.key}>Linhas {row.sourceRows.join(', ')}: {row.name} — {row.ean ? 'Resposta não reconhecida' : 'EAN ausente ou inválido'}. Revise na prévia antes de marcar.</p>)}</div> : <>
          <p className="mb-2 text-xs text-slate-500">{included.length} selecionados · {missing} un. em ruptura. Edite ou desmarque antes de confirmar.</p>
          <table className="w-full min-w-[800px] text-left text-sm"><thead><tr>{['Usar', 'EAN', 'Produto', 'Pedida', 'Confirmada', 'Motivo', 'Ruptura'].map(label => <th key={label} className="px-2 py-2 text-xs">{label}</th>)}</tr></thead><tbody>{rows.map(row => {
            const quantity = shortageQuantities(row.requested, row.confirmed);
            return <tr key={row.key} className="border-b border-slate-100"><td className="px-2"><input type="checkbox" aria-label={`Usar ${row.name}`} checked={row.included} disabled={busy} onChange={event => edit(row.key, { included: event.target.checked })} /></td>{(['ean', 'name', 'requested', 'confirmed', 'reason'] as const).map((field, index) => <td key={field} className={`p-1 ${field === 'name' ? 'min-w-48' : field === 'ean' ? 'w-40' : field === 'reason' ? 'w-36' : 'w-24'}`}>{field === 'reason' && <span className="sr-only">Motivo</span>}<input aria-label={`${['EAN', 'Produto', 'Pedida', 'Confirmada', 'Motivo'][index]} ${row.key}`} className={input} type={field === 'requested' || field === 'confirmed' ? 'number' : 'text'} min={0} step={1} maxLength={field === 'name' ? 300 : field === 'reason' ? 500 : 32} disabled={busy} value={row[field]} onChange={event => edit(row.key, { [field]: event.target.value })} />{field === 'confirmed' && <span className="sr-only">{quantity?.missing ?? 'Inválido'}</span>}</td>)}<td className="px-2 text-red-700">{quantity?.missing ?? 'Inválido'}</td></tr>;
          })}</tbody></table>
          {!rows.length && <p className="p-4 text-sm text-slate-500">Nenhuma ruptura identificada nesta coluna.</p>}
        </>}
      </div>
      <footer className="shrink-0 border-t border-slate-200 p-3">{error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}<div className="flex flex-wrap justify-end gap-2"><button type="button" className={button} disabled={busy} onClick={onClose}>Cancelar</button><button type="button" disabled={busy || !included.length || invalid || !supplier.trim()} onClick={() => void confirm()} className="inline-flex min-h-9 items-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-semibold text-white disabled:opacity-50"><Upload size={16} />{busy ? 'Processando…' : `Confirmar importação (${included.length})`}</button></div></footer>
    </dialog>
  );
}
