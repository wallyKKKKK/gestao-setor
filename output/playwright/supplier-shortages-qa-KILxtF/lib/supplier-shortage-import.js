"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeShortageHeader = void 0;
exports.detectShortageColumns = detectShortageColumns;
exports.analyzeShortageImport = analyzeShortageImport;
const normalizeShortageHeader = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
exports.normalizeShortageHeader = normalizeShortageHeader;
function detectShortageColumns(rows) {
    for (let index = 0; index < Math.min(rows.length, 30); index++) {
        const headers = rows[index].map(exports.normalizeShortageHeader);
        const ean = headers.findIndex(value => /^(cod de barras|codigo de barras|cod barras|ean|barras)$/.test(value));
        const name = headers.findIndex(value => /^(embalagem|produto|descricao|descricao do produto)$/.test(value));
        const quantity = headers.findIndex(value => /^(qtd|qtde|quantidade|qtd pedida|quantidade pedida)$/.test(value));
        const code = headers.findIndex(value => /^(codigo|cod produto|codigo produto|codigo erp)$/.test(value));
        if (name < 0 || quantity < 0)
            continue;
        const candidates = headers.flatMap((value, column) => value && ![ean, name, quantity, code].includes(column) &&
            !/^(un neg|apelido|loja|total|tt |soma |rotulos|preco|custo|valor|venda)/.test(value) ? [column] : []);
        const response = candidates.find(column => rows.slice(index + 1).some(row => responseKind(row[column]) === 'shortage')) ??
            candidates.find(column => /^(resposta|retorno|disponibilidade|status)( |$)/.test(headers[column])) ?? candidates[0] ?? -1;
        return { headerRow: index, columns: { ean, name, quantity, response, code }, headers: rows[index].map(value => String(value ?? '')) };
    }
    return null;
}
function importedQuantity(value) {
    if (typeof value === 'string') {
        const text = value.trim();
        value = /^\d{1,3}(\.\d{3})*,\d+$/.test(text) ? text.replace(/\./g, '').replace(',', '.') : text.replace(',', '.');
    }
    const quantity = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
    return Number.isInteger(quantity) && quantity > 0 && quantity <= 2147483647 ? quantity : null;
}
function responseKind(value) {
    const text = (0, exports.normalizeShortageHeader)(value);
    if (/^(sem estoque|sem estoque no fornecedor|falta|em falta|ruptura|indisponivel|nao atendido|nao disponivel|sem produto|nao tem|nao temos)$/.test(text))
        return 'shortage';
    const price = typeof value === 'number' ? value : Number(String(value ?? '').replace(/R\$|\s/g, '').replace(',', '.'));
    return Number.isFinite(price) && price > 0 ? 'price' : 'review';
}
function analyzeShortageImport(data, headerRow, columns) {
    const groups = new Map();
    const issues = [];
    let read = 0;
    let priced = 0;
    for (let index = headerRow + 1; index < data.length; index++) {
        const row = data[index];
        if (!row.some(value => value !== '' && value != null))
            continue;
        const name = String(row[columns.name] ?? '').trim();
        const rawEan = row[columns.ean];
        const ean = typeof rawEan === 'number' && Number.isSafeInteger(rawEan) ? String(rawEan) : String(rawEan ?? '').trim();
        const code = String(row[columns.code] ?? '').trim();
        const quantity = importedQuantity(row[columns.quantity]);
        read++;
        if (!name || name.length > 300 || quantity === null) {
            issues.push({ row: index + 1, product: name, reason: !name ? 'Produto sem descrição' : name.length > 300 ? 'Descrição muito longa' : 'Quantidade inválida' });
            continue;
        }
        const kind = responseKind(row[columns.response]);
        if (kind === 'price') {
            priced++;
            continue;
        }
        const validEan = /^\d{8,14}$/.test(ean);
        const key = validEan ? `${ean}:${kind}` : `row:${index}`;
        const existing = groups.get(key);
        if (existing) {
            const sum = Number(existing.requested) + quantity;
            if (sum > 2147483647) {
                issues.push({ row: index + 1, product: name, reason: 'Soma das quantidades excede o limite' });
                continue;
            }
            existing.requested = String(sum);
            existing.sourceRows.push(index + 1);
        }
        else {
            groups.set(key, {
                key, ean: validEan ? ean : '', code, name, requested: String(quantity), confirmed: kind === 'shortage' ? '0' : '',
                reason: kind === 'shortage' ? 'Sem estoque' : String(row[columns.response] ?? '').slice(0, 500),
                included: kind === 'shortage' && validEan, uncertain: kind === 'review' || !validEan, sourceRows: [index + 1],
            });
        }
    }
    return { rows: [...groups.values()], issues, read, priced };
}
