"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emptySettlement = void 0;
exports.groupQuotationOrderByBranch = groupQuotationOrderByBranch;
exports.normalizeSettlement = normalizeSettlement;
exports.assessQuotation = assessQuotation;
exports.emptySettlement = { items: {}, minimumApprovals: {} };
function groupQuotationOrderByBranch(order, branchNames) {
    const branches = new Map();
    for (const line of order.lines) {
        const cnpj = line.branchCnpj.replace(/\D/g, '') || line.branchCnpj;
        const branch = branches.get(cnpj) ?? { cnpj, name: branchNames.get(cnpj) || cnpj, totalCents: 0, lines: [] };
        branch.totalCents += line.totalCents;
        branch.lines.push(line);
        branches.set(cnpj, branch);
    }
    return [...branches.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }) || a.cnpj.localeCompare(b.cnpj));
}
const asObject = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Dados de apuração inválidos.');
    return value;
};
const reason = (value) => {
    if (typeof value !== 'string' || value.length > 500)
        throw new Error('O motivo deve ter até 500 caracteres.');
    return value.trim();
};
const validInt = (value, min, max) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
const lineTotalCents = (price, quantity) => Number((BigInt(Math.round(price * 10000)) * BigInt(quantity) + BigInt(50)) / BigInt(100));
function normalizeSettlement(input, round, invites) {
    const body = asObject(input);
    const branches = new Map();
    for (const row of round.buyer_items) {
        const list = branches.get(row.itemId) ?? new Set();
        list.add(row.branchCnpj);
        branches.set(row.itemId, list);
    }
    const suppliers = new Set(invites.filter(invite => invite.submitted_at && invite.proposal).map(invite => invite.supplier_id));
    const items = Object.fromEntries(Object.entries(asObject(body.items)).map(([id, value]) => {
        const allowed = branches.get(id);
        if (!allowed)
            throw new Error('Item não pertence à cotação.');
        const input = asObject(value);
        const decision = {};
        if (input.supplierId !== undefined) {
            if (input.supplierId !== null && (typeof input.supplierId !== 'string' || !suppliers.has(input.supplierId)))
                throw new Error('Fornecedor sem resposta nesta cotação.');
            decision.supplierId = input.supplierId;
        }
        if (input.quantities !== undefined) {
            decision.quantities = Object.fromEntries(Object.entries(asObject(input.quantities)).map(([branch, quantity]) => {
                if (!allowed.has(branch) || !validInt(quantity, 0, 9999999))
                    throw new Error('Informe quantidades inteiras válidas para as lojas do item.');
                return [branch, quantity];
            }));
        }
        if (input.unitsPerPackage !== undefined) {
            if (!validInt(input.unitsPerPackage, 1, 999999))
                throw new Error('Informe a quantidade de unidades por embalagem.');
            decision.unitsPerPackage = input.unitsPerPackage;
        }
        if (input.reason !== undefined)
            decision.reason = reason(input.reason);
        if (input.approval !== undefined)
            decision.approval = reason(input.approval);
        if (input.approvalBasis !== undefined)
            decision.approvalBasis = reason(input.approvalBasis);
        return [id, decision];
    }));
    const minimumApprovals = Object.fromEntries(Object.entries(asObject(body.minimumApprovals)).map(([id, value]) => {
        if (!suppliers.has(id))
            throw new Error('Fornecedor inválido para liberação de mínimo.');
        const approval = asObject(value);
        if (!validInt(approval.totalCents, 0, Number.MAX_SAFE_INTEGER))
            throw new Error('Total inválido para liberação de mínimo.');
        return [id, { reason: reason(approval.reason), totalCents: approval.totalCents }];
    }));
    return { items, minimumApprovals };
}
function assessQuotation(round, invites, decisions) {
    const linesByItem = new Map();
    for (const row of round.buyer_items) {
        const list = linesByItem.get(row.itemId) ?? [];
        list.push(row);
        linesByItem.set(row.itemId, list);
    }
    const supplierOffers = new Map();
    for (const invite of invites) {
        if (!invite.submitted_at || !invite.proposal || invite.revoked_at)
            continue;
        const { paymentDays, deliveryDays } = invite.proposal;
        for (const offer of invite.proposal.offers) {
            if (!offer.unitPrice || !offer.available || !offer.multiple)
                continue;
            const group = supplierOffers.get(offer.itemId) ?? [];
            group.push({ supplier: invite, unitPrice: offer.unitPrice, available: offer.available, multiple: offer.multiple, paymentDays, deliveryDays, note: offer.note ?? '' });
            supplierOffers.set(offer.itemId, group);
        }
    }
    const orders = new Map();
    const blockers = [];
    const rows = round.supplier_items.map(item => {
        const decision = decisions.items[item.id] ?? {};
        const branches = (linesByItem.get(item.id) ?? []).map(row => ({ ...row, finalQuantity: decision.quantities?.[row.branchCnpj] ?? row.quantity }));
        const quantity = branches.reduce((sum, row) => sum + row.finalQuantity, 0);
        const requestedQuantity = branches.reduce((sum, row) => sum + row.quantity, 0);
        const validQuantities = branches.every(row => validInt(row.finalQuantity, 0, 9999999));
        const quotes = (supplierOffers.get(item.id) ?? []).sort((a, b) => a.unitPrice - b.unitPrice || (b.paymentDays ?? -1) - (a.paymentDays ?? -1)
            || (a.deliveryDays ?? Infinity) - (b.deliveryDays ?? Infinity) || a.supplier.supplier_id.localeCompare(b.supplier.supplier_id));
        const costs = [...new Set(branches.flatMap(row => row.cost && Number.isFinite(row.cost.unitCost) && row.cost.unitCost > 0 ? [row.cost.unitCost] : []))];
        const reference = costs.length === 1 ? costs[0] : null;
        const unitFactor = decision.unitsPerPackage ?? null;
        const referenceAmount = reference && unitFactor ? reference * unitFactor : null;
        const referencePerPackage = referenceAmount !== null && Number.isFinite(referenceAmount) ? referenceAmount : null;
        const options = quotes.map(quote => {
            const difference = referencePerPackage === null ? null : (Math.round(quote.unitPrice * 10000) - Math.round(referencePerPackage * 10000)) / 10000;
            return { ...quote, eligible: validQuantities && quantity > 0 && quantity <= quote.available && quantity % quote.multiple === 0,
                selectable: quote.available >= quote.multiple,
                supplied: Math.min(requestedQuantity, Math.floor(quote.available / quote.multiple) * quote.multiple), shortage: Math.max(0, requestedQuantity - Math.floor(quote.available / quote.multiple) * quote.multiple),
                maximumQuantity: Math.floor(quote.available / quote.multiple) * quote.multiple,
                difference, differencePercent: difference !== null && referencePerPackage ? difference / referencePerPackage * 100 : null,
            };
        });
        const suggested = options.find(option => option.eligible);
        const selected = options.find(option => option.supplier.supplier_id === decision.supplierId);
        const winner = selected?.eligible ? selected : undefined;
        const difference = selected?.difference ?? null;
        const tag = !selected ? 'Sem compra' : !winner ? 'Distribuir estoque' : difference === null ? (reference ? 'Confirmar embalagem' : 'Sem referência') : difference > 0 ? 'Não comprar' : 'Comprar';
        const approvalBasis = winner ? JSON.stringify([winner.supplier.supplier_id, winner.unitPrice, unitFactor, quantity]) : '';
        const reasons = [];
        if (!validQuantities)
            reasons.push('Quantidade por loja precisa ser inteira e estar dentro do limite.');
        if (decision.supplierId && !selected)
            reasons.push('A condição selecionada não está mais disponível; escolha outro fornecedor.');
        if (selected && quantity > selected.available)
            reasons.push(`Distribua no máximo ${selected.maximumQuantity} entre as lojas. O fornecedor tem ${selected.available} e foram aprovados ${quantity}.`);
        if (selected && (quantity <= 0 || quantity % selected.multiple !== 0))
            reasons.push(`A quantidade aprovada deve ser positiva e respeitar o múltiplo ${selected.multiple}.`);
        const adjusted = branches.some(row => row.quantity !== row.finalQuantity);
        const reassigned = decision.supplierId !== undefined && decision.supplierId !== (suggested?.supplier.supplier_id ?? null);
        if ((adjusted || reassigned) && !decision.reason?.trim())
            reasons.push('Informe o motivo do ajuste de quantidade ou fornecedor.');
        if (winner && tag === 'Confirmar embalagem')
            reasons.push('Confirme as unidades por embalagem para comparar o custo.');
        if (winner && (tag === 'Não comprar' || tag === 'Sem referência') && (!decision.approval?.trim() || decision.approvalBasis !== approvalBasis))
            reasons.push('Registre a autorização da compra.');
        if (reasons.length)
            blockers.push(`${item.description}: ${reasons.join(' ')}`);
        if (winner) {
            const supplierId = winner.supplier.supplier_id;
            const order = orders.get(supplierId) ?? {
                supplierId, supplierName: winner.supplier.supplier_name, minimumCents: Math.round(Number(winner.supplier.minimum_order) * 100),
                totalCents: 0, paymentDays: winner.paymentDays, deliveryDays: winner.deliveryDays, lines: [],
            };
            for (const branch of branches.filter(row => row.finalQuantity > 0)) {
                const totalCents = lineTotalCents(winner.unitPrice, branch.finalQuantity);
                order.totalCents += totalCents;
                order.lines.push({
                    itemId: item.id, code: item.code, ean: item.ean, description: item.description, branchCnpj: branch.branchCnpj,
                    originalQuantity: branch.quantity, quantity: branch.finalQuantity, unitPrice: winner.unitPrice, totalCents,
                    a7Reference: branch.a7Reference, referenceUnitCost: reference, unitsPerPackage: unitFactor,
                });
            }
            orders.set(supplierId, order);
        }
        return { item, branches, quantity, requestedQuantity, unfilled: Math.max(0, requestedQuantity - quantity), options, selected, suggested, winner, reference, referencePerPackage, referenceConflict: costs.length > 1, difference, tag, reasons, approvalBasis };
    });
    const orderList = [...orders.values()];
    if (orderList.some(order => !Number.isSafeInteger(order.totalCents)))
        blockers.push('O total de um pedido excede o limite suportado.');
    const minimums = orderList.filter(order => order.totalCents < order.minimumCents).map(order => {
        const approval = decisions.minimumApprovals[order.supplierId];
        if (!approval?.reason.trim() || approval.totalCents !== order.totalCents)
            blockers.push(`${order.supplierName}: faturamento abaixo do mínimo.`);
        const alternatives = rows.flatMap(({ item, winner, options, branches }) => {
            if (!winner)
                return [];
            const from = winner.supplier.supplier_id;
            const alternative = from === order.supplierId
                ? options.find(option => option.eligible && option.supplier.supplier_id !== from)
                : options.find(option => option.eligible && option.supplier.supplier_id === order.supplierId);
            if (!alternative)
                return [];
            const total = (price) => branches.reduce((sum, row) => sum + lineTotalCents(price, row.finalQuantity), 0);
            return [{ itemId: item.id, description: item.description, from: winner.supplier.supplier_name,
                    to: alternative.supplier.supplier_name, toId: alternative.supplier.supplier_id, deltaCents: total(alternative.unitPrice) - total(winner.unitPrice) }];
        }).sort((a, b) => a.deltaCents - b.deltaCents).slice(0, 5);
        return { ...order, shortfallCents: order.minimumCents - order.totalCents, alternatives };
    });
    return { rows, orders: orderList, minimums, blockers };
}
