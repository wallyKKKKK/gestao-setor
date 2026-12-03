'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuotationOrdersList = QuotationOrdersList;
exports.PurchaseQuotationSettlement = PurchaseQuotationSettlement;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const auth_headers_1 = require("@/lib/auth-headers");
const table_sort_1 = require("@/app/components/table-sort");
const purchase_quotation_settlement_1 = require("@/lib/purchase-quotation-settlement");
const endpoint = '/api/purchase-quotation/settlement';
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 4 });
const control = 'min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900';
const button = 'inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-emerald-600 disabled:opacity-50';
const section = 'rounded-lg border border-slate-200 bg-white p-3';
const cell = 'border-b border-slate-200 px-3 py-2 align-top';
const pageSize = 40;
async function request(suffix = '', options = {}) {
    const response = await fetch(endpoint + suffix, {
        ...options, cache: 'no-store',
        headers: { ...await (0, auth_headers_1.getAuthHeaders)(), ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const data = await response.json();
    if (!response.ok)
        throw new Error(data.error || 'Não foi possível consultar a apuração.');
    return data;
}
async function downloadOrder(order, index, branch) {
    const xlsx = await Promise.resolve().then(() => require('xlsx'));
    const book = xlsx.utils.book_new();
    const sheet = xlsx.utils.json_to_sheet((branch?.lines ?? order.lines).map(line => ({
        Fornecedor: order.supplierName, Loja: line.branchCnpj, Código: line.code, EAN: line.ean,
        Produto: line.description, Quantidade: line.quantity, 'Preço cotado': line.unitPrice, Total: line.totalCents / 100,
    })));
    xlsx.utils.book_append_sheet(book, sheet, 'Pedido');
    xlsx.writeFile(book, `pedido-${index + 1}${branch ? `-loja-${branch.cnpj}` : ''}.xlsx`);
}
function QuotationOrdersList({ orders, labels, onDownload }) {
    const contacts = new Map(labels?.contacts.map(row => [row.id, row.contact]));
    const branchNames = new Map();
    for (const row of labels?.branches ?? []) {
        const cnpj = row.cnpj.replace(/\D/g, '');
        if (row.name && !branchNames.has(cnpj))
            branchNames.set(cnpj, row.name);
    }
    if (!orders.length)
        return (0, jsx_runtime_1.jsx)("p", { className: "py-5 text-slate-600", children: "Nenhum pedido gerado nesta cota\u00E7\u00E3o." });
    return (0, jsx_runtime_1.jsx)("div", { className: "space-y-2", "aria-label": "Pedidos por fornecedor e loja", children: orders.map((order, index) => {
            const branches = (0, purchase_quotation_settlement_1.groupQuotationOrderByBranch)(order, branchNames);
            const contact = contacts.get(order.supplierId)?.trim();
            return (0, jsx_runtime_1.jsxs)("details", { open: true, className: "group/supplier overflow-hidden rounded-md border border-slate-200 bg-white", children: [(0, jsx_runtime_1.jsxs)("summary", { className: "flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-emerald-50 px-3 py-2 text-emerald-900 [&::-webkit-details-marker]:hidden", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex min-w-0 items-center gap-2 font-bold", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.ChevronRight, { size: 16, className: "shrink-0 group-open/supplier:rotate-90", "aria-hidden": "true" }), (0, jsx_runtime_1.jsx)("span", { className: "break-words [overflow-wrap:anywhere]", children: order.supplierName })] }), (0, jsx_runtime_1.jsxs)("span", { className: "whitespace-nowrap font-bold tabular-nums", children: ["Total do pedido: ", money.format(order.totalCents / 100)] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700", children: [(0, jsx_runtime_1.jsxs)("div", { className: "min-w-0 break-words", children: [(0, jsx_runtime_1.jsxs)("p", { className: "font-semibold", children: ["Representante: ", contact || 'Não informado'] }), (0, jsx_runtime_1.jsxs)("p", { className: "mt-0.5", children: ["Pagamento: ", order.paymentDays ?? '—', " dias \u00B7 Entrega: ", order.deliveryDays ?? '—', " dias"] })] }), (0, jsx_runtime_1.jsxs)("button", { className: button, type: "button", onClick: () => onDownload(order, index), children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Download, { size: 14 }), " Baixar pedido em Excel"] })] }), branches.map(branch => (0, jsx_runtime_1.jsxs)("details", { className: "group/branch border-t border-slate-200", children: [(0, jsx_runtime_1.jsxs)("summary", { className: "flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 hover:bg-slate-50 [&::-webkit-details-marker]:hidden", children: [(0, jsx_runtime_1.jsxs)("span", { className: "flex min-w-0 items-center gap-2", children: [(0, jsx_runtime_1.jsx)(lucide_react_1.ChevronRight, { size: 14, className: "shrink-0 text-slate-500 group-open/branch:rotate-90", "aria-hidden": "true" }), (0, jsx_runtime_1.jsxs)("span", { className: "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1", children: [(0, jsx_runtime_1.jsx)("strong", { className: "break-words [overflow-wrap:anywhere]", children: branch.name === branch.cnpj ? `Loja ${branch.cnpj}` : branch.name }), (0, jsx_runtime_1.jsx)("span", { className: "rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700", children: "Sem retorno de faturamento" })] })] }), (0, jsx_runtime_1.jsx)("span", { className: "whitespace-nowrap font-semibold tabular-nums", children: money.format(branch.totalCents / 100) })] }), (0, jsx_runtime_1.jsxs)("div", { className: "border-t border-slate-100 px-3 pb-3 pt-2", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600", children: [(0, jsx_runtime_1.jsxs)("span", { children: ["CNPJ: ", branch.cnpj, " \u00B7 ", branch.lines.length, " ", branch.lines.length === 1 ? 'item' : 'itens'] }), (0, jsx_runtime_1.jsxs)("button", { className: button, type: "button", onClick: () => onDownload(order, index, branch), children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Download, { size: 14 }), " Baixar pedido da loja"] })] }), (0, jsx_runtime_1.jsx)(OrderLinesTable, { lines: branch.lines })] })] }, branch.cnpj))] }, order.supplierId);
        }) });
}
function PurchaseQuotationSettlement({ active, roundId, onClosed, onDirtyChange }) {
    const rowSort = (0, table_sort_1.useColumnSort)();
    const [detail, setDetail] = (0, react_1.useState)(null);
    const [decisions, setDecisions] = (0, react_1.useState)(purchase_quotation_settlement_1.emptySettlement);
    const [dirty, setDirty] = (0, react_1.useState)(false);
    const [error, setError] = (0, react_1.useState)('');
    const [loading, setLoading] = (0, react_1.useState)(true);
    const [saving, setSaving] = (0, react_1.useState)(false);
    const [query, setQuery] = (0, react_1.useState)('');
    const [filter, setFilter] = (0, react_1.useState)('all');
    const [page, setPage] = (0, react_1.useState)(0);
    const [expanded, setExpanded] = (0, react_1.useState)('');
    const [reload, setReload] = (0, react_1.useState)(0);
    const [checkedAt, setCheckedAt] = (0, react_1.useState)(0);
    const dirtyRef = (0, react_1.useRef)(false);
    const updateClock = (0, react_1.useCallback)(() => setCheckedAt(Date.now()), []);
    (0, react_1.useEffect)(() => {
        if (!active)
            return;
        const controller = new AbortController();
        void request(`?roundId=${roundId}`, { signal: controller.signal }).then(data => {
            if (controller.signal.aborted)
                return;
            if (dirtyRef.current && !data.settlement?.closed_at) {
                // Keep the original saved revision so a concurrent edit still triggers a conflict.
                setDetail(current => ({ ...data, settlement: current?.settlement ?? null }));
            }
            else {
                setDetail(data);
                setDecisions(data.settlement?.decisions ?? purchase_quotation_settlement_1.emptySettlement);
                dirtyRef.current = false;
                setDirty(false);
            }
            updateClock();
            if (data.settlement?.closed_at)
                onClosed(roundId, data.settlement.closed_at);
        }).catch(cause => { if (!controller.signal.aborted)
            setError(cause.message); })
            .finally(() => { if (!controller.signal.aborted)
            setLoading(false); });
        return () => controller.abort();
    }, [active, roundId, reload, updateClock, onClosed]);
    (0, react_1.useEffect)(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
    (0, react_1.useEffect)(() => {
        if (!active)
            return;
        const interval = window.setInterval(updateClock, 15000);
        return () => window.clearInterval(interval);
    }, [active, updateClock]);
    const assessment = (0, react_1.useMemo)(() => detail ? (0, purchase_quotation_settlement_1.assessQuotation)(detail.round, detail.invites, decisions) : null, [detail, decisions]);
    const respondents = (0, react_1.useMemo)(() => detail?.invites.filter(invite => invite.submitted_at && !invite.revoked_at).map(invite => ({
        ...invite, unavailable: new Set(invite.proposal?.unavailableItemIds ?? []),
    })) ?? [], [detail]);
    const pending = detail?.invites.filter(invite => !invite.revoked_at && !invite.submitted_at && Date.parse(invite.expires_at) > checkedAt).length ?? 0;
    const filtered = assessment?.rows.filter(row => {
        const matches = `${row.item.description} ${row.item.ean} ${row.item.code}`.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'));
        return matches && (filter === 'all' || (filter === 'cost' ? row.options.some(option => option.difference !== null && option.difference > 0) : filter === 'partial' ? row.options.some(option => option.shortage > 0) : row.reasons.length > 0));
    }) ?? [];
    const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
    const sorted = rowSort.sortRows(filtered, (row, column) => {
        if (column === 'product')
            return row.item.description;
        if (column === 'reference')
            return row.reference;
        if (column === 'winner')
            return row.selected?.supplier.supplier_name;
        return row.options.find(option => option.supplier.supplier_id === column)?.unitPrice;
    });
    const closed = detail?.settlement?.closed_at;
    const setItem = (itemId, patch, structural = false) => {
        dirtyRef.current = true;
        setDirty(true);
        setDecisions(current => ({
            minimumApprovals: structural ? {} : current.minimumApprovals,
            items: { ...current.items, [itemId]: { ...current.items[itemId], ...(structural ? { approval: '', approvalBasis: '' } : {}), ...patch } },
        }));
    };
    const refresh = () => {
        if (dirty && !window.confirm('Descartar as alterações ainda não salvas?'))
            return;
        dirtyRef.current = false;
        setDirty(false);
        setLoading(true);
        setError('');
        setDetail(null);
        setExpanded('');
        setPage(0);
        setReload(value => value + 1);
    };
    const save = async (action) => {
        if (!detail || saving)
            return;
        const omitted = assessment?.rows.filter(row => !row.winner).length ?? 0;
        if (action === 'close' && !window.confirm(`Fechar esta cotação e gerar os pedidos? ${omitted} produto(s) ficarão fora dos pedidos. Depois do fechamento não será possível editar.`))
            return;
        setSaving(true);
        setError('');
        try {
            const { settlement, orderLabels } = await request('', {
                method: 'POST', body: JSON.stringify({
                    roundId, revision: detail.settlement?.revision ?? null, action, decisions,
                    submittedSuppliers: respondents.map(invite => invite.supplier_id),
                }),
            });
            setDetail({ ...detail, settlement, orderLabels });
            setDecisions(settlement.decisions);
            dirtyRef.current = false;
            setDirty(false);
            if (settlement.closed_at)
                onClosed(roundId, settlement.closed_at);
        }
        catch (cause) {
            setError(cause.message);
        }
        finally {
            setSaving(false);
        }
    };
    return (0, jsx_runtime_1.jsxs)("div", { hidden: !active, className: "space-y-3 text-sm text-slate-900", children: [(0, jsx_runtime_1.jsxs)("header", { className: "flex flex-wrap items-center justify-between gap-2", children: [(0, jsx_runtime_1.jsx)("h2", { className: "text-base font-bold", children: closed ? 'Pedidos por fornecedor' : 'Condições por produto' }), (0, jsx_runtime_1.jsx)("div", { className: "flex min-w-0 flex-wrap items-center gap-2", children: (0, jsx_runtime_1.jsx)("button", { type: "button", "aria-label": "Atualizar apura\u00E7\u00E3o", title: "Atualizar apura\u00E7\u00E3o", className: button, disabled: saving || loading, onClick: refresh, children: (0, jsx_runtime_1.jsx)(lucide_react_1.RefreshCw, { size: 15 }) }) })] }), error && (0, jsx_runtime_1.jsx)("p", { role: "alert", className: "rounded-md bg-red-50 p-3 text-red-800", children: error }), loading ? (0, jsx_runtime_1.jsx)("p", { role: "status", children: "Carregando apura\u00E7\u00E3o..." }) : !detail || !assessment ? !error && (0, jsx_runtime_1.jsx)("p", { children: "Nenhuma cota\u00E7\u00E3o com convite dispon\u00EDvel para apurar." }) : closed ? (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("p", { className: "font-semibold text-emerald-800", children: ["Cota\u00E7\u00E3o fechada em ", new Date(closed).toLocaleString('pt-BR')] }), (0, jsx_runtime_1.jsx)(QuotationOrdersList, { orders: detail.settlement?.orders ?? [], labels: detail.orderLabels, onDownload: (order, index, branch) => void downloadOrder(order, index, branch).catch(() => setError('Não foi possível baixar o pedido.')) })] }) : (0, jsx_runtime_1.jsxs)("fieldset", { disabled: saving, className: "min-w-0 space-y-3", children: [(0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap items-center gap-2", children: [(0, jsx_runtime_1.jsx)("input", { className: `${control} w-64 max-w-full`, type: "search", "aria-label": "Pesquisar produto", placeholder: "Buscar produto, c\u00F3digo ou EAN", value: query, onChange: event => { setQuery(event.target.value); setPage(0); } }), (0, jsx_runtime_1.jsxs)("select", { className: control, "aria-label": "Filtrar produtos", value: filter, onChange: event => { setFilter(event.target.value); setPage(0); }, children: [(0, jsx_runtime_1.jsx)("option", { value: "all", children: "Todos os produtos" }), (0, jsx_runtime_1.jsx)("option", { value: "cost", children: "Com condi\u00E7\u00E3o acima do custo" }), (0, jsx_runtime_1.jsx)("option", { value: "partial", children: "Com estoque parcial" }), (0, jsx_runtime_1.jsx)("option", { value: "issues", children: "Com pend\u00EAncia" })] }), (0, jsx_runtime_1.jsxs)("span", { className: "text-xs text-slate-600", children: [respondents.length, " respostas \u00B7 ", pending, " convites pendentes \u00B7 ", assessment.rows.filter(row => row.selected).length, " produtos com condi\u00E7\u00E3o selecionada \u00B7 ", assessment.rows.filter(row => row.selected && !row.winner).length, " distribui\u00E7\u00F5es pendentes"] })] }), (0, jsx_runtime_1.jsx)("div", { className: "overflow-x-auto rounded-lg border border-slate-200 bg-white", children: (0, jsx_runtime_1.jsxs)("table", { className: "w-full text-left text-xs", children: [(0, jsx_runtime_1.jsx)("thead", { className: "bg-slate-50", children: (0, jsx_runtime_1.jsxs)("tr", { children: [(0, jsx_runtime_1.jsx)(table_sort_1.SortableTableHeader, { sort: rowSort, column: "product", className: `${cell} min-w-44`, children: "Produto" }), (0, jsx_runtime_1.jsx)(table_sort_1.SortableTableHeader, { sort: rowSort, column: "reference", className: `${cell} min-w-40`, children: "\u00DAltima compra / embalagem" }), respondents.map(invite => (0, jsx_runtime_1.jsx)(table_sort_1.SortableTableHeader, { sort: rowSort, column: invite.supplier_id, className: `${cell} min-w-52`, children: invite.supplier_name }, invite.supplier_id)), (0, jsx_runtime_1.jsx)(table_sort_1.SortableTableHeader, { sort: rowSort, column: "winner", className: `${cell} min-w-40`, children: "Condi\u00E7\u00E3o selecionada" })] }) }), (0, jsx_runtime_1.jsxs)("tbody", { children: [sorted.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(row => {
                                            const decision = decisions.items[row.item.id] ?? {};
                                            const isExpanded = expanded === row.item.id;
                                            const original = row.branches.reduce((total, branch) => total + branch.quantity, 0);
                                            const needsApproval = row.tag === 'Não comprar' || row.tag === 'Sem referência';
                                            return (0, jsx_runtime_1.jsx)(SettlementItemRows, { row, decision, isExpanded, original, needsApproval, respondents, setItem, onToggle: () => setExpanded(isExpanded ? '' : row.item.id) }, row.item.id);
                                        }), !filtered.length && (0, jsx_runtime_1.jsx)("tr", { children: (0, jsx_runtime_1.jsx)("td", { colSpan: respondents.length + 3, className: "p-6 text-center text-slate-600", children: "Nenhum produto encontrado." }) })] })] }) }), filtered.length > pageSize && (0, jsx_runtime_1.jsxs)("div", { className: "flex items-center gap-2 text-xs", children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: button, disabled: !currentPage, onClick: () => setPage(currentPage - 1), children: "Anterior" }), (0, jsx_runtime_1.jsxs)("span", { children: ["P\u00E1gina ", currentPage + 1, " de ", Math.ceil(filtered.length / pageSize)] }), (0, jsx_runtime_1.jsx)("button", { type: "button", className: button, disabled: (currentPage + 1) * pageSize >= filtered.length, onClick: () => setPage(currentPage + 1), children: "Pr\u00F3xima" })] }), assessment.minimums.map(minimum => (0, jsx_runtime_1.jsxs)("section", { className: `${section} space-y-2`, children: [(0, jsx_runtime_1.jsxs)("h2", { className: "font-semibold text-amber-900", children: [minimum.supplierName, ": faltam ", money.format(minimum.shortfallCents / 100), " para o m\u00EDnimo"] }), (0, jsx_runtime_1.jsxs)("p", { className: "text-xs", children: ["Total: ", money.format(minimum.totalCents / 100), " \u00B7 M\u00EDnimo: ", money.format(minimum.minimumCents / 100)] }), minimum.alternatives.map(alternative => (0, jsx_runtime_1.jsxs)("p", { className: "text-xs", children: [alternative.description, ": ", alternative.from, " \u2192 ", alternative.to, " \u00B7 impacto ", alternative.deltaCents > 0 ? '+' : '', money.format(alternative.deltaCents / 100)] }, alternative.itemId)), (0, jsx_runtime_1.jsxs)("label", { className: "block text-xs font-medium", children: ["Motivo para liberar abaixo do m\u00EDnimo", (0, jsx_runtime_1.jsx)("input", { className: `${control} mt-1 block w-full max-w-lg`, maxLength: 500, value: decisions.minimumApprovals[minimum.supplierId]?.totalCents === minimum.totalCents ? decisions.minimumApprovals[minimum.supplierId].reason : '', onChange: event => {
                                            const reason = event.currentTarget.value;
                                            dirtyRef.current = true;
                                            setDirty(true);
                                            setDecisions(current => ({ ...current, minimumApprovals: { ...current.minimumApprovals, [minimum.supplierId]: { reason, totalCents: minimum.totalCents } } }));
                                        } })] })] }, minimum.supplierId)), (0, jsx_runtime_1.jsxs)("footer", { className: "flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3", children: [(0, jsx_runtime_1.jsxs)("p", { className: "text-xs text-slate-700", children: [assessment.orders.length, " pedidos previstos \u00B7 ", assessment.blockers.length, " pend\u00EAncias", pending > 0 ? ' · Aguarde ou revogue os convites pendentes para fechar.' : ''] }), (0, jsx_runtime_1.jsxs)("div", { className: "flex flex-wrap gap-2", children: [(0, jsx_runtime_1.jsxs)("button", { type: "button", className: button, disabled: !dirty, onClick: () => void save('save'), children: [(0, jsx_runtime_1.jsx)(lucide_react_1.Save, { size: 15 }), " Salvar apura\u00E7\u00E3o"] }), (0, jsx_runtime_1.jsxs)("button", { type: "button", className: "inline-flex items-center gap-2 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50", disabled: !assessment.orders.length || assessment.blockers.length > 0 || pending > 0, onClick: () => void save('close'), children: [(0, jsx_runtime_1.jsx)(lucide_react_1.LockKeyhole, { size: 15 }), " Fechar e gerar pedidos"] })] })] })] })] });
}
function OrderLinesTable({ lines }) {
    const sort = (0, table_sort_1.useColumnSort)();
    const columns = [
        ['description', 'Produto'], ['branchCnpj', 'Loja (CNPJ)'], ['originalQuantity', 'Original'],
        ['quantity', 'Aprovada'], ['unitPrice', 'Preço'], ['totalCents', 'Total'],
    ];
    const sorted = sort.sortRows(lines, (line, key) => line[key]);
    return (0, jsx_runtime_1.jsx)("div", { className: "overflow-x-auto", children: (0, jsx_runtime_1.jsxs)("table", { className: "mt-2 w-full text-left text-xs", children: [(0, jsx_runtime_1.jsx)("thead", { children: (0, jsx_runtime_1.jsx)("tr", { children: columns.map(([key, label]) => (0, jsx_runtime_1.jsx)(table_sort_1.SortableTableHeader, { sort: sort, column: key, className: cell, children: label }, key)) }) }), (0, jsx_runtime_1.jsx)("tbody", { children: sorted.map(line => (0, jsx_runtime_1.jsxs)("tr", { children: [(0, jsx_runtime_1.jsx)("td", { className: cell, children: line.description }), (0, jsx_runtime_1.jsx)("td", { className: cell, children: line.branchCnpj }), (0, jsx_runtime_1.jsx)("td", { className: cell, children: line.originalQuantity }), (0, jsx_runtime_1.jsx)("td", { className: cell, children: line.quantity }), (0, jsx_runtime_1.jsx)("td", { className: cell, children: money.format(line.unitPrice) }), (0, jsx_runtime_1.jsx)("td", { className: cell, children: money.format(line.totalCents / 100) })] }, `${line.itemId}:${line.branchCnpj}`)) })] }) });
}
function SettlementItemRows({ row, decision, isExpanded, original, needsApproval, respondents, setItem, onToggle }) {
    const offers = new Map(row.options.map(option => [option.supplier.supplier_id, option]));
    return (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("tr", { children: [(0, jsx_runtime_1.jsxs)("th", { scope: "row", className: cell, children: [(0, jsx_runtime_1.jsx)("button", { type: "button", className: "text-left font-semibold text-emerald-800 hover:underline", "aria-expanded": isExpanded, onClick: onToggle, children: row.item.description }), (0, jsx_runtime_1.jsxs)("span", { className: "mt-1 block font-normal text-slate-600", children: [row.item.ean, " \u00B7 Qtd. ", original, original !== row.quantity ? ` → ${row.quantity}` : ''] })] }), (0, jsx_runtime_1.jsxs)("td", { className: cell, children: [row.reference !== null ? money.format(row.reference) + ' / un.' : row.referenceConflict ? 'Histórico divergente' : 'Sem custo no histórico', (0, jsx_runtime_1.jsxs)("label", { className: "mt-2 grid gap-1 text-slate-600", children: ["Unidades por embalagem", (0, jsx_runtime_1.jsx)("input", { "aria-label": `Unidades por embalagem: ${row.item.description}`, className: `${control} w-24`, type: "number", min: 1, max: 999999, step: 1, value: decision.unitsPerPackage ?? '', onChange: event => {
                                            const value = event.currentTarget.valueAsNumber;
                                            if (Number.isNaN(value) || (Number.isSafeInteger(value) && value > 0 && value <= 999999))
                                                setItem(row.item.id, { unitsPerPackage: Number.isNaN(value) ? undefined : value }, true);
                                        } })] }), row.referencePerPackage !== null && (0, jsx_runtime_1.jsxs)("span", { className: "mt-1 block text-slate-600", children: ["Hist\u00F3rico / embalagem: ", money.format(row.referencePerPackage)] }), (0, jsx_runtime_1.jsx)("strong", { className: `mt-1 block ${row.tag === 'Comprar' ? 'text-emerald-800' : needsApproval ? 'text-red-700' : 'text-slate-700'}`, children: row.tag }), !!row.reasons.length && (0, jsx_runtime_1.jsxs)("span", { className: "block text-amber-800", children: [row.reasons.length, " pend\u00EAncia(s)"] })] }), respondents.map(invite => {
                        const offer = offers.get(invite.supplier_id);
                        return (0, jsx_runtime_1.jsx)("td", { className: `${cell} ${row.selected?.supplier.supplier_id === invite.supplier_id ? 'bg-emerald-50' : ''}`, children: offer ? (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("label", { className: "flex items-center gap-2 font-semibold", children: [(0, jsx_runtime_1.jsx)("input", { type: "checkbox", "aria-label": `Selecionar ${invite.supplier_name} para ${row.item.description}`, checked: row.selected?.supplier.supplier_id === invite.supplier_id, disabled: !offer.selectable, onChange: event => { setItem(row.item.id, { supplierId: event.target.checked ? invite.supplier_id : null }, true); if (!isExpanded)
                                                    onToggle(); } }), money.format(offer.unitPrice)] }), (0, jsx_runtime_1.jsxs)("span", { className: "mt-1 block text-slate-600", children: ["Pagamento: ", offer.paymentDays ?? '—', " dias \u00B7 Entrega: ", offer.deliveryDays ?? '—', " dias"] }), (0, jsx_runtime_1.jsxs)("span", { className: "mt-1 block text-slate-600", children: ["Estoque: ", offer.available, " \u00B7 m\u00FAltiplo ", offer.multiple] }), (0, jsx_runtime_1.jsx)("span", { className: `block ${offer.shortage > 0 ? 'text-amber-800' : 'text-emerald-800'}`, children: offer.shortage > 0 ? `Atende parcialmente: ${offer.supplied} de ${original} · faltam ${offer.shortage}` : 'Atende todas as lojas' }), !offer.selectable && (0, jsx_runtime_1.jsx)("span", { className: "block text-red-700", children: "Estoque menor que o m\u00FAltiplo" }), offer.difference === null ? (0, jsx_runtime_1.jsx)("span", { className: "mt-1 block text-slate-500", children: row.reference === null ? 'Sem comparação com histórico' : 'Sem comparação: confirme a embalagem' }) : (0, jsx_runtime_1.jsxs)("span", { className: `mt-1 block font-semibold ${offer.difference > 0 ? 'text-red-700' : offer.difference < 0 ? 'text-emerald-700' : 'text-slate-600'}`, children: [offer.difference > 0 ? 'Mais caro' : offer.difference < 0 ? 'Economia' : 'Mesmo custo', " \u00B7 ", offer.difference > 0 ? '+' : '', money.format(offer.difference), " (", offer.differencePercent > 0 ? '+' : '', offer.differencePercent.toLocaleString('pt-BR', { maximumFractionDigits: 2 }), "%)"] }), offer.note && (0, jsx_runtime_1.jsx)("span", { className: "mt-1 block break-words text-slate-600", children: offer.note })] }) : invite.unavailable.has(row.item.id) ? 'Sem estoque' : 'Sem preço' }, invite.supplier_id);
                    }), (0, jsx_runtime_1.jsxs)("td", { className: cell, children: [(0, jsx_runtime_1.jsx)("strong", { children: row.selected?.supplier.supplier_name ?? 'Nenhuma condição selecionada' }), row.selected && (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("span", { className: `mt-1 block ${row.winner ? 'text-emerald-800' : 'text-amber-800'}`, children: row.winner ? `${row.quantity} aprovados` : 'Distribuição pendente' }), (0, jsx_runtime_1.jsxs)("span", { className: "block text-slate-600", children: ["Faltam ", row.unfilled, " para a demanda original"] })] }), decision.supplierId && (0, jsx_runtime_1.jsx)("button", { type: "button", className: `${button} mt-2`, "aria-label": `Limpar seleção: ${row.item.description}`, onClick: () => setItem(row.item.id, { supplierId: null }, true), children: "Limpar sele\u00E7\u00E3o" })] })] }), isExpanded && (0, jsx_runtime_1.jsx)("tr", { children: (0, jsx_runtime_1.jsx)("td", { colSpan: respondents.length + 3, className: `${cell} bg-slate-50`, children: (0, jsx_runtime_1.jsxs)("div", { className: "flex max-w-[min(60rem,80vw)] flex-wrap items-start gap-4 py-2", children: [(0, jsx_runtime_1.jsxs)("div", { className: "grid gap-1", children: [(0, jsx_runtime_1.jsx)("strong", { children: "Distribui\u00E7\u00E3o por loja" }), row.selected && (0, jsx_runtime_1.jsxs)("p", { className: row.quantity > row.selected.available ? 'text-red-700' : 'text-slate-600', children: ["Demanda: ", original, " \u00B7 Estoque: ", row.selected.available, " \u00B7 Aprovado: ", row.quantity, " \u00B7 Limite pelo m\u00FAltiplo: ", row.selected.maximumQuantity] }), row.branches.map(branch => (0, jsx_runtime_1.jsxs)("label", { className: "flex flex-wrap items-center gap-2", children: [(0, jsx_runtime_1.jsxs)("span", { children: [branch.branchCnpj, " \u00B7 original: ", branch.quantity] }), (0, jsx_runtime_1.jsx)("input", { "aria-label": `Quantidade para ${branch.branchCnpj}: ${row.item.description}`, className: `${control} w-20`, type: "number", min: 0, max: row.selected?.maximumQuantity ?? 9999999, step: 1, value: branch.finalQuantity, onChange: event => {
                                                    const value = event.currentTarget.valueAsNumber;
                                                    if (Number.isSafeInteger(value) && value >= 0 && value <= 9999999)
                                                        setItem(row.item.id, { quantities: { ...decision.quantities, [branch.branchCnpj]: value } }, true);
                                                } })] }, branch.branchCnpj))] }), (0, jsx_runtime_1.jsxs)("div", { className: "grid flex-1 gap-2", children: [(0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1", children: ["Motivo da altera\u00E7\u00E3o de fornecedor ou quantidade", (0, jsx_runtime_1.jsx)("input", { className: control, maxLength: 500, value: decision.reason ?? '', onChange: event => setItem(row.item.id, { reason: event.target.value }) })] }), needsApproval && (0, jsx_runtime_1.jsxs)("label", { className: "grid gap-1", children: ["Motivo para autorizar esta compra", (0, jsx_runtime_1.jsx)("input", { className: control, maxLength: 500, value: decision.approvalBasis === row.approvalBasis ? decision.approval ?? '' : '', onChange: event => setItem(row.item.id, { approval: event.target.value, approvalBasis: row.approvalBasis }) })] }), row.reasons.map(reason => (0, jsx_runtime_1.jsx)("p", { className: "text-amber-900", children: reason }, reason))] })] }) }) })] });
}
