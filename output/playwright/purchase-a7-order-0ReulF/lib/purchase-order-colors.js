"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readOrderColors = readOrderColors;
const fflate_1 = require("fflate");
const XLSX = require("xlsx");
function parseXml(bytes) {
    const document = new DOMParser().parseFromString((0, fflate_1.strFromU8)(bytes), 'application/xml');
    if (document.getElementsByTagName('parsererror').length)
        throw new Error('A estrutura de estilos da planilha é inválida. Não foi possível garantir a leitura das cores.');
    return document;
}
const nodes = (root, tag) => [...root.getElementsByTagNameNS('*', tag)];
const children = (root, tag) => root ? [...root.children].filter(node => node.localName === tag) : [];
const BASIC_INDEXED = ['000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF'];
function readOrderColors(workbook, sheetName) {
    const files = (0, fflate_1.unzipSync)(workbook.bytes);
    if (!files['xl/styles.xml'])
        return { marks: [], conditional: false };
    const styles = parseXml(files['xl/styles.xml']);
    const manifest = parseXml(files['xl/workbook.xml']);
    const relationships = parseXml(files['xl/_rels/workbook.xml.rels']);
    const sheet = nodes(manifest, 'sheet').find(node => node.getAttribute('name') === sheetName);
    const id = sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const relation = nodes(relationships, 'Relationship').find(node => node.getAttribute('Id') === id);
    if (!relation || relation.getAttribute('TargetMode') === 'External')
        throw new Error('Aba inválida para analisar cores.');
    const path = new URL(relation.getAttribute('Target'), 'https://xlsx.local/xl/workbook.xml').pathname.slice(1);
    if (!files[path])
        throw new Error('Não foi possível localizar as cores da aba.');
    const document = parseXml(files[path]);
    const fonts = children(nodes(styles, 'fonts')[0], 'font');
    const fills = children(nodes(styles, 'fills')[0], 'fill');
    const formats = children(nodes(styles, 'cellXfs')[0], 'xf');
    const customIndexed = nodes(styles, 'indexedColors')[0];
    const indexed = customIndexed ? children(customIndexed, 'rgbColor').map(node => node.getAttribute('rgb')?.slice(-6) ?? '') : BASIC_INDEXED;
    const theme = files['xl/theme/theme1.xml'] ? parseXml(files['xl/theme/theme1.xml']) : null;
    const scheme = theme ? nodes(theme, 'clrScheme')[0] : null;
    const themeColors = scheme ? [...scheme.children].map(node => {
        const value = node.firstElementChild?.getAttribute('val') ?? '';
        return /^[0-9a-f]{6}$/i.test(value) ? value : node.firstElementChild?.getAttribute('lastClr') ?? '';
    }) : [];
    const orderedTheme = [themeColors[1], themeColors[0], themeColors[3], themeColors[2], ...themeColors.slice(4)];
    function color(node) {
        if (!node || node.getAttribute('auto') === '1')
            return null;
        const index = node.getAttribute('indexed');
        const themeIndex = node.getAttribute('theme');
        let hex = node.getAttribute('rgb')?.slice(-6) ?? (index !== null ? indexed[Number(index)] : themeIndex !== null ? orderedTheme[Number(themeIndex)] : null);
        if (!hex || !/^[0-9a-f]{6}$/i.test(hex))
            return index !== null && Number(index) < 64 ? `Índice ${index}` : themeIndex !== null ? `Tema ${themeIndex}` : null;
        const tint = Number(node.getAttribute('tint') ?? 0);
        if (tint && Number.isFinite(tint))
            hex = hex.match(/../g).map(channel => {
                const value = parseInt(channel, 16);
                return Math.round(Math.max(0, Math.min(255, tint < 0 ? value * (1 + tint) : value * (1 - tint) + 255 * tint))).toString(16).padStart(2, '0');
            }).join('');
        hex = `#${hex.toUpperCase()}`;
        return ['#FFFFFF', '#000000'].includes(hex) ? null : hex;
    }
    const formatColors = formats.map(format => {
        const font = fonts[Number(format.getAttribute('fontId') ?? 0)];
        const fill = fills[Number(format.getAttribute('fillId') ?? 0)];
        const pattern = fill ? nodes(fill, 'patternFill')[0] : undefined;
        return { font: color(font ? nodes(font, 'color')[0] : undefined), fill: pattern?.getAttribute('patternType') === 'solid' ? color(nodes(pattern, 'fgColor')[0]) : null };
    });
    const marks = [];
    const columnStyles = nodes(document, 'col').filter(node => node.hasAttribute('style'));
    for (const cell of nodes(document, 'c')) {
        const address = cell.getAttribute('r');
        if (!address || (!nodes(cell, 'v').length && !nodes(cell, 'is').length))
            continue;
        const position = XLSX.utils.decode_cell(address);
        const inherited = cell.parentElement?.getAttribute('s') ?? columnStyles.find(node => position.c + 1 >= Number(node.getAttribute('min')) && position.c + 1 <= Number(node.getAttribute('max')))?.getAttribute('style');
        const palette = formatColors[Number(cell.getAttribute('s') ?? inherited ?? 0)];
        if (!palette)
            continue;
        for (const kind of ['font', 'fill'])
            if (palette[kind])
                marks.push({ row: position.r + 1, column: position.c, kind, color: palette[kind] });
    }
    return { marks, conditional: nodes(document, 'conditionalFormatting').length > 0 };
}
