'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PurchaseCostUpdater = PurchaseCostUpdater;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const purchase_cost_fill_1 = require("@/lib/purchase-cost-fill");
const purchase_cost_workbook_1 = require("@/lib/purchase-cost-workbook");
const RULES_KEY = 'purchase-cost-blocked-suppliers:v1';
const fieldClass = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-50';
const labels = { ready: 'Pronto', missing: 'Não encontrado', blocked: 'Fornecedor bloqueado', conflict: 'Custos conflitantes', invalid: 'Histórico inválido', protected: 'Célula protegida' };
const money = (value) => typeof value === 'number' ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 6 }) : String(value ?? '—');
const dateLabel = (value) => value ? value.split('-').reverse().join('/') : '—';
function PurchaseCostUpdater() {
    const [order, setOrder] = (0, react_1.useState)(null);
    const [costs, setCosts] = (0, react_1.useState)(null);
    const [orderSheet, setOrderSheet] = (0, react_1.useState)(0);
    const [costSheet, setCostSheet] = (0, react_1.useState)(0);
    const [productColumn, setProductColumn] = (0, react_1.useState)(0);
    const [targetColumn, setTargetColumn] = (0, react_1.useState)(-1);
    const [headerRow, setHeaderRow] = (0, react_1.useState)(0);
    const [blocked, setBlocked] = (0, react_1.useState)(purchase_cost_fill_1.DEFAULT_BLOCKED_COST_SUPPLIERS);
    const [ruleDraft, setRuleDraft] = (0, react_1.useState)(purchase_cost_fill_1.DEFAULT_BLOCKED_COST_SUPPLIERS.join('\n'));
    const [busy, setBusy] = (0, react_1.useState)(false);
    const [error, setError] = (0, react_1.useState)('');
    const [notice, setNotice] = (0, react_1.useState)('');
    const [filter, setFilter] = (0, react_1.useState)('all');
    const [search, setSearch] = (0, react_1.useState)('');
    const [page, setPage] = (0, react_1.useState)(0);
    (0, react_1.useEffect)(() => {
        try {
            const stored = JSON.parse(localStorage.getItem(RULES_KEY) ?? 'null');
            if (Array.isArray(stored) && stored.length <= 100 && stored.every(value => typeof value === 'string' && value.length <= 250)) {
                queueMicrotask(() => { setBlocked(stored); setRuleDraft(stored.join('\n')); });
            }
        }
        catch { /* A damaged browser preference must not prevent importing files. */ }
    }, []);
    const sheet = order?.sheets[orderSheet];
    const historySheet = costs?.sheets[costSheet];
    const costHeader = (0, react_1.useMemo)(() => historySheet ? (0, purchase_cost_fill_1.findCostHeader)(historySheet.rows) : null, [historySheet]);
    const records = (0, react_1.useMemo)(() => historySheet && costHeader ? (0, purchase_cost_fill_1.readCostRecords)(historySheet.rows, costHeader, costs?.date1904) : [], [historySheet, costHeader, costs?.date1904]);
    const items = (0, react_1.useMemo)(() => order && sheet && targetColumn >= 0 && targetColumn !== productColumn ? (0, purchase_cost_workbook_1.orderCostItems)(order, sheet, productColumn, targetColumn, headerRow) : [], [order, sheet, productColumn, targetColumn, headerRow]);
    const analysis = (0, react_1.useMemo)(() => (0, purchase_cost_fill_1.compareOrderCosts)(items, records, blocked), [items, records, blocked]);
    const visible = analysis.rows.filter(row => (filter === 'all' || (filter === 'ready' ? row.status === 'ready' : row.status !== 'ready')) && row.product.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
    const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / 100) - 1));
    const pageRows = visible.slice(currentPage * 100, currentPage * 100 + 100);
    const rulesChanged = ruleDraft.trim() !== blocked.join('\n');
    const embeddedCosts = order?.sheets.findIndex(candidate => Boolean((0, purchase_cost_fill_1.findCostHeader)(candidate.rows))) ?? -1;
    const hasInputs = Boolean(order && costs && costHeader && targetColumn >= 0 && targetColumn !== productColumn);
    function chooseOrderSheet(workbook, index) {
        const header = (0, purchase_cost_fill_1.findOrderHeader)(workbook.sheets[index].rows);
        setOrderSheet(index);
        setHeaderRow(header?.row ?? 0);
        setProductColumn(header?.product ?? 0);
        setTargetColumn(header?.target ?? -1);
        setNotice('');
    }
    async function importFile(event, kind) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || busy)
            return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (file.size > 15 * 1024 * 1024)
                throw new Error('Use uma planilha com até 15 MB.');
            const workbook = (0, purchase_cost_workbook_1.readCostWorkbook)(file.name, new Uint8Array(await file.arrayBuffer()));
            if (kind === 'order') {
                const index = workbook.sheets.findIndex(candidate => Boolean((0, purchase_cost_fill_1.findOrderHeader)(candidate.rows)));
                setOrder(workbook);
                chooseOrderSheet(workbook, Math.max(0, index));
            }
            else {
                const index = workbook.sheets.findIndex(candidate => Boolean((0, purchase_cost_fill_1.findCostHeader)(candidate.rows)));
                if (index < 0)
                    throw new Error('O histórico precisa conter Produto, Custo, Fornecedor (ou Fornecedor N.F.) e Data NF. O arquivo anterior, se houver, foi mantido.');
                setCosts(workbook);
                setCostSheet(index);
            }
            setFilter('all');
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Não foi possível ler a planilha.');
        }
        finally {
            setBusy(false);
        }
    }
    function saveRules() {
        const list = ruleDraft.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
        if (list.length > 100 || list.some(value => value.length > 250 || !(0, purchase_cost_fill_1.normalizeCostSupplier)(value))) {
            setError('Use até 100 nomes de fornecedores, com até 250 caracteres cada.');
            return;
        }
        const unique = [...new Map(list.map(name => [(0, purchase_cost_fill_1.normalizeCostSupplier)(name), name])).values()];
        setBlocked(unique);
        setRuleDraft(unique.join('\n'));
        setError('');
        try {
            localStorage.setItem(RULES_KEY, JSON.stringify(unique));
            setNotice('Bloqueios salvos neste navegador. A prévia foi recalculada.');
        }
        catch {
            setError('Os bloqueios estão ativos nesta tela, mas o navegador não permitiu salvá-los para a próxima visita.');
        }
    }
    async function download() {
        if (!order || !sheet || !analysis.ready || busy || !hasInputs || rulesChanged)
            return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const bytes = (0, purchase_cost_workbook_1.exportFilledCostWorkbook)(order, sheet.name, targetColumn, analysis.rows);
            const buffer = new ArrayBuffer(bytes.length);
            new Uint8Array(buffer).set(bytes);
            const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = order.name.replace(/\.xlsx$/i, '-custos-atualizados.xlsx');
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 30000);
            setNotice(`Pedido gerado: ${analysis.ready} linhas preenchidas; ${analysis.pending} pendências preservadas. A prévia continua disponível.`);
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o pedido. Os arquivos e a prévia foram mantidos.');
        }
        finally {
            setBusy(false);
        }
    }
    return (0, jsx_runtime_1.jsxs)("main", { className: "mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-4 py-4 text-slate-900 sm:px-6", children: [(0, jsx_runtime_1.jsxs)("header", { children: [(0, jsx_runtime_1.jsx)("h1", { className: "text-xl font-semibold", children: "Atualizar custos do pedido" }), (0, jsx_runtime_1.jsx)("p", { className: "mt-1 text-sm text-slate-600", children: "\u00DAltima compra por produto, com exclus\u00E3o de fornecedores bloqueados." })] }), (0, jsx_runtime_1.jsxs)("fieldset", { disabled: busy, className: "grid min-w-0 gap-4 md:grid-cols-2", children: [(0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "cost-order-title", className: "min-w-0 rounded-lg border border-slate-200 bg-white p-4", children: [(0, jsx_runtime_1.jsx)("h2", { id: "cost-order-title", className: "mb-3 font-semibold", children: "Pedido" }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-2 text-sm", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Upload, { size: 16 }), " Importar pedido (.xlsx)"] }), (0, jsx_runtime_1.jsx)("input", { type: "file", accept: ".xlsx", onChange: event => void importFile(event, 'order'), className: "max-w-full text-xs" })] }), order && sheet && (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 grid min-w-0 gap-3 sm:grid-cols-2", children: [(0, jsx_runtime_1.jsx)("p", { className: "break-words text-xs text-slate-600 sm:col-span-2", children: order.name }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Aba do pedido", (0, jsx_runtime_1.jsx)("select", { className: fieldClass, value: orderSheet, onChange: event => chooseOrderSheet(order, Number(event.target.value)), children: order.sheets.map((candidate, index) => (0, jsx_runtime_1.jsx)("option", { value: index, children: candidate.name }, candidate.name)) })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Linha do cabe\u00E7alho", (0, jsx_runtime_1.jsx)("input", { type: "number", className: fieldClass, min: 1, max: Math.min(30, sheet.rows.length), value: headerRow + 1, onChange: event => { setHeaderRow(Math.max(0, Math.min(29, Number(event.target.value) - 1))); setNotice(''); } })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Coluna do produto", (0, jsx_runtime_1.jsx)("select", { className: fieldClass, value: productColumn, onChange: event => { setProductColumn(Number(event.target.value)); setNotice(''); }, children: Array.from({ length: sheet.columns }, (_, column) => (0, jsx_runtime_1.jsx)("option", { value: column, children: (0, purchase_cost_workbook_1.columnLabel)(sheet, headerRow, column) }, column)) })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Coluna para preencher", (0, jsx_runtime_1.jsxs)("select", { className: fieldClass, value: targetColumn, onChange: event => { setTargetColumn(Number(event.target.value)); setNotice(''); }, children: [(0, jsx_runtime_1.jsx)("option", { value: -1, children: "Escolha a coluna" }), Array.from({ length: sheet.columns }, (_, column) => (0, jsx_runtime_1.jsx)("option", { disabled: column === productColumn, value: column, children: (0, purchase_cost_workbook_1.columnLabel)(sheet, headerRow, column) }, column))] })] })] })] }), (0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "cost-history-title", className: "min-w-0 rounded-lg border border-slate-200 bg-white p-4", children: [(0, jsx_runtime_1.jsx)("h2", { id: "cost-history-title", className: "mb-3 font-semibold", children: "Custos" }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-2 text-sm", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Upload, { size: 16 }), " Importar hist\u00F3rico de custos (.xlsx)"] }), (0, jsx_runtime_1.jsx)("input", { type: "file", accept: ".xlsx", onChange: event => void importFile(event, 'costs'), className: "max-w-full text-xs" })] }), order && (0, jsx_runtime_1.jsxs)("div", { className: "mt-3", children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: buttonClass, disabled: embeddedCosts < 0, onClick: () => { setCosts(order); setCostSheet(embeddedCosts); setNotice(''); }, children: "Usar hist\u00F3rico dentro do pedido" }), embeddedCosts < 0 && (0, jsx_runtime_1.jsx)("p", { className: "mt-2 text-xs text-slate-600", children: "Nenhuma aba do pedido cont\u00E9m as quatro colunas obrigat\u00F3rias, incluindo fornecedor." })] }), costs && (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 grid min-w-0 gap-2", children: [(0, jsx_runtime_1.jsx)("p", { className: "break-words text-xs text-slate-600", children: costs.name }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: ["Aba de custos", (0, jsx_runtime_1.jsx)("select", { className: fieldClass, value: costSheet, onChange: event => { setCostSheet(Number(event.target.value)); setNotice(''); }, children: costs.sheets.map((candidate, index) => (0, jsx_runtime_1.jsx)("option", { value: index, children: candidate.name }, candidate.name)) })] }), costHeader ? (0, jsx_runtime_1.jsxs)("p", { className: "text-xs text-slate-600", children: [records.length, " registros \u00B7 Produto, Custo, Fornecedor N.F. e Data N.F."] }) : (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "text-sm text-red-800", children: "Esta aba n\u00E3o cont\u00E9m as quatro colunas obrigat\u00F3rias." })] })] })] }), (0, jsx_runtime_1.jsxs)("details", { className: "border-y border-slate-200 py-3", children: [(0, jsx_runtime_1.jsxs)("summary", { className: "cursor-pointer text-sm font-semibold", children: ["Fornecedores bloqueados (", blocked.length, ")"] }), (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]", children: [(0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Nomes e varia\u00E7\u00F5es bloqueadas \u2014 um por linha", (0, jsx_runtime_1.jsx)("textarea", { className: `${fieldClass} h-28 py-2`, maxLength: 25100, value: ruleDraft, disabled: busy, onChange: event => setRuleDraft(event.target.value) })] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-col items-start justify-end gap-2", children: [(0, jsx_runtime_1.jsx)("p", { className: "max-w-sm text-xs text-slate-600", children: "Acentos, pontua\u00E7\u00E3o, espa\u00E7os e sufixos como LTDA s\u00E3o normalizados. A lista fica salva neste navegador." }), (0, jsx_runtime_1.jsx)("button", { className: buttonClass, type: "button", disabled: busy, onClick: saveRules, children: "Salvar bloqueios" })] })] })] }), rulesChanged && (0, jsx_runtime_1.jsx)("p", { className: "text-sm text-amber-900", children: "H\u00E1 altera\u00E7\u00F5es nos fornecedores bloqueados. Salve os bloqueios antes de baixar o pedido." }), error && (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "text-sm text-red-800", children: error }), notice && (0, jsx_runtime_1.jsx)("p", { role: "status", className: "text-sm text-emerald-800", children: notice }), busy && (0, jsx_runtime_1.jsxs)("p", { role: "status", className: "flex items-center gap-2 text-sm", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Loader2, { size: 16, className: "animate-spin" }), " Processando planilha\u2026"] }), (0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "cost-preview-title", className: "min-w-0", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [(0, jsx_runtime_1.jsx)("h2", { id: "cost-preview-title", className: "font-semibold", children: "Pr\u00E9via do preenchimento" }), (0, jsx_runtime_1.jsxs)("button", { type: "button", disabled: busy || !hasInputs || !analysis.ready || rulesChanged, onClick: () => void download(), className: "inline-flex min-h-9 items-center gap-2 rounded-md bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Download, { size: 16 }), " Confirmar e baixar pedido"] })] }), !hasInputs ? (0, jsx_runtime_1.jsx)("p", { className: "py-8 text-sm text-slate-600", children: "Importe o pedido e os custos, depois escolha a coluna que ser\u00E1 preenchida." }) : (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("p", { className: "my-3 text-sm", children: [analysis.ready, " linhas prontas \u00B7 ", analysis.pending, " pend\u00EAncias \u00B7 ", analysis.blockedCount, " registros de custos bloqueados"] }), (0, jsx_runtime_1.jsxs)("div", { className: "mb-3 flex flex-wrap items-center gap-2", children: [(0, jsx_runtime_1.jsx)("div", { role: "group", "aria-label": "Filtrar pr\u00E9via", className: "flex flex-wrap gap-1", children: [['all', 'Todas'], ['ready', 'Prontas'], ['pending', 'Pendências']].map(([key, label]) => (0, jsx_runtime_1.jsx)("button", { type: "button", "aria-pressed": filter === key, className: `${buttonClass} ${filter === key ? 'bg-slate-100' : ''}`, onClick: () => { setFilter(key); setPage(0); }, children: label }, key)) }), (0, jsx_runtime_1.jsx)("input", { type: "search", "aria-label": "Buscar produto na pr\u00E9via", placeholder: "Buscar produto", className: `${fieldClass} max-w-sm`, value: search, onChange: event => { setSearch(event.target.value); setPage(0); } })] }), (0, jsx_runtime_1.jsxs)("div", { className: "max-h-[550px] overflow-auto rounded-lg border border-slate-200 bg-white", children: [(0, jsx_runtime_1.jsxs)("table", { className: "w-full min-w-[1000px] text-left text-sm", children: [(0, jsx_runtime_1.jsx)("thead", { className: "sticky top-0 bg-slate-50", children: (0, jsx_runtime_1.jsx)("tr", { children: ['Linha', 'Produto', 'Valor atual', 'Custo encontrado', 'Data NF', 'Fornecedor', 'Situação'].map(label => (0, jsx_runtime_1.jsx)("th", { scope: "col", className: "px-3 py-2 text-xs", children: label }, label)) }) }), (0, jsx_runtime_1.jsx)("tbody", { children: pageRows.map(row => (0, jsx_runtime_1.jsxs)("tr", { className: "border-t border-slate-100", children: [(0, jsx_runtime_1.jsx)("td", { className: "px-3 py-2", children: row.row }), (0, jsx_runtime_1.jsx)("td", { className: "min-w-56 px-3 py-2 font-semibold", children: row.product }), (0, jsx_runtime_1.jsx)("td", { className: "whitespace-nowrap px-3 py-2", children: money(row.current) }), (0, jsx_runtime_1.jsx)("td", { className: "whitespace-nowrap px-3 py-2 font-semibold", children: row.cost === null ? '—' : money(row.cost) }), (0, jsx_runtime_1.jsx)("td", { className: "whitespace-nowrap px-3 py-2", children: dateLabel(row.date) }), (0, jsx_runtime_1.jsx)("td", { className: "min-w-48 px-3 py-2", children: row.supplier || '—' }), (0, jsx_runtime_1.jsxs)("td", { className: `min-w-56 px-3 py-2 ${row.status === 'ready' ? 'text-emerald-800' : 'text-amber-900'}`, children: [(0, jsx_runtime_1.jsx)("span", { className: "font-semibold", children: labels[row.status] }), (0, jsx_runtime_1.jsx)("span", { className: "block text-xs", children: row.detail })] })] }, row.row)) })] }), !visible.length && (0, jsx_runtime_1.jsx)("p", { className: "p-6 text-sm text-slate-600", children: "Nenhuma linha neste filtro." })] }), visible.length > 100 && (0, jsx_runtime_1.jsxs)("div", { className: "mt-2 flex items-center justify-end gap-2 text-sm", children: [(0, jsx_runtime_1.jsx)("button", { className: buttonClass, disabled: currentPage === 0, onClick: () => setPage(currentPage - 1), children: "Anterior" }), (0, jsx_runtime_1.jsxs)("span", { children: [currentPage + 1, " / ", Math.ceil(visible.length / 100)] }), (0, jsx_runtime_1.jsx)("button", { className: buttonClass, disabled: (currentPage + 1) * 100 >= visible.length, onClick: () => setPage(currentPage + 1), children: "Pr\u00F3xima" })] }), (0, jsx_runtime_1.jsx)("p", { className: "mt-3 text-xs text-slate-600", children: "Somente as linhas prontas ser\u00E3o preenchidas. Pend\u00EAncias, f\u00F3rmulas e c\u00E9lulas mescladas s\u00E3o preservadas. As demais abas e a formata\u00E7\u00E3o s\u00E3o mantidas; f\u00F3rmulas dependentes recalculam ao abrir no Excel. Totais j\u00E1 gravados como n\u00FAmeros n\u00E3o s\u00E3o alterados. Os arquivos originais n\u00E3o s\u00E3o alterados." })] })] })] });
}
