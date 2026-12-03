'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupplierShortageImport = SupplierShortageImport;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const supabase_1 = require("@/lib/supabase");
const supplier_shortage_import_1 = require("@/lib/supplier-shortage-import");
const supplier_shortages_1 = require("@/lib/supplier-shortages");
const input = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-slate-50 px-2 text-sm';
const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-50';
async function digest(value) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', value))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function SupplierShortageImport({ sector, onClose, onSaved }) {
    const dialog = (0, react_1.useRef)(null);
    const lock = (0, react_1.useRef)(false);
    const [busy, setBusy] = (0, react_1.useState)(false);
    const [error, setError] = (0, react_1.useState)('');
    const [fileName, setFileName] = (0, react_1.useState)('');
    const [fileHash, setFileHash] = (0, react_1.useState)('');
    const [sheets, setSheets] = (0, react_1.useState)([]);
    const [sheetIndex, setSheetIndex] = (0, react_1.useState)(0);
    const [responseColumn, setResponseColumn] = (0, react_1.useState)(-1);
    const [supplier, setSupplier] = (0, react_1.useState)('');
    const [occurred, setOccurred] = (0, react_1.useState)(supplier_shortages_1.shortageLocalTime);
    const [tab, setTab] = (0, react_1.useState)('preview');
    const [edits, setEdits] = (0, react_1.useState)({});
    const sheet = sheets[sheetIndex];
    const analysis = (0, react_1.useMemo)(() => sheet ? (0, supplier_shortage_import_1.analyzeShortageImport)(sheet.data, sheet.header.headerRow, { ...sheet.header.columns, response: responseColumn }) : null, [sheet, responseColumn]);
    const rows = (0, react_1.useMemo)(() => analysis?.rows.map(row => ({ ...row, ...edits[row.key] })) ?? [], [analysis, edits]);
    const included = rows.filter(row => row.included);
    const invalid = included.some(row => !row.name.trim() || row.name.length > 300 || row.code.length > 64 || !/^\d{8,14}$/.test(row.ean) || !(0, supplier_shortages_1.shortageQuantities)(row.requested, row.confirmed));
    const missing = included.reduce((sum, row) => sum + ((0, supplier_shortages_1.shortageQuantities)(row.requested, row.confirmed)?.missing ?? 0), 0);
    (0, react_1.useEffect)(() => { dialog.current?.showModal(); }, []);
    function edit(key, patch) {
        setEdits(previous => ({ ...previous, [key]: { ...previous[key], ...patch } }));
    }
    async function readFile(event) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        setSheets([]);
        setEdits({});
        try {
            if (file.size > 10 * 1024 * 1024)
                throw new Error('Use um arquivo com até 10 MB.');
            const bytes = await file.arrayBuffer();
            const XLSX = await Promise.resolve().then(() => require('xlsx'));
            const book = XLSX.read(bytes, { type: 'array', sheetRows: 10002 });
            const options = [];
            for (const name of book.SheetNames) {
                const ws = book.Sheets[name];
                if (XLSX.utils.decode_range(ws['!fullref'] || ws['!ref'] || 'A1').e.r > 10000)
                    throw new Error('Importe no máximo 10.000 linhas por arquivo.');
                const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                const header = (0, supplier_shortage_import_1.detectShortageColumns)(data);
                if (header)
                    options.push({ name, data, header });
            }
            if (!options.length)
                throw new Error('Não encontrei colunas de produto e quantidade. Use Embalagem/Produto, Qtd. e Cód. de Barras/EAN.');
            setFileName(file.name);
            setFileHash(await digest(bytes));
            setSheets(options);
            setSheetIndex(0);
            const response = options[0].header.columns.response;
            setResponseColumn(response);
            setSupplier(options[0].header.headers[response] || '');
            setTab('preview');
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Não foi possível ler a planilha.');
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    async function confirm() {
        if (lock.current || !sheet)
            return;
        const timestamp = (0, supplier_shortages_1.shortageDateTime)(occurred);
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
            const { error: importError } = await supabase_1.supabase.from('supplier_shortages').insert(payload);
            if (importError) {
                if (importError.code === '23505')
                    throw new Error('Este arquivo já foi registrado para o mesmo fornecedor e dia. Confira o histórico antes de importar novamente.');
                throw new Error('Não foi possível confirmar a importação. A prévia foi mantida; confira a conexão e tente novamente.');
            }
            onSaved();
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar a importação.');
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    return ((0, jsx_runtime_1.jsxs)("dialog", { ref: dialog, "aria-labelledby": "shortage-import-title", onCancel: event => { event.preventDefault(); if (!busy)
            onClose(); }, className: "fixed inset-0 m-auto flex h-[min(760px,calc(100dvh-2rem))] w-[min(1100px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white p-0 text-slate-900 backdrop:bg-black/45", children: [(0, jsx_runtime_1.jsxs)("header", { className: "flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4", children: [(0, jsx_runtime_1.jsxs)("div", { className: "min-w-0", children: [(0, jsx_runtime_1.jsx)("h2", { id: "shortage-import-title", className: "text-lg font-semibold", children: "Importar rupturas" }), (0, jsx_runtime_1.jsx)("p", { className: "break-words text-xs text-slate-500", children: fileName || sector })] }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: button, disabled: busy, "aria-label": "Fechar importa\u00E7\u00E3o", onClick: onClose, children: (0, jsx_runtime_1.jsx)(lucide_react_1.X, { size: 16 }) })] }), (0, jsx_runtime_1.jsxs)("fieldset", { disabled: busy, className: "grid shrink-0 grid-cols-2 gap-2 border-b border-slate-200 p-3 sm:grid-cols-4", children: [(0, jsx_runtime_1.jsxs)("label", { className: "col-span-2 grid min-w-0 gap-1 text-xs font-semibold sm:col-span-1", children: ["Arquivo", (0, jsx_runtime_1.jsx)("input", { type: "file", accept: ".xlsx,.xls,.csv", onChange: event => void readFile(event), className: "w-full min-w-0 text-xs" })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Fornecedor", (0, jsx_runtime_1.jsx)("input", { className: input, value: supplier, maxLength: 200, onChange: event => setSupplier(event.target.value) })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Ocorr\u00EAncia (Fortaleza)", (0, jsx_runtime_1.jsx)("input", { type: "datetime-local", className: input, value: occurred, onChange: event => setOccurred(event.target.value) })] }), sheet && (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Coluna de resposta", (0, jsx_runtime_1.jsx)("select", { className: input, value: responseColumn, onChange: event => { setResponseColumn(Number(event.target.value)); setEdits({}); }, children: sheet.header.headers.map((header, index) => header && ![sheet.header.columns.ean, sheet.header.columns.quantity, sheet.header.columns.name, sheet.header.columns.code].includes(index) ? (0, jsx_runtime_1.jsx)("option", { value: index, children: header }, index) : null) })] }), sheets.length > 1 && (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Aba da planilha", (0, jsx_runtime_1.jsx)("select", { className: input, value: sheetIndex, onChange: event => { const index = Number(event.target.value); setSheetIndex(index); setResponseColumn(sheets[index].header.columns.response); setEdits({}); }, children: sheets.map((item, index) => (0, jsx_runtime_1.jsx)("option", { value: index, children: item.name }, index)) })] })] }), analysis && (0, jsx_runtime_1.jsx)("div", { role: "tablist", "aria-label": "Pr\u00E9via da importa\u00E7\u00E3o", className: "flex shrink-0 gap-1 border-b border-slate-200 p-2", children: [['summary', 'Resumo'], ['preview', `Prévia (${rows.length})`], ['issues', `Pendências (${analysis.issues.length + rows.filter(row => row.uncertain).length})`]].map(([id, label]) => (0, jsx_runtime_1.jsx)("button", { type: "button", role: "tab", "aria-selected": tab === id, disabled: busy, onClick: () => setTab(id), className: `rounded-md px-3 py-2 text-xs font-semibold ${tab === id ? 'bg-blue-600 text-white' : 'hover:bg-slate-50'}`, children: label }, id)) }), (0, jsx_runtime_1.jsx)("div", { className: "min-h-0 flex-1 overflow-auto p-3", "aria-busy": busy, children: !analysis ? (0, jsx_runtime_1.jsx)("p", { className: "p-5 text-sm text-slate-500", children: busy ? 'Analisando planilha…' : 'Selecione a planilha de retorno do fornecedor.' }) : tab === 'summary' ? (0, jsx_runtime_1.jsxs)("div", { className: "space-y-3 text-sm", children: [(0, jsx_runtime_1.jsxs)("p", { children: [analysis.read, " linhas lidas \u00B7 ", rows.length, " produtos para revis\u00E3o \u00B7 ", analysis.priced, " linhas com pre\u00E7o desconsideradas \u00B7 ", analysis.issues.length, " linhas ignoradas"] }), (0, jsx_runtime_1.jsxs)("p", { children: [included.length, " produtos selecionados \u00B7 ", missing, " unidades em ruptura"] }), (0, jsx_runtime_1.jsx)("p", { className: "text-slate-500", children: "As lojas n\u00E3o s\u00E3o salvas. Linhas do mesmo EAN e tipo de resposta foram somadas. Respostas vazias, zero ou desconhecidas exigem revis\u00E3o." })] }) : tab === 'issues' ? (0, jsx_runtime_1.jsxs)("div", { className: "space-y-2 text-sm", children: [!analysis.issues.length && !rows.some(row => row.uncertain) && (0, jsx_runtime_1.jsx)("p", { children: "Sem pend\u00EAncias de leitura." }), analysis.issues.map(issue => (0, jsx_runtime_1.jsxs)("p", { children: ["Linha ", issue.row, ": ", issue.product || 'Sem produto', " \u2014 ", issue.reason] }, issue.row)), rows.filter(row => row.uncertain).map(row => (0, jsx_runtime_1.jsxs)("p", { children: ["Linhas ", row.sourceRows.join(', '), ": ", row.name, " \u2014 ", row.ean ? 'Resposta não reconhecida' : 'EAN ausente ou inválido', ". Revise na pr\u00E9via antes de marcar."] }, row.key))] }) : (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("p", { className: "mb-2 text-xs text-slate-500", children: [included.length, " selecionados \u00B7 ", missing, " un. em ruptura. Edite ou desmarque antes de confirmar."] }), (0, jsx_runtime_1.jsxs)("table", { className: "w-full min-w-[800px] text-left text-sm", children: [(0, jsx_runtime_1.jsx)("thead", { children: (0, jsx_runtime_1.jsx)("tr", { children: ['Usar', 'EAN', 'Produto', 'Pedida', 'Confirmada', 'Motivo', 'Ruptura'].map(label => (0, jsx_runtime_1.jsx)("th", { className: "px-2 py-2 text-xs", children: label }, label)) }) }), (0, jsx_runtime_1.jsx)("tbody", { children: rows.map(row => {
                                        const quantity = (0, supplier_shortages_1.shortageQuantities)(row.requested, row.confirmed);
                                        return (0, jsx_runtime_1.jsxs)("tr", { className: "border-b border-slate-100", children: [(0, jsx_runtime_1.jsx)("td", { className: "px-2", children: (0, jsx_runtime_1.jsx)("input", { type: "checkbox", "aria-label": `Usar ${row.name}`, checked: row.included, disabled: busy, onChange: event => edit(row.key, { included: event.target.checked }) }) }), ['ean', 'name', 'requested', 'confirmed', 'reason'].map((field, index) => (0, jsx_runtime_1.jsxs)("td", { className: `p-1 ${field === 'name' ? 'min-w-48' : field === 'ean' ? 'w-40' : field === 'reason' ? 'w-36' : 'w-24'}`, children: [field === 'reason' && (0, jsx_runtime_1.jsx)("span", { className: "sr-only", children: "Motivo" }), (0, jsx_runtime_1.jsx)("input", { "aria-label": `${['EAN', 'Produto', 'Pedida', 'Confirmada', 'Motivo'][index]} ${row.key}`, className: input, type: field === 'requested' || field === 'confirmed' ? 'number' : 'text', min: 0, step: 1, maxLength: field === 'name' ? 300 : field === 'reason' ? 500 : 32, disabled: busy, value: row[field], onChange: event => edit(row.key, { [field]: event.target.value }) }), field === 'confirmed' && (0, jsx_runtime_1.jsx)("span", { className: "sr-only", children: quantity?.missing ?? 'Inválido' })] }, field)), (0, jsx_runtime_1.jsx)("td", { className: "px-2 text-red-700", children: quantity?.missing ?? 'Inválido' })] }, row.key);
                                    }) })] }), !rows.length && (0, jsx_runtime_1.jsx)("p", { className: "p-4 text-sm text-slate-500", children: "Nenhuma ruptura identificada nesta coluna." })] }) }), (0, jsx_runtime_1.jsxs)("footer", { className: "shrink-0 border-t border-slate-200 p-3", children: [error && (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "mb-2 text-sm text-red-700", children: error }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap justify-end gap-2", children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: button, disabled: busy, onClick: onClose, children: "Cancelar" }), (0, jsx_runtime_1.jsxs)("button", { type: "button", disabled: busy || !included.length || invalid || !supplier.trim(), onClick: () => void confirm(), className: "inline-flex min-h-9 items-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-semibold text-white disabled:opacity-50", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Upload, { size: 16 }), busy ? 'Processando…' : `Confirmar importação (${included.length})`] })] })] })] }));
}
