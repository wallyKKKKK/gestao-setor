"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readCostWorkbook = readCostWorkbook;
exports.orderCostItems = orderCostItems;
exports.columnLabel = columnLabel;
exports.exportFilledCostWorkbook = exportFilledCostWorkbook;
const XLSX = require("xlsx");
const fflate_1 = require("fflate");
const purchase_cost_fill_1 = require("./purchase-cost-fill");
const purchase_cost_quotation_1 = require("./purchase-cost-quotation");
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
function exportFilledCostWorkbook(workbook, sheetName, targetColumn, results, quotation) {
    const sheet = workbook.sheets.find(item => item.name === sheetName);
    if (!sheet || !Number.isInteger(targetColumn) || targetColumn < 0 || targetColumn >= sheet.columns)
        throw new Error('Destino de preenchimento inválido.');
    if (quotation && (!Number.isInteger(quotation.headerRow) || quotation.headerRow < 0 || quotation.headerRow >= sheet.rows.length ||
        ![quotation.quantityColumn, quotation.supplierColumn].every(column => Number.isInteger(column) && column >= 0 && column < sheet.columns && column !== targetColumn) || quotation.quantityColumn === quotation.supplierColumn || sheet.columns + 3 > 500))
        throw new Error('Escolha colunas diferentes e válidas para quantidade, custo recente e preço do fornecedor.');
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
    const moneyStyleFor = (baseStyle, format = 4) => {
        if (!styles || !cellFormats)
            throw new Error('A planilha não contém estilos válidos para formatar os custos em centavos.');
        const original = originalFormats[baseStyle];
        if (!original)
            throw new Error('O estilo original da célula de custo é inválido.');
        const key = `${baseStyle}:${format}`;
        let index = moneyFormats.get(key);
        if (index === undefined) {
            const clone = original.cloneNode(true);
            clone.setAttribute('numFmtId', String(format));
            clone.setAttribute('applyNumberFormat', '1');
            index = cellFormats.children.length;
            cellFormats.append(clone);
            cellFormats.setAttribute('count', String(cellFormats.children.length));
            moneyFormats.set(key, index);
        }
        return index;
    };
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
        const baseStyle = Number(cell.getAttribute('s') ?? row.getAttribute('s') ?? columnStyle ?? 0);
        cell.setAttribute('s', String(moneyStyleFor(baseStyle)));
        for (const child of [...cell.children])
            if (['v', 'is'].includes(child.localName))
                cell.removeChild(child);
        const value = document.createElementNS(namespace, 'v');
        value.textContent = cost.toFixed(2);
        cell.append(value);
    }
    if (quotation) {
        if (!styles)
            throw new Error('Estilos da planilha não encontrados.');
        let formats = styles.getElementsByTagNameNS('*', 'numFmts')[0];
        if (!formats) {
            formats = styles.createElementNS(styles.documentElement.namespaceURI, 'numFmts');
            styles.documentElement.insertBefore(formats, styles.documentElement.firstChild);
        }
        const addFormat = (code) => {
            const id = Math.max(163, ...[...formats.children].map(node => Number(node.getAttribute('numFmtId')))) + 1;
            const format = styles.createElementNS(styles.documentElement.namespaceURI, 'numFmt');
            format.setAttribute('numFmtId', String(id));
            format.setAttribute('formatCode', code);
            formats.append(format);
            formats.setAttribute('count', String(formats.children.length));
            return id;
        };
        const totalStyle = moneyStyleFor(0, addFormat('"R$" #,##0.00'));
        const differenceStyle = moneyStyleFor(0, addFormat('[Red]"R$" #,##0.00;[Green]-"R$" #,##0.00;"R$" 0.00'));
        const header = rowNodes.get(quotation.headerRow + 1);
        if (!header)
            throw new Error('Cabeçalho do pedido não encontrado.');
        let columnWidths = document.getElementsByTagNameNS('*', 'cols')[0];
        if (!columnWidths) {
            columnWidths = document.createElementNS(namespace, 'cols');
            document.documentElement.insertBefore(columnWidths, document.getElementsByTagNameNS('*', 'sheetData')[0]);
        }
        for (let index = sheet.columns + 1; index <= sheet.columns + 3; index++) {
            if ([...columnWidths.children].some(col => index >= Number(col.getAttribute('min')) && index <= Number(col.getAttribute('max'))))
                continue;
            const col = document.createElementNS(namespace, 'col');
            col.setAttribute('min', String(index));
            col.setAttribute('max', String(index));
            col.setAttribute('width', '25');
            col.setAttribute('customWidth', '1');
            columnWidths.append(col);
        }
        const headerStyle = header.getElementsByTagNameNS('*', 'c')[0]?.getAttribute('s');
        const names = new Set((sheet.rows[quotation.headerRow] ?? []).map(value => String(value ?? '').toLocaleLowerCase('pt-BR')));
        for (const [offset, title] of ['Total custo recente', 'Total fornecedor', 'Diferença / economia'].entries()) {
            let name = title;
            let suffix = 2;
            while (names.has(name.toLocaleLowerCase('pt-BR')))
                name = `${title} (${suffix++})`;
            names.add(name.toLocaleLowerCase('pt-BR'));
            const cell = document.createElementNS(namespace, 'c');
            cell.setAttribute('r', XLSX.utils.encode_cell({ r: quotation.headerRow, c: sheet.columns + offset }));
            cell.setAttribute('t', 'inlineStr');
            if (headerStyle)
                cell.setAttribute('s', headerStyle);
            const inline = document.createElementNS(namespace, 'is'), text = document.createElementNS(namespace, 't');
            text.textContent = name;
            inline.append(text);
            cell.append(inline);
            header.append(cell);
        }
        for (const result of results) {
            if (result.row <= quotation.headerRow + 1 || !['ready', 'kept'].includes(result.status))
                continue;
            const row = rowNodes.get(result.row);
            if (!row)
                continue;
            const values = (0, purchase_cost_quotation_1.costQuotationValues)(result, sheet.rows[result.row - 1] ?? [], quotation);
            const address = (column) => XLSX.utils.encode_cell({ r: result.row - 1, c: column });
            const cost = address(targetColumn), quantity = address(quotation.quantityColumn), supplier = address(quotation.supplierColumn);
            const check = `AND(ISNUMBER(${cost}),${cost}>0,ISNUMBER(${quantity}),${quantity}>0,ISNUMBER(${supplier}),${supplier}>0)`;
            const costTotal = address(sheet.columns), supplierTotal = address(sheet.columns + 1);
            const formulas = [`IFERROR(IF(${check},ROUND(${cost}*${quantity},2),""),"")`, `IFERROR(IF(${check},ROUND(${supplier}*${quantity},2),""),"")`, `IFERROR(IF(AND(ISNUMBER(${costTotal}),ISNUMBER(${supplierTotal})),ROUND(${supplierTotal}-${costTotal},2),""),"")`];
            for (const [offset, cached] of [values.costTotal, values.supplierTotal, values.difference].entries()) {
                const cell = document.createElementNS(namespace, 'c');
                cell.setAttribute('r', address(sheet.columns + offset));
                cell.setAttribute('s', String(offset === 2 ? differenceStyle : totalStyle));
                if (cached === null)
                    cell.setAttribute('t', 'str');
                const formula = document.createElementNS(namespace, 'f');
                formula.textContent = formulas[offset];
                cell.append(formula);
                const value = document.createElementNS(namespace, 'v');
                value.textContent = cached === null ? '' : cached.toFixed(2);
                cell.append(value);
                row.append(cell);
            }
        }
        let dimension = document.getElementsByTagNameNS('*', 'dimension')[0];
        if (!dimension) {
            dimension = document.createElementNS(namespace, 'dimension');
            const properties = document.getElementsByTagNameNS('*', 'sheetPr')[0];
            document.documentElement.insertBefore(dimension, properties ? properties.nextSibling : document.documentElement.firstChild);
        }
        const range = XLSX.utils.decode_range(workbook.book.Sheets[sheetName]['!ref'] || 'A1');
        range.e.c = sheet.columns + 2;
        dimension.setAttribute('ref', XLSX.utils.encode_range(range));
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
