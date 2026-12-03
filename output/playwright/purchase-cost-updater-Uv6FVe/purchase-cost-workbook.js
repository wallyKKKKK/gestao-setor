"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readCostWorkbook = readCostWorkbook;
exports.orderCostItems = orderCostItems;
exports.columnLabel = columnLabel;
exports.exportFilledCostWorkbook = exportFilledCostWorkbook;
const XLSX = require("xlsx");
const fflate_1 = require("fflate");
const purchase_cost_fill_1 = require("./purchase-cost-fill");
const MAX_UNCOMPRESSED = 80 * 1024 * 1024;
function unpack(bytes) {
    let size = 0;
    return (0, fflate_1.unzipSync)(bytes, { filter: entry => {
            size += entry.originalSize;
            if (size > MAX_UNCOMPRESSED)
                throw new Error('O conteúdo da planilha excede 80 MB. Use um arquivo menor.');
            return true;
        } });
}
function readCostWorkbook(name, bytes) {
    if (!name.toLowerCase().endsWith('.xlsx'))
        throw new Error('Nesta versão, use planilhas .xlsx.');
    if (bytes.length > 15 * 1024 * 1024)
        throw new Error('Use uma planilha com até 15 MB.');
    const entries = unpack(bytes);
    if (!entries['xl/workbook.xml'])
        throw new Error('Arquivo XLSX inválido ou protegido por senha.');
    const book = XLSX.read(bytes, { type: 'array', cellDates: false, cellStyles: true, sheetRows: 50002 });
    const sheets = book.SheetNames.map(sheetName => {
        const sheet = book.Sheets[sheetName];
        const range = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref'] || 'A1');
        if (range.e.r >= 50000 || range.e.c >= 500)
            throw new Error('Use abas com até 50.000 linhas e 500 colunas.');
        if ((range.e.r + 1) * (range.e.c + 1) > 2000000)
            throw new Error('A área da aba excede 2 milhões de células. Remova linhas ou colunas vazias excedentes.');
        return { name: sheetName, rows: XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true, range: 0 }), columns: range.e.c + 1 };
    });
    return { name, bytes, book, sheets, date1904: Boolean(book.Workbook?.WBProps?.date1904) };
}
function orderCostItems(workbook, sheet, productColumn, targetColumn, headerRow) {
    const worksheet = workbook.book.Sheets[sheet.name];
    return sheet.rows.slice(headerRow + 1).flatMap((cells, index) => {
        const product = String(cells[productColumn] ?? '').trim();
        if (!product || /^(TOTAL(?: GERAL)?|SUBTOTAL)$/i.test(product))
            return [];
        const row = headerRow + index + 1;
        const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: targetColumn })];
        return [{ row: row + 1, product, current: cell?.v ?? null, formula: Boolean(cell?.f), merged: (worksheet['!merges'] ?? []).some(merge => row >= merge.s.r && row <= merge.e.r && targetColumn >= merge.s.c && targetColumn <= merge.e.c) }];
    });
}
function columnLabel(sheet, headerRow, column) {
    return `${XLSX.utils.encode_col(column)} — ${String(sheet.rows[headerRow]?.[column] ?? '').trim() || '(sem título)'}`;
}
function xml(bytes) {
    const document = new DOMParser().parseFromString((0, fflate_1.strFromU8)(bytes), 'application/xml');
    if (document.getElementsByTagName('parsererror').length)
        throw new Error('Não foi possível interpretar a estrutura original da planilha.');
    return document;
}
function exportFilledCostWorkbook(workbook, sheetName, targetColumn, results) {
    const sheet = workbook.sheets.find(item => item.name === sheetName);
    if (!sheet || !Number.isInteger(targetColumn) || targetColumn < 0 || targetColumn >= sheet.columns)
        throw new Error('Destino de preenchimento inválido.');
    const entries = unpack(workbook.bytes);
    const manifest = xml(entries['xl/workbook.xml']);
    const relations = xml(entries['xl/_rels/workbook.xml.rels']);
    const sheetNode = [...manifest.getElementsByTagNameNS('*', 'sheet')].find(node => node.getAttribute('name') === sheetName);
    const id = sheetNode?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const relation = [...relations.getElementsByTagNameNS('*', 'Relationship')].find(node => node.getAttribute('Id') === id);
    if (!relation || relation.getAttribute('TargetMode') === 'External')
        throw new Error('Aba de destino não encontrada no arquivo original.');
    const sheetPath = new URL(relation.getAttribute('Target'), 'https://xlsx.local/xl/workbook.xml').pathname.slice(1);
    if (!sheetPath.startsWith('xl/worksheets/') || !entries[sheetPath])
        throw new Error('Aba de destino inválida.');
    const document = xml(entries[sheetPath]);
    const namespace = document.documentElement.namespaceURI;
    const rowNodes = new Map([...document.getElementsByTagNameNS('*', 'row')].map(row => [Number(row.getAttribute('r')), row]));
    const styles = entries['xl/styles.xml'] ? xml(entries['xl/styles.xml']) : null;
    const cellFormats = styles?.getElementsByTagNameNS('*', 'cellXfs')[0];
    const originalFormats = cellFormats ? [...cellFormats.children] : [];
    const moneyFormats = new Map();
    const columnStyle = [...document.getElementsByTagNameNS('*', 'col')].find(col => targetColumn + 1 >= Number(col.getAttribute('min')) && targetColumn + 1 <= Number(col.getAttribute('max')))?.getAttribute('style');
    for (const result of results.filter(row => row.status === 'ready')) {
        const cost = result.cost === null ? null : (0, purchase_cost_fill_1.roundCostToCents)(result.cost);
        if (cost === null || result.formula || result.merged)
            throw new Error('Há um preenchimento inválido na prévia.');
        const row = rowNodes.get(result.row);
        if (!row)
            throw new Error(`Linha ${result.row} não encontrada no arquivo original.`);
        const address = XLSX.utils.encode_cell({ r: result.row - 1, c: targetColumn });
        const cells = [...row.getElementsByTagNameNS('*', 'c')];
        let cell = cells.find(node => node.getAttribute('r') === address);
        if (cell?.getElementsByTagNameNS('*', 'f').length)
            throw new Error(`A célula ${address} contém uma fórmula e não pode ser substituída.`);
        if (!cell) {
            cell = document.createElementNS(namespace, 'c');
            cell.setAttribute('r', address);
            row.insertBefore(cell, cells.find(node => XLSX.utils.decode_cell(node.getAttribute('r')).c > targetColumn) ?? null);
        }
        cell.removeAttribute('t');
        if (!styles || !cellFormats)
            throw new Error('A planilha não contém estilos válidos para formatar os custos em centavos.');
        const baseStyle = Number(cell.getAttribute('s') ?? row.getAttribute('s') ?? columnStyle ?? 0);
        const original = originalFormats[baseStyle];
        if (!original)
            throw new Error('O estilo original da célula de custo é inválido.');
        let moneyStyle = moneyFormats.get(baseStyle);
        if (moneyStyle === undefined) {
            const clone = original.cloneNode(true);
            clone.setAttribute('numFmtId', '4');
            clone.setAttribute('applyNumberFormat', '1');
            moneyStyle = cellFormats.children.length;
            cellFormats.append(clone);
            cellFormats.setAttribute('count', String(cellFormats.children.length));
            moneyFormats.set(baseStyle, moneyStyle);
        }
        cell.setAttribute('s', String(moneyStyle));
        for (const child of [...cell.children])
            if (['v', 'is'].includes(child.localName))
                cell.removeChild(child);
        const value = document.createElementNS(namespace, 'v');
        value.textContent = cost.toFixed(2);
        cell.append(value);
    }
    let calc = manifest.getElementsByTagNameNS('*', 'calcPr')[0];
    if (!calc) {
        calc = manifest.createElementNS(manifest.documentElement.namespaceURI, 'calcPr');
        manifest.documentElement.append(calc);
    }
    calc.setAttribute('calcMode', 'auto');
    calc.setAttribute('fullCalcOnLoad', '1');
    calc.setAttribute('forceFullCalc', '1');
    const serializer = new XMLSerializer();
    entries[sheetPath] = (0, fflate_1.strToU8)(serializer.serializeToString(document));
    entries['xl/workbook.xml'] = (0, fflate_1.strToU8)(serializer.serializeToString(manifest));
    if (styles && moneyFormats.size)
        entries['xl/styles.xml'] = (0, fflate_1.strToU8)(serializer.serializeToString(styles));
    return (0, fflate_1.zipSync)(entries, { level: 6 });
}
