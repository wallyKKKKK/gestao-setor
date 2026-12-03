'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupplierShortageHistory = SupplierShortageHistory;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const supplier_shortage_import_1 = require("./supplier-shortage-import");
const supabase_1 = require("@/lib/supabase");
const supplier_shortages_1 = require("@/lib/supplier-shortages");
const columns = 'id,occurred_at,created_at,sector,created_by_name,product_name,product_code,product_ean,supplier,requested,confirmed,missing,reason,order_reference';
const pageSize = 50;
const inputClass = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50';
const primaryClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-semibold text-white disabled:opacity-50';
function initialFilters() {
    const today = (0, supplier_shortages_1.shortageLocalTime)().slice(0, 10);
    return { start: today, end: today, product: '', supplier: '', sector: '' };
}
function historyQuery(filters, count = false) {
    const range = (0, supplier_shortages_1.shortageDateRange)(filters.start, filters.end);
    if (!range)
        throw new Error('Período inválido.');
    let query = supabase_1.supabase.from('supplier_shortages').select(columns, count ? { count: 'exact' } : {});
    if (range.from)
        query = query.gte('occurred_at', range.from);
    if (range.until)
        query = query.lt('occurred_at', range.until);
    const product = (0, supplier_shortages_1.shortageSearchPattern)(filters.product);
    const supplier = (0, supplier_shortages_1.shortageSearchPattern)(filters.supplier);
    if (product)
        query = query.ilike('product_search', product);
    if (supplier)
        query = query.ilike('supplier', supplier);
    if (filters.sector)
        query = query.eq('sector', filters.sector);
    return query.order('occurred_at', { ascending: false }).order('id', { ascending: false });
}
function SupplierShortageHistory({ sector, canSeeAll, sectors }) {
    const [draft, setDraft] = (0, react_1.useState)(initialFilters);
    const [filters, setFilters] = (0, react_1.useState)(initialFilters);
    const [page, setPage] = (0, react_1.useState)(0);
    const [revision, reload] = (0, react_1.useState)(0);
    const [rows, setRows] = (0, react_1.useState)([]);
    const [total, setTotal] = (0, react_1.useState)(0);
    const [loading, setLoading] = (0, react_1.useState)(true);
    const [exporting, setExporting] = (0, react_1.useState)(false);
    const [error, setError] = (0, react_1.useState)('');
    const [filterError, setFilterError] = (0, react_1.useState)('');
    const [adding, setAdding] = (0, react_1.useState)(false);
    const [importing, setImporting] = (0, react_1.useState)(false);
    const [notice, setNotice] = (0, react_1.useState)('');
    (0, react_1.useEffect)(() => {
        const refresh = () => reload(value => value + 1);
        window.addEventListener('wally:app-refresh', refresh);
        return () => window.removeEventListener('wally:app-refresh', refresh);
    }, []);
    (0, react_1.useEffect)(() => {
        const controller = new AbortController();
        async function load() {
            setLoading(true);
            setError('');
            try {
                const result = await historyQuery(filters, true).range(page * pageSize, (page + 1) * pageSize - 1).abortSignal(controller.signal);
                if (controller.signal.aborted)
                    return;
                if (result.error)
                    throw result.error;
                setRows(result.data);
                setTotal(result.count ?? 0);
            }
            catch {
                if (!controller.signal.aborted) {
                    setRows([]);
                    setTotal(0);
                    setError('Não foi possível carregar o histórico de rupturas.');
                }
            }
            finally {
                if (!controller.signal.aborted)
                    setLoading(false);
            }
        }
        void load();
        return () => controller.abort();
    }, [filters, page, revision]);
    function applyFilters(event) {
        event.preventDefault();
        if (!(0, supplier_shortages_1.shortageDateRange)(draft.start, draft.end)) {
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
            const records = [];
            const batch = 500;
            for (let offset = 0;; offset += batch) {
                const { data, error: exportError } = await historyQuery(filters).lte('created_at', snapshot).range(offset, offset + batch - 1);
                if (exportError)
                    throw exportError;
                records.push(...data);
                if (data.length < batch)
                    break;
            }
            if (!records.length) {
                setNotice('Não há registros no filtro selecionado.');
                return;
            }
            const XLSX = await Promise.resolve().then(() => require('xlsx-js-style'));
            const workbook = XLSX.utils.book_new();
            const worksheet = XLSX.utils.json_to_sheet(records.map(row => ({
                Ocorrência: (0, supplier_shortages_1.formatShortageTime)(row.occurred_at), Produto: row.product_name, Código: row.product_code, EAN: row.product_ean,
                Fornecedor: row.supplier, Pedido: row.requested, Confirmado: row.confirmed, Ruptura: row.missing,
                Setor: row.sector, 'Lançado por': row.created_by_name, 'Lançado em': (0, supplier_shortages_1.formatShortageTime)(row.created_at),
                Referência: row.order_reference, Motivo: row.reason,
            })));
            worksheet['!autofilter'] = { ref: worksheet['!ref'] };
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Rupturas');
            XLSX.writeFile(workbook, `historico-rupturas-${(0, supplier_shortages_1.shortageLocalTime)().slice(0, 10)}.xlsx`);
        }
        catch {
            setError('Não foi possível exportar o histórico.');
        }
        finally {
            setExporting(false);
        }
    }
    return ((0, jsx_runtime_1.jsxs)("main", { className: "mx-auto flex w-full max-w-[1440px] flex-col gap-4 p-4 text-slate-900 sm:p-6", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h1", { className: "text-xl font-semibold", children: "Hist\u00F3rico de rupturas" }), (0, jsx_runtime_1.jsx)("p", { className: "mt-1 text-sm text-slate-500", children: canSeeAll ? 'Todos os setores' : sector })] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap gap-2", children: [(0, jsx_runtime_1.jsxs)("button", { type: "button", className: buttonClass, onClick: () => { setImporting(true); setNotice(''); }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Upload, { size: 16 }), " Importar planilha"] }), (0, jsx_runtime_1.jsxs)("button", { type: "button", className: buttonClass, disabled: !total || loading || exporting, onClick: () => void exportHistory(), children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Download, { size: 16 }), " ", exporting ? 'Exportando…' : 'Exportar Excel'] }), (0, jsx_runtime_1.jsxs)("button", { type: "button", className: primaryClass, onClick: () => { setAdding(true); setNotice(''); }, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Plus, { size: 17 }), " Nova ruptura"] })] })] }), (0, jsx_runtime_1.jsxs)("form", { onSubmit: applyFilters, className: "flex flex-wrap items-end gap-2 border-y border-slate-200 py-3", children: [[['start', 'Data inicial', 'date'], ['end', 'Data final', 'date'], ['supplier', 'Fornecedor', 'search'], ['product', 'Produto, código ou EAN', 'search']].map(([key, label, type]) => ((0, jsx_runtime_1.jsxs)("label", { className: `grid min-w-0 gap-1 text-xs font-semibold ${type === 'date' ? 'w-36 max-w-full' : 'min-w-[9rem] flex-1'}`, children: [label, (0, jsx_runtime_1.jsx)("input", { type: type, className: inputClass, value: draft[key], maxLength: 120, onChange: event => setDraft(previous => ({ ...previous, [key]: event.target.value })) })] }, key))), canSeeAll && (0, jsx_runtime_1.jsxs)("div", { className: "grid w-40 max-w-full gap-1 text-xs font-semibold", children: [(0, jsx_runtime_1.jsx)("label", { htmlFor: "shortage-sector-filter", children: "Setor" }), (0, jsx_runtime_1.jsxs)("select", { id: "shortage-sector-filter", className: inputClass, value: draft.sector, onChange: event => setDraft(previous => ({ ...previous, sector: event.target.value })), children: [(0, jsx_runtime_1.jsx)("option", { value: "", children: "Todos" }), sectors.map(value => (0, jsx_runtime_1.jsx)("option", { children: value }, value))] })] }), (0, jsx_runtime_1.jsxs)("button", { className: buttonClass, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Search, { size: 15 }), " Filtrar"] })] }), (filterError || error) && (0, jsx_runtime_1.jsxs)("div", { role: "alert", className: "flex flex-wrap items-center gap-2 text-sm text-red-700", children: [filterError || error, error && (0, jsx_runtime_1.jsx)("button", { type: "button", onClick: () => reload(value => value + 1), className: buttonClass, children: "Tentar novamente" })] }), notice && (0, jsx_runtime_1.jsx)("p", { role: "status", className: "text-sm text-emerald-700", children: notice }), (0, jsx_runtime_1.jsx)("div", { className: "overflow-x-auto rounded-lg border border-slate-200 bg-white", "aria-busy": loading, children: (0, jsx_runtime_1.jsxs)("table", { className: "w-full min-w-[860px] text-left text-sm", children: [(0, jsx_runtime_1.jsx)("thead", { children: (0, jsx_runtime_1.jsx)("tr", { children: ['Ocorrência', 'Produto', 'Fornecedor', 'Pedido', 'Confirmado', 'Ruptura', 'Lançado por', 'Setor', 'Motivo / referência'].map(label => (0, jsx_runtime_1.jsx)("th", { scope: "col", className: "whitespace-nowrap px-3 py-2 text-xs font-semibold", children: label }, label)) }) }), (0, jsx_runtime_1.jsx)("tbody", { children: loading || !rows.length ? (0, jsx_runtime_1.jsx)("tr", { children: (0, jsx_runtime_1.jsx)("td", { colSpan: 9, className: "px-3 py-8 text-slate-500", children: (0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.PackageX, { size: 17 }), " ", loading ? 'Carregando histórico…' : error ? 'Histórico indisponível' : 'Nenhuma ruptura no período filtrado'] }) }) }) : rows.map(row => ((0, jsx_runtime_1.jsxs)("tr", { className: "border-b border-slate-100 last:border-0", children: [(0, jsx_runtime_1.jsx)("td", { className: "whitespace-nowrap px-3 py-2", children: (0, supplier_shortages_1.formatShortageTime)(row.occurred_at) }), (0, jsx_runtime_1.jsxs)("td", { className: "min-w-48 px-3 py-2", children: [(0, jsx_runtime_1.jsx)("span", { className: "font-semibold", children: row.product_name }), (0, jsx_runtime_1.jsx)("span", { className: "block text-xs text-slate-500", children: [row.product_code, row.product_ean].filter(Boolean).join(' · ') })] }), (0, jsx_runtime_1.jsx)("td", { className: "px-3 py-2", children: row.supplier }), (0, jsx_runtime_1.jsx)("td", { className: "px-3 py-2 tabular-nums", children: row.requested }), (0, jsx_runtime_1.jsx)("td", { className: "px-3 py-2 tabular-nums", children: row.confirmed }), (0, jsx_runtime_1.jsx)("td", { className: "px-3 py-2 font-semibold tabular-nums text-red-700", children: row.missing }), (0, jsx_runtime_1.jsxs)("td", { className: "min-w-36 px-3 py-2", children: [row.created_by_name, (0, jsx_runtime_1.jsx)("span", { className: "block text-xs text-slate-500", children: (0, supplier_shortages_1.formatShortageTime)(row.created_at) })] }), (0, jsx_runtime_1.jsx)("td", { className: "px-3 py-2", children: row.sector }), (0, jsx_runtime_1.jsx)("td", { className: "min-w-32 break-words px-3 py-2", children: [row.reason, row.order_reference].filter(Boolean).join(' · ') || '—' })] }, row.id))) })] }) }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500", children: [(0, jsx_runtime_1.jsxs)("span", { children: [total, " ", total === 1 ? 'registro' : 'registros'] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: buttonClass, disabled: loading || page === 0, onClick: () => setPage(page - 1), children: "Anterior" }), (0, jsx_runtime_1.jsxs)("span", { children: [page + 1, " / ", Math.max(1, Math.ceil(total / pageSize))] }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: buttonClass, disabled: loading || (page + 1) * pageSize >= total, onClick: () => setPage(page + 1), children: "Pr\u00F3xima" })] })] }), importing && (0, jsx_runtime_1.jsx)(supplier_shortage_import_1.SupplierShortageImport, { sector: sector, onClose: () => setImporting(false), onSaved: () => {
                    setImporting(false);
                    setNotice('Importação registrada. A lista mantém os filtros selecionados.');
                    setPage(0);
                    reload(value => value + 1);
                } }), adding && (0, jsx_runtime_1.jsx)(ShortageForm, { sector: sector, onClose: () => setAdding(false), onSaved: () => {
                    setAdding(false);
                    setNotice('Ruptura registrada. A lista mantém os filtros selecionados.');
                    setPage(0);
                    reload(value => value + 1);
                } })] }));
}
function ShortageForm({ sector, onClose, onSaved }) {
    const dialog = (0, react_1.useRef)(null);
    const saving = (0, react_1.useRef)(false);
    const [busy, setBusy] = (0, react_1.useState)(false);
    const [error, setError] = (0, react_1.useState)('');
    const [name, setName] = (0, react_1.useState)('');
    const [matches, setMatches] = (0, react_1.useState)([]);
    const [selected, setSelected] = (0, react_1.useState)(null);
    const [requested, setRequested] = (0, react_1.useState)('');
    const [confirmed, setConfirmed] = (0, react_1.useState)('0');
    const [occurred, setOccurred] = (0, react_1.useState)(supplier_shortages_1.shortageLocalTime);
    const quantities = (0, supplier_shortages_1.shortageQuantities)(requested, confirmed);
    (0, react_1.useEffect)(() => { dialog.current?.showModal(); }, []);
    (0, react_1.useEffect)(() => {
        if (selected || name.trim().length < 2)
            return;
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            const pattern = (0, supplier_shortages_1.shortageSearchPattern)(name.normalize('NFD').replace(/\p{Diacritic}/gu, ''));
            if (!pattern)
                return;
            const { data } = await supabase_1.supabase.from('reallocation_products').select('id,description,erp_code,ean').ilike('search_text', pattern).limit(8).abortSignal(controller.signal);
            if (!controller.signal.aborted)
                setMatches(data || []);
        }, 250);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [name, selected]);
    async function submit(event) {
        event.preventDefault();
        if (saving.current)
            return;
        const data = new FormData(event.currentTarget);
        const field = (key) => String(data.get(key) || '').trim();
        const timestamp = (0, supplier_shortages_1.shortageDateTime)(occurred);
        if (!name.trim() || !field('supplier') || !timestamp || !quantities) {
            setError('Preencha produto, fornecedor e data. A quantidade confirmada deve ser menor que a pedida.');
            return;
        }
        saving.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await supabase_1.supabase.from('supplier_shortages').insert({
                product_id: selected?.id ?? null, product_name: name.trim(), product_code: field('code'), product_ean: field('ean'),
                supplier: field('supplier'), occurred_at: timestamp, requested: quantities.requested, confirmed: quantities.confirmed,
                order_reference: field('reference'), reason: field('reason'),
            });
            if (result.error)
                throw result.error;
            onSaved();
        }
        catch {
            setError('Não foi possível registrar a ruptura. Os dados digitados foram mantidos.');
        }
        finally {
            saving.current = false;
            setBusy(false);
        }
    }
    return ((0, jsx_runtime_1.jsxs)("dialog", { ref: dialog, "aria-labelledby": "shortage-form-title", onCancel: event => { event.preventDefault(); if (!busy)
            onClose(); }, className: "fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(620px,calc(100%-2rem))] overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 text-slate-900 backdrop:bg-black/45 sm:p-5", children: [(0, jsx_runtime_1.jsxs)("div", { className: "mb-4 flex items-start justify-between gap-2", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h2", { id: "shortage-form-title", className: "text-lg font-semibold", children: "Nova ruptura" }), (0, jsx_runtime_1.jsxs)("p", { className: "text-xs text-slate-500", children: ["Setor: ", sector] })] }), (0, jsx_runtime_1.jsx)("button", { type: "button", title: "Fechar", "aria-label": "Fechar", className: buttonClass, disabled: busy, onClick: onClose, children: (0, jsx_runtime_1.jsx)(lucide_react_1.X, { size: 16 }) })] }), (0, jsx_runtime_1.jsxs)("form", { onSubmit: submit, className: "flex flex-col gap-3", children: [(0, jsx_runtime_1.jsxs)("fieldset", { disabled: busy, className: "grid min-w-0 grid-cols-2 gap-3", children: [(0, jsx_runtime_1.jsxs)("label", { className: "col-span-2 grid gap-1 text-xs font-semibold", children: ["Produto", (0, jsx_runtime_1.jsx)("input", { className: inputClass, placeholder: "Nome, c\u00F3digo ou EAN", maxLength: 300, required: true, value: name, onChange: event => { setName(event.target.value); setSelected(null); setMatches([]); } })] }), !selected && matches.length > 0 && (0, jsx_runtime_1.jsx)("ul", { "aria-label": "Produtos encontrados", className: "col-span-2 max-h-36 overflow-y-auto rounded-md border border-slate-200", children: matches.map(product => (0, jsx_runtime_1.jsx)("li", { children: (0, jsx_runtime_1.jsxs)("button", { type: "button", className: "w-full px-3 py-1.5 text-left text-sm hover:bg-slate-50", onClick: () => { setSelected(product); setName(product.description); setMatches([]); }, children: [product.description, (0, jsx_runtime_1.jsxs)("span", { className: "ml-2 text-xs text-slate-500", children: [product.erp_code, " \u00B7 ", product.ean] })] }) }, product.id)) }), [['code', 'Código ERP', 64, selected?.erp_code], ['ean', 'EAN', 32, selected?.ean]].map(([key, label, max, value]) => (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: [label, (0, jsx_runtime_1.jsx)("input", { name: key, className: inputClass, maxLength: max, defaultValue: value, readOnly: Boolean(selected) })] }, `${key}:${selected?.id ?? 'manual'}`)), (0, jsx_runtime_1.jsxs)("label", { className: "col-span-2 grid gap-1 text-xs font-semibold sm:col-span-1", children: ["Fornecedor", (0, jsx_runtime_1.jsx)("input", { name: "supplier", className: inputClass, maxLength: 200, required: true })] }), (0, jsx_runtime_1.jsxs)("label", { className: "col-span-2 grid gap-1 text-xs font-semibold sm:col-span-1", children: ["Ocorr\u00EAncia (Fortaleza)", (0, jsx_runtime_1.jsx)("input", { type: "datetime-local", className: inputClass, value: occurred, onChange: event => setOccurred(event.target.value), required: true })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Qtd. pedida", (0, jsx_runtime_1.jsx)("input", { type: "number", min: 1, max: 2147483647, step: 1, className: inputClass, value: requested, onChange: event => setRequested(event.target.value), required: true })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Qtd. confirmada", (0, jsx_runtime_1.jsx)("input", { type: "number", min: 0, max: 2147483647, step: 1, className: inputClass, value: confirmed, onChange: event => setConfirmed(event.target.value), required: true })] }), (0, jsx_runtime_1.jsxs)("output", { className: "col-span-2 text-sm font-semibold text-red-700", children: ["Em ruptura: ", quantities ? `${quantities.missing} un.` : '—'] }), (0, jsx_runtime_1.jsxs)("label", { className: "col-span-2 grid gap-1 text-xs font-semibold", children: ["Refer\u00EAncia do pedido (opcional)", (0, jsx_runtime_1.jsx)("input", { name: "reference", className: inputClass, maxLength: 100 })] }), (0, jsx_runtime_1.jsxs)("label", { className: "col-span-2 grid gap-1 text-xs font-semibold", children: ["Motivo (opcional)", (0, jsx_runtime_1.jsx)("textarea", { name: "reason", className: `${inputClass} h-auto py-2`, rows: 2, maxLength: 500 })] })] }), error && (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "text-sm text-red-700", children: error }), (0, jsx_runtime_1.jsxs)("div", { className: "flex justify-end gap-2", children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: buttonClass, onClick: onClose, disabled: busy, children: "Cancelar" }), (0, jsx_runtime_1.jsx)("button", { className: primaryClass, disabled: busy, children: busy ? 'Registrando…' : 'Registrar ruptura' })] })] })] }));
}
