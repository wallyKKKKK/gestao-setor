'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PurchaseA7Order = PurchaseA7Order;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const purchase_cost_workbook_1 = require("@/lib/purchase-cost-workbook");
const purchase_order_colors_1 = require("@/lib/purchase-order-colors");
const purchase_a7_order_1 = require("@/lib/purchase-a7-order");
const field = 'h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm';
const button = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-50';
const primary = 'inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50';
const decisionLabels = { buy: 'Comprar', shortage: 'Ruptura', review: 'Conferir', ignore: 'Ignorar' };
const profileKey = 'purchase-a7-order-profiles:v1';
const emptyColumns = { product: -1, store: -1, barcode: -1, quantity: -1, price: -1 };
const money = (value) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function validProfile(value) {
    if (!value || typeof value !== 'object')
        return false;
    const profile = value;
    return typeof profile.name === 'string' && profile.name.length <= 120 && typeof profile.signature === 'string' &&
        ['unit', 'total'].includes(profile.priceMode) && Boolean(profile.columns) &&
        ['product', 'store', 'barcode', 'quantity', 'price'].every(key => Number.isInteger(profile.columns[key]) && profile.columns[key] >= -1 && profile.columns[key] < 500) &&
        Array.isArray(profile.rules?.terms) && profile.rules.terms.length <= 100 && profile.rules.terms.every(term => typeof term === 'string' && term.length <= 200) &&
        Array.isArray(profile.rules.textColumns) && profile.rules.textColumns.every(column => Number.isInteger(column) && column >= 0 && column < 500) &&
        Boolean(profile.rules.colors && typeof profile.rules.colors === 'object') && Object.values(profile.rules.colors).every(decision => ['buy', 'shortage', 'review', 'ignore'].includes(decision));
}
const noBranches = [];
function PurchaseA7Order({ branches = noBranches, branchesLoading = false, branchesError = '', onReloadBranches }) {
    const [order, setOrder] = (0, react_1.useState)(null);
    const [sheetIndex, setSheetIndex] = (0, react_1.useState)(0);
    const [header, setHeader] = (0, react_1.useState)(0);
    const [columns, setColumns] = (0, react_1.useState)(emptyColumns);
    const [colors, setColors] = (0, react_1.useState)({ marks: [], conditional: false });
    const [rules, setRules] = (0, react_1.useState)({ terms: purchase_a7_order_1.DEFAULT_SHORTAGE_TERMS, textColumns: [], colors: {} });
    const [priceMode, setPriceMode] = (0, react_1.useState)('unit');
    const [registry, setRegistry] = (0, react_1.useState)(null);
    const [registrySheet, setRegistrySheet] = (0, react_1.useState)(0);
    const [registryHeader, setRegistryHeader] = (0, react_1.useState)(0);
    const [registryName, setRegistryName] = (0, react_1.useState)(0);
    const [registryCnpj, setRegistryCnpj] = (0, react_1.useState)(-1);
    const [storeOverrides, setStoreOverrides] = (0, react_1.useState)({});
    const [edits, setEdits] = (0, react_1.useState)({});
    const [profiles, setProfiles] = (0, react_1.useState)([]);
    const [profileName, setProfileName] = (0, react_1.useState)('');
    const [chosenProfile, setChosenProfile] = (0, react_1.useState)('');
    const [ack, setAck] = (0, react_1.useState)(false);
    const [conditionalReviewed, setConditionalReviewed] = (0, react_1.useState)(false);
    const [filter, setFilter] = (0, react_1.useState)('all');
    const [search, setSearch] = (0, react_1.useState)('');
    const [page, setPage] = (0, react_1.useState)(0);
    const [busy, setBusy] = (0, react_1.useState)(false);
    const [error, setError] = (0, react_1.useState)('');
    const [notice, setNotice] = (0, react_1.useState)('');
    (0, react_1.useEffect)(() => {
        try {
            const stored = JSON.parse(localStorage.getItem(profileKey) ?? '[]');
            if (Array.isArray(stored))
                queueMicrotask(() => setProfiles(stored.filter(validProfile).slice(0, 30)));
        }
        catch { /* Fall back to explicit analysis when browser preferences are unavailable. */ }
    }, []);
    const sheet = order?.sheets[sheetIndex];
    const registryTab = registry?.sheets[registrySheet];
    const stores = (0, react_1.useMemo)(() => (0, purchase_a7_order_1.registeredStoreCnpjs)(branches, registryTab && registryCnpj >= 0 ? (0, purchase_a7_order_1.readStoreCnpjs)(registryTab.rows, registryHeader, registryName, registryCnpj) : undefined), [branches, registryTab, registryHeader, registryName, registryCnpj]);
    (0, react_1.useEffect)(() => { queueMicrotask(() => setAck(false)); }, [stores]);
    const lines = (0, react_1.useMemo)(() => sheet && columns.barcode >= 0 && columns.quantity >= 0 ? (0, purchase_a7_order_1.readA7Lines)(sheet.rows, header, columns, rules.textColumns, colors.marks.filter(mark => mark.row > header + 1), priceMode) : [], [sheet, header, columns, rules.textColumns, colors.marks, priceMode]);
    const analysis = (0, react_1.useMemo)(() => (0, purchase_a7_order_1.reviewA7Order)(lines, rules, stores, storeOverrides, edits), [lines, rules, stores, storeOverrides, edits]);
    const visible = analysis.rows.filter(row => (filter === 'all' || (filter === 'review' ? row.decision === 'review' || (row.decision === 'buy' && !row.valid) : row.decision === filter)) && `${row.product} ${row.barcode} ${row.store}`.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
    const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / 100) - 1));
    const signature = sheet ? JSON.stringify(sheet.rows[header]?.map(purchase_a7_order_1.orderTextKey) ?? []) : '';
    const signalGroups = (0, react_1.useMemo)(() => {
        const result = new Map();
        for (const line of lines)
            for (const mark of line.colors) {
                const key = (0, purchase_a7_order_1.colorSignalKey)(mark);
                const group = result.get(key) ?? { mark, rows: new Set() };
                group.rows.add(line.row);
                result.set(key, group);
            }
        return [...result.entries()];
    }, [lines]);
    const textGroups = (0, react_1.useMemo)(() => {
        const result = new Map();
        for (const line of lines)
            for (const signal of line.textSignals)
                if ((0, purchase_a7_order_1.classifyOrderText)(signal.text, rules.terms)) {
                    const key = `${signal.column}:${(0, purchase_a7_order_1.orderTextKey)(signal.text)}`;
                    const group = result.get(key) ?? { ...signal, count: 0 };
                    group.count++;
                    result.set(key, group);
                }
        return [...result.values()];
    }, [lines, rules.terms]);
    const storeNames = [...new Set(lines.map(line => line.store))];
    function invalidate() { setAck(false); setConditionalReviewed(false); setNotice(''); }
    function changeRules(next) { setRules(next); invalidate(); }
    function selectSheet(workbook, index) {
        const selected = workbook.sheets[index];
        const detected = (0, purchase_a7_order_1.detectA7Order)(selected.rows);
        const nextColumns = detected?.columns ?? emptyColumns;
        const nextHeader = detected?.header ?? 0;
        const nextColors = (0, purchase_order_colors_1.readOrderColors)(workbook, selected.name);
        const textColumns = Array.from({ length: selected.columns }, (_, column) => column).filter(column => !Object.values(nextColumns).includes(column) &&
            selected.rows.slice(nextHeader + 1).some(row => (0, purchase_a7_order_1.classifyOrderText)(row[column]) !== null));
        setSheetIndex(index);
        setHeader(nextHeader);
        setColumns(nextColumns);
        setColors(nextColors);
        setRules({ terms: purchase_a7_order_1.DEFAULT_SHORTAGE_TERMS, textColumns, colors: {} });
        setEdits({});
        setStoreOverrides({});
        setPage(0);
        invalidate();
    }
    function selectRegistry(workbook, index) {
        const rows = workbook.sheets[index].rows;
        const row = rows.slice(0, 30).findIndex(cells => cells.some(value => (0, purchase_a7_order_1.orderTextKey)(value).startsWith('CNPJ')));
        const keys = rows[Math.max(0, row)]?.map(purchase_a7_order_1.orderTextKey) ?? [];
        setRegistrySheet(index);
        setRegistryHeader(Math.max(0, row));
        setRegistryCnpj(keys.findIndex(value => value.startsWith('CNPJ')));
        setRegistryName(Math.max(0, keys.findIndex(value => ['LOJA', 'FILIAL', 'NOME', 'APELIDO', 'APELIDOUNNEG', 'APELIDOUNNEGOCIO', 'UNNEG', 'CODIGO'].includes(value))));
        setStoreOverrides({});
        invalidate();
    }
    async function upload(event, kind) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || busy)
            return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (file.size > 15 * 1024 * 1024)
                throw new Error('Use arquivos .xlsx com até 15 MB.');
            const workbook = (0, purchase_cost_workbook_1.readCostWorkbook)(file.name, new Uint8Array(await file.arrayBuffer()));
            if (kind === 'order') {
                selectSheet(workbook, Math.max(0, workbook.sheets.findIndex(candidate => Boolean((0, purchase_a7_order_1.detectA7Order)(candidate.rows)))));
                setOrder(workbook);
            }
            else {
                selectRegistry(workbook, Math.max(0, workbook.sheets.findIndex(candidate => candidate.rows.slice(0, 30).some(row => row.some(value => (0, purchase_a7_order_1.orderTextKey)(value).startsWith('CNPJ'))))));
                setRegistry(workbook);
            }
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Não foi possível analisar a planilha.');
        }
        finally {
            setBusy(false);
        }
    }
    function saveProfile() {
        if (!sheet || !profileName.trim()) {
            setError('Informe um nome para o fornecedor/modelo.');
            return;
        }
        const profile = { name: profileName.trim(), signature, columns, rules, priceMode };
        const next = [...profiles.filter(item => item.name !== profile.name), profile].slice(-30);
        try {
            localStorage.setItem(profileKey, JSON.stringify(next));
            setProfiles(next);
            setChosenProfile(profile.name);
            setNotice('Modelo salvo neste navegador. Classificações manuais de linhas e CNPJs não fazem parte do modelo.');
            setError('');
        }
        catch {
            setError('O navegador não permitiu salvar o modelo.');
        }
    }
    function applyProfile() {
        const profile = profiles.find(item => item.name === chosenProfile);
        if (!profile || !sheet)
            return;
        if (profile.signature !== signature) {
            setError('Os cabeçalhos deste arquivo diferem do modelo salvo. Configure os sinais novamente para evitar aplicar regras na coluna errada.');
            return;
        }
        setColumns(profile.columns);
        setRules(profile.rules);
        setPriceMode(profile.priceMode);
        setEdits({});
        invalidate();
        setError('');
        setNotice('Modelo aplicado. Confira novamente a prévia antes de exportar.');
    }
    function editLine(row, patch) { setEdits(previous => ({ ...previous, [row]: { ...previous[row], ...patch } })); setAck(false); setNotice(''); }
    function download() {
        if (!ack || busy || branchesLoading || !analysis.included.length || (colors.conditional && !conditionalReviewed))
            return;
        try {
            const csv = (0, purchase_a7_order_1.buildA7Csv)(analysis.included);
            const url = URL.createObjectURL(new Blob([csv.text], { type: 'text/csv;charset=utf-8' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = (order?.name ?? 'pedido').replace(/\.xlsx$/i, '') + '-a7.csv';
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 30000);
            setError('');
            setNotice(`CSV gerado: ${csv.lines} linhas agrupadas, ${analysis.units} unidades, ${analysis.stores} lojas. ${analysis.shortages.length} rupturas e ${analysis.pending.length} pendências ficaram fora. A prévia foi mantida.`);
        }
        catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o CSV.');
        }
    }
    return (0, jsx_runtime_1.jsxs)("main", { className: "mx-auto flex max-w-[1480px] flex-col gap-4 px-4 py-4 text-slate-900 sm:px-6", children: [(0, jsx_runtime_1.jsxs)("header", { children: [(0, jsx_runtime_1.jsx)("h1", { className: "text-xl font-semibold", children: "Pedido A7 \u00B7 an\u00E1lise de rupturas" }), (0, jsx_runtime_1.jsx)("p", { className: "mt-1 text-sm text-slate-600", children: "Revise os sinais e as lojas antes de gerar o CSV de compra." })] }), (0, jsx_runtime_1.jsxs)("fieldset", { disabled: busy, className: "grid min-w-0 gap-4 lg:grid-cols-2", children: [(0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "a7-order-title", className: "min-w-0 rounded-lg border border-slate-200 bg-white p-4", children: [(0, jsx_runtime_1.jsx)("h2", { id: "a7-order-title", className: "mb-3 font-semibold", children: "Pedido e retorno do fornecedor" }), (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-2 text-sm", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Upload, { size: 16 }), " Importar pedido (.xlsx)"] }), (0, jsx_runtime_1.jsx)("input", { type: "file", accept: ".xlsx", className: "max-w-full text-xs", onChange: event => void upload(event, 'order') })] }), order && sheet && (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 grid min-w-0 gap-2 sm:grid-cols-2", children: [(0, jsx_runtime_1.jsx)("p", { className: "break-words text-xs text-slate-600 sm:col-span-2", children: order.name }), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Aba do pedido", (0, jsx_runtime_1.jsx)("select", { className: field, value: sheetIndex, onChange: event => { try {
                                                    selectSheet(order, Number(event.target.value));
                                                    setError('');
                                                }
                                                catch {
                                                    setError('Não foi possível ler as cores desta aba.');
                                                } }, children: order.sheets.map((item, index) => (0, jsx_runtime_1.jsx)("option", { value: index, children: item.name }, item.name)) })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Linha do cabe\u00E7alho", (0, jsx_runtime_1.jsx)("input", { type: "number", className: field, min: 1, max: 30, value: header + 1, onChange: event => { setHeader(Math.max(0, Math.min(29, Number(event.target.value) - 1))); setEdits({}); invalidate(); } })] }), [['product', 'Produto'], ['store', 'Loja ou CNPJ'], ['barcode', 'Código de barras'], ['quantity', 'Quantidade'], ['price', 'Valor para comparar']].map(([key, label]) => (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: [label, (0, jsx_runtime_1.jsxs)("select", { className: field, value: columns[key], onChange: event => { setColumns(previous => ({ ...previous, [key]: Number(event.target.value) })); setEdits({}); invalidate(); }, children: [(0, jsx_runtime_1.jsx)("option", { value: -1, children: "N\u00E3o informado" }), Array.from({ length: sheet.columns }, (_, column) => (0, jsx_runtime_1.jsx)("option", { value: column, children: (0, purchase_cost_workbook_1.columnLabel)(sheet, header, column) }, column))] })] }, key)), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Tipo do valor", (0, jsx_runtime_1.jsxs)("select", { className: field, value: priceMode, onChange: event => { setPriceMode(event.target.value); invalidate(); }, children: [(0, jsx_runtime_1.jsx)("option", { value: "unit", children: "Pre\u00E7o unit\u00E1rio \u00D7 quantidade" }), (0, jsx_runtime_1.jsx)("option", { value: "total", children: "Total da linha" })] })] })] })] }), (0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "a7-registry-title", className: "min-w-0 rounded-lg border border-slate-200 bg-white p-4", children: [(0, jsx_runtime_1.jsx)("h2", { id: "a7-registry-title", className: "mb-3 font-semibold", children: "Lojas e CNPJs" }), (0, jsx_runtime_1.jsx)("p", { role: "status", className: "text-sm", children: branchesLoading ? 'Carregando lojas de Cadastros…' : `${branches.filter(branch => branch.is_active && (0, purchase_a7_order_1.validA7Cnpj)((0, purchase_a7_order_1.cnpjText)(branch.cnpj))).length} lojas ativas com CNPJ disponíveis de Cadastros.` }), (0, jsx_runtime_1.jsx)("p", { className: "mt-2 text-xs text-slate-600", children: "O v\u00EDnculo usa o nome ou c\u00F3digo da loja cadastrada. Lojas sem correspond\u00EAncia e v\u00EDnculos conflitantes devem ser confirmados na pr\u00E9via." }), branchesError && (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "mt-2 text-sm text-red-800", children: branchesError }), onReloadBranches && (0, jsx_runtime_1.jsx)("button", { type: "button", className: `${button} mt-3`, disabled: branchesLoading, onClick: () => { invalidate(); onReloadBranches(); }, children: "Atualizar lojas cadastradas" }), (0, jsx_runtime_1.jsxs)("details", { className: "mt-3", children: [(0, jsx_runtime_1.jsx)("summary", { className: "cursor-pointer text-xs font-semibold", children: "Usar uma planilha de lojas como alternativa" }), (0, jsx_runtime_1.jsxs)("div", { className: "mt-3", children: [(0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-2 text-sm", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex items-center gap-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Upload, { size: 16 }), " Importar rela\u00E7\u00E3o de lojas (.xlsx)"] }), (0, jsx_runtime_1.jsx)("input", { type: "file", accept: ".xlsx", className: "max-w-full text-xs", onChange: event => void upload(event, 'registry') })] }), (0, jsx_runtime_1.jsx)("p", { className: "mt-3 text-xs text-slate-600", children: "Opcional. Se houver diverg\u00EAncia com Cadastros, o v\u00EDnculo exigir\u00E1 confirma\u00E7\u00E3o manual." }), registry && registryTab && (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 grid min-w-0 gap-2 sm:grid-cols-2", children: [(0, jsx_runtime_1.jsx)("p", { className: "break-words text-xs text-slate-600 sm:col-span-2", children: registry.name }), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Aba de lojas", (0, jsx_runtime_1.jsx)("select", { className: field, value: registrySheet, onChange: event => selectRegistry(registry, Number(event.target.value)), children: registry.sheets.map((item, index) => (0, jsx_runtime_1.jsx)("option", { value: index, children: item.name }, item.name)) })] }), (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1 text-xs font-semibold", children: ["Cabe\u00E7alho das lojas", (0, jsx_runtime_1.jsx)("input", { type: "number", className: field, min: 1, max: 30, value: registryHeader + 1, onChange: event => { setRegistryHeader(Math.max(0, Math.min(29, Number(event.target.value) - 1))); setStoreOverrides({}); invalidate(); } })] }), [['name', 'Nome ou código da loja', registryName], ['cnpj', 'CNPJ da loja', registryCnpj]].map(([key, label, value]) => (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: [label, (0, jsx_runtime_1.jsxs)("select", { className: field, value: value, onChange: event => { (key === 'name' ? setRegistryName : setRegistryCnpj)(Number(event.target.value)); setStoreOverrides({}); invalidate(); }, children: [(0, jsx_runtime_1.jsx)("option", { value: -1, children: "Escolha a coluna" }), Array.from({ length: registryTab.columns }, (_, column) => (0, jsx_runtime_1.jsx)("option", { value: column, children: (0, purchase_cost_workbook_1.columnLabel)(registryTab, registryHeader, column) }, column))] })] }, key))] })] })] })] })] }), busy && (0, jsx_runtime_1.jsxs)("p", { role: "status", className: "flex items-center gap-2 text-sm", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Loader2, { size: 16, className: "animate-spin" }), " Analisando arquivo\u2026"] }), error && (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "text-sm text-red-800", children: error }), notice && (0, jsx_runtime_1.jsx)("p", { role: "status", className: "text-sm text-emerald-800", children: notice }), sheet && (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "a7-signals-title", className: "min-w-0 border-y border-slate-200 py-3", children: [(0, jsx_runtime_1.jsx)("h2", { id: "a7-signals-title", className: "mb-3 font-semibold", children: "Sinais encontrados" }), (0, jsx_runtime_1.jsxs)("div", { className: "grid min-w-0 gap-4 lg:grid-cols-2", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h3", { className: "mb-2 text-sm font-semibold", children: "Colunas de resposta" }), (0, jsx_runtime_1.jsx)("div", { className: "flex max-h-36 flex-wrap gap-x-3 gap-y-2 overflow-auto", children: Array.from({ length: sheet.columns }, (_, column) => (0, jsx_runtime_1.jsxs)("label", { className: "flex items-center gap-1.5 text-xs", children: [(0, jsx_runtime_1.jsx)("input", { type: "checkbox", checked: rules.textColumns.includes(column), onChange: event => changeRules({ ...rules, textColumns: event.target.checked ? [...rules.textColumns, column] : rules.textColumns.filter(item => item !== column) }) }), (0, purchase_cost_workbook_1.columnLabel)(sheet, header, column)] }, column)) }), (0, jsx_runtime_1.jsxs)("details", { className: "mt-3", children: [(0, jsx_runtime_1.jsx)("summary", { className: "cursor-pointer text-xs font-semibold", children: "Express\u00F5es de ruptura" }), (0, jsx_runtime_1.jsx)("textarea", { "aria-label": "Express\u00F5es de ruptura", className: `${field} mt-2 h-24 py-2`, value: rules.terms.join('\n'), maxLength: 20000, onChange: event => changeRules({ ...rules, terms: event.target.value.split('\n').slice(0, 100) }) })] }), (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 max-h-32 overflow-auto text-xs", children: [textGroups.map((signal, index) => (0, jsx_runtime_1.jsxs)("p", { className: "py-1", children: ["\u201C", signal.text, "\u201D \u00B7 ", (0, purchase_cost_workbook_1.columnLabel)(sheet, header, signal.column), " \u00B7 ", signal.count, " linhas \u00B7 ", decisionLabels[(0, purchase_a7_order_1.classifyOrderText)(signal.text, rules.terms)]] }, index)), !textGroups.length && (0, jsx_runtime_1.jsx)("p", { className: "text-slate-600", children: "Nenhuma express\u00E3o conhecida nas colunas selecionadas." })] })] }), (0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h3", { className: "mb-2 text-sm font-semibold", children: "Cores de fonte e fundo" }), (0, jsx_runtime_1.jsxs)("div", { className: "max-h-64 overflow-auto", children: [signalGroups.map(([key, group]) => (0, jsx_runtime_1.jsxs)("label", { className: "mb-2 grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2 text-xs", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex min-w-0 items-center gap-2", children: [(0, jsx_runtime_1.jsx)("span", { className: "h-4 w-4 shrink-0 rounded-sm border border-slate-300", style: { backgroundColor: group.mark.color.startsWith('#') ? group.mark.color : undefined } }), (0, jsx_runtime_1.jsxs)("span", { children: [group.mark.kind === 'font' ? 'Fonte' : 'Fundo', " ", group.mark.color, " \u00B7 ", (0, purchase_cost_workbook_1.columnLabel)(sheet, header, group.mark.column), " \u00B7 ", group.rows.size, " linhas"] })] }), (0, jsx_runtime_1.jsx)("select", { "aria-label": `Significado ${key}`, className: field, value: rules.colors[key] ?? 'review', onChange: event => changeRules({ ...rules, colors: { ...rules.colors, [key]: event.target.value } }), children: ['review', 'shortage', 'buy', 'ignore'].map(value => (0, jsx_runtime_1.jsx)("option", { value: value, children: decisionLabels[value] }, value)) })] }, key)), !signalGroups.length && (0, jsx_runtime_1.jsx)("p", { className: "text-xs text-slate-600", children: "Nenhuma cor n\u00E3o neutra encontrada nas c\u00E9lulas de dados." })] })] })] }), colors.conditional && (0, jsx_runtime_1.jsxs)("label", { className: "mt-3 flex items-start gap-2 rounded-md bg-amber-50 p-3 text-xs text-amber-900", children: [(0, jsx_runtime_1.jsx)("input", { type: "checkbox", checked: conditionalReviewed, onChange: event => { setConditionalReviewed(event.target.checked); setAck(false); } }), "H\u00E1 formata\u00E7\u00E3o condicional nesta aba. Essas cores n\u00E3o s\u00E3o calculadas automaticamente. Confirme que revisou esse tipo de marca\u00E7\u00E3o e classificou as linhas na pr\u00E9via."] })] }), (0, jsx_runtime_1.jsxs)("details", { className: "border-b border-slate-200 pb-3", children: [(0, jsx_runtime_1.jsxs)("summary", { className: "cursor-pointer text-sm font-semibold", children: ["V\u00EDnculo das lojas (", storeNames.length, ")"] }), (0, jsx_runtime_1.jsx)("datalist", { id: "a7-store-options", children: [...new Set([...stores.values()].flatMap(values => [...values]))].map(value => (0, jsx_runtime_1.jsx)("option", { value: value }, value)) }), (0, jsx_runtime_1.jsx)("div", { className: "mt-3 grid max-h-64 gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3", children: storeNames.map(name => {
                                    const key = (0, purchase_a7_order_1.storeKey)(name);
                                    const candidates = stores.get(key);
                                    const direct = (0, purchase_a7_order_1.cnpjText)(name);
                                    const value = storeOverrides[key] ?? ((0, purchase_a7_order_1.validA7Cnpj)(direct) ? direct : candidates?.size === 1 ? [...candidates][0] : '');
                                    return (0, jsx_runtime_1.jsxs)("label", { className: "grid min-w-0 gap-1 text-xs font-semibold", children: [name || 'Loja não informada', (0, jsx_runtime_1.jsx)("input", { "aria-label": `CNPJ para ${name || 'loja não informada'}`, className: field, placeholder: "CNPJ exato da loja", list: "a7-store-options", value: value, onChange: event => { setStoreOverrides(previous => ({ ...previous, [key]: event.target.value })); setAck(false); setNotice(''); } }), value && !(0, purchase_a7_order_1.validA7Cnpj)((0, purchase_a7_order_1.cnpjText)(value)) && (0, jsx_runtime_1.jsx)("span", { className: "text-red-800", children: "Use os 14 d\u00EDgitos, sem completar n\u00FAmeros." })] }, name);
                                }) })] }), (0, jsx_runtime_1.jsxs)("details", { className: "border-b border-slate-200 pb-3", children: [(0, jsx_runtime_1.jsx)("summary", { className: "cursor-pointer text-sm font-semibold", children: "Modelo do fornecedor \u00B7 salvo neste navegador" }), (0, jsx_runtime_1.jsxs)("div", { className: "mt-3 flex flex-wrap gap-2", children: [(0, jsx_runtime_1.jsx)("input", { "aria-label": "Nome do modelo", maxLength: 120, className: `${field} max-w-xs`, placeholder: "Fornecedor / modelo", value: profileName, onChange: event => setProfileName(event.target.value) }), (0, jsx_runtime_1.jsxs)("button", { className: button, onClick: saveProfile, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Save, { size: 15 }), " Salvar modelo"] }), (0, jsx_runtime_1.jsxs)("select", { "aria-label": "Modelo salvo", className: `${field} max-w-xs`, value: chosenProfile, onChange: event => setChosenProfile(event.target.value), children: [(0, jsx_runtime_1.jsx)("option", { value: "", children: "Escolha um modelo" }), profiles.map(profile => (0, jsx_runtime_1.jsx)("option", { children: profile.name }, profile.name))] }), (0, jsx_runtime_1.jsx)("button", { className: button, disabled: !chosenProfile, onClick: applyProfile, children: "Aplicar modelo" })] })] }), (0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": "a7-preview-title", className: "min-w-0", children: [(0, jsx_runtime_1.jsx)("h2", { id: "a7-preview-title", className: "mb-3 font-semibold", children: "Pr\u00E9via do pedido" }), (0, jsx_runtime_1.jsxs)("div", { className: "mb-3 grid gap-2 text-sm sm:grid-cols-3", children: [(0, jsx_runtime_1.jsxs)("p", { children: ["Antes: ", (0, jsx_runtime_1.jsx)("strong", { children: money(analysis.beforeValue) })] }), (0, jsx_runtime_1.jsxs)("p", { children: ["Retirado por ruptura: ", (0, jsx_runtime_1.jsx)("strong", { children: money(analysis.shortageValue) }), !analysis.missingPrices && analysis.beforeValue > 0 ? ` (${(analysis.shortageValue / analysis.beforeValue * 100).toFixed(2)}%)` : ''] }), (0, jsx_runtime_1.jsxs)("p", { children: ["Pedido export\u00E1vel: ", (0, jsx_runtime_1.jsx)("strong", { children: money(analysis.afterValue) })] })] }), analysis.missingPrices > 0 && (0, jsx_runtime_1.jsxs)("p", { className: "mb-3 text-xs text-amber-900", children: ["Valores parciais: ", analysis.missingPrices, " linhas sem valor/quantidade para compara\u00E7\u00E3o. N\u00E3o h\u00E1 estimativa de pre\u00E7o."] }), analysis.pending.length > 0 && (0, jsx_runtime_1.jsxs)("p", { className: "mb-3 text-xs text-amber-900", children: ["Fora do CSV por pend\u00EAncias, al\u00E9m das rupturas: ", money(analysis.pendingValue), "."] }), Math.abs(analysis.adjustmentValue) > 0.005 && (0, jsx_runtime_1.jsxs)("p", { className: "mb-3 text-xs text-slate-700", children: ["Efeito dos ajustes de quantidade nos itens que ser\u00E3o comprados: ", analysis.adjustmentValue > 0 ? '+' : '', money(analysis.adjustmentValue), ". Esse valor n\u00E3o faz parte da redu\u00E7\u00E3o por ruptura."] }), (0, jsx_runtime_1.jsxs)("p", { className: "mb-3 text-sm", children: [analysis.included.length, " linhas v\u00E1lidas para comprar \u00B7 ", analysis.shortages.length, " rupturas \u00B7 ", analysis.pending.length, " pend\u00EAncias \u00B7 ", analysis.units, " unidades \u00B7 ", analysis.stores, " lojas"] }), (0, jsx_runtime_1.jsxs)("div", { className: "mb-3 flex flex-wrap gap-2", children: [(0, jsx_runtime_1.jsx)("div", { role: "group", "aria-label": "Filtrar pedido", className: "flex flex-wrap gap-1", children: ['all', 'buy', 'shortage', 'review'].map(value => (0, jsx_runtime_1.jsx)("button", { className: button, "aria-pressed": filter === value, onClick: () => { setFilter(value); setPage(0); }, children: value === 'all' ? 'Todas' : decisionLabels[value] }, value)) }), (0, jsx_runtime_1.jsx)("input", { type: "search", "aria-label": "Buscar no pedido A7", className: `${field} max-w-xs`, placeholder: "Produto, loja ou c\u00F3digo", value: search, onChange: event => { setSearch(event.target.value); setPage(0); } })] }), (0, jsx_runtime_1.jsxs)("div", { className: "max-h-[550px] overflow-auto rounded-lg border border-slate-200 bg-white", children: [(0, jsx_runtime_1.jsxs)("table", { className: "w-full min-w-[1100px] text-left text-sm", children: [(0, jsx_runtime_1.jsx)("thead", { className: "sticky top-0 bg-slate-50", children: (0, jsx_runtime_1.jsx)("tr", { children: ['Linha', 'Produto / loja', 'CNPJ', 'Código de barras', 'Qtd.', 'Valor', 'Decisão', 'Motivo'].map(label => (0, jsx_runtime_1.jsx)("th", { className: "px-2 py-2 text-xs", children: label }, label)) }) }), (0, jsx_runtime_1.jsx)("tbody", { children: visible.slice(currentPage * 100, currentPage * 100 + 100).map(row => (0, jsx_runtime_1.jsxs)("tr", { className: "border-t border-slate-100", children: [(0, jsx_runtime_1.jsx)("td", { className: "px-2 py-2", children: row.row }), (0, jsx_runtime_1.jsxs)("td", { className: "min-w-52 px-2 py-2", children: [(0, jsx_runtime_1.jsx)("strong", { children: row.product || 'Sem descrição' }), (0, jsx_runtime_1.jsx)("span", { className: "block text-xs", children: row.store || 'Sem loja' })] }), (0, jsx_runtime_1.jsx)("td", { className: "px-2 py-2 text-xs", children: row.cnpj || 'Vincular loja' }), (0, jsx_runtime_1.jsx)("td", { className: "min-w-40 p-1", children: (0, jsx_runtime_1.jsx)("input", { "aria-label": `Código de barras linha ${row.row}`, className: field, value: row.barcode, onChange: event => editLine(row.row, { barcode: event.target.value }) }) }), (0, jsx_runtime_1.jsx)("td", { className: "min-w-24 p-1", children: (0, jsx_runtime_1.jsx)("input", { "aria-label": `Quantidade linha ${row.row}`, type: "number", min: 1, step: 1, className: field, value: String(row.quantity ?? ''), onChange: event => editLine(row.row, { quantity: event.target.value }) }) }), (0, jsx_runtime_1.jsx)("td", { className: "whitespace-nowrap px-2 py-2", children: row.amount === null ? '—' : money(row.amount) }), (0, jsx_runtime_1.jsx)("td", { className: "min-w-32 p-1", children: (0, jsx_runtime_1.jsx)("select", { "aria-label": `Decisão linha ${row.row}`, className: field, value: row.decision, onChange: event => editLine(row.row, { decision: event.target.value }), children: ['buy', 'shortage', 'review'].map(value => (0, jsx_runtime_1.jsx)("option", { value: value, children: decisionLabels[value] }, value)) }) }), (0, jsx_runtime_1.jsxs)("td", { className: "min-w-64 px-2 py-2 text-xs", children: [row.reasons.map(reason => (0, jsx_runtime_1.jsx)("p", { children: reason }, reason)), row.errors.map(message => (0, jsx_runtime_1.jsx)("p", { className: "text-red-800", children: message }, message))] })] }, row.row)) })] }), !visible.length && (0, jsx_runtime_1.jsx)("p", { className: "p-5 text-sm text-slate-600", children: "Nenhuma linha neste filtro." })] }), visible.length > 100 && (0, jsx_runtime_1.jsxs)("div", { className: "mt-2 flex justify-end gap-2 text-sm", children: [(0, jsx_runtime_1.jsx)("button", { className: button, disabled: !currentPage, onClick: () => setPage(currentPage - 1), children: "Anterior" }), (0, jsx_runtime_1.jsxs)("span", { children: [currentPage + 1, " / ", Math.ceil(visible.length / 100)] }), (0, jsx_runtime_1.jsx)("button", { className: button, disabled: (currentPage + 1) * 100 >= visible.length, onClick: () => setPage(currentPage + 1), children: "Pr\u00F3xima" })] }), (0, jsx_runtime_1.jsxs)("div", { className: "mt-4 flex flex-wrap items-center justify-between gap-3", children: [(0, jsx_runtime_1.jsxs)("label", { className: "flex items-start gap-2 text-sm", children: [(0, jsx_runtime_1.jsx)("input", { type: "checkbox", checked: ack, onChange: event => setAck(event.target.checked) }), "Revisei a pr\u00E9via: rupturas e pend\u00EAncias ficar\u00E3o fora do CSV."] }), (0, jsx_runtime_1.jsxs)("button", { className: primary, disabled: busy || branchesLoading || !ack || !analysis.included.length || (colors.conditional && !conditionalReviewed), onClick: download, children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Download, { size: 16 }), " Baixar pedido A7 (.csv)"] })] }), (0, jsx_runtime_1.jsx)("p", { className: "mt-3 text-xs text-slate-600", children: "Layout: cnpj;codigobarras;quantidade. Repeti\u00E7\u00F5es do mesmo CNPJ e c\u00F3digo de barras s\u00E3o somadas. Os identificadores devem estar cadastrados no A7; esta tela n\u00E3o consulta o ERP nem completa zeros. Apenas CNPJs num\u00E9ricos de 14 d\u00EDgitos s\u00E3o aceitos nesta vers\u00E3o. Os arquivos originais n\u00E3o s\u00E3o alterados." })] })] })] });
}
