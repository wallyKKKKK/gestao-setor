"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readReallocationSort = readReallocationSort;
exports.nextReallocationSort = nextReallocationSort;
exports.sortReallocationRows = sortReallocationRows;
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
function readReallocationSort(stored, validKeys) {
    const rules = [];
    for (const candidate of Array.isArray(stored) ? stored : [stored]) {
        if (!candidate || typeof candidate !== 'object')
            continue;
        const { key, direction } = candidate;
        if (!key || !validKeys.has(key) || rules.some(rule => rule.key === key))
            continue;
        if (direction !== 'asc' && direction !== 'desc')
            continue;
        rules.push({ key, direction });
        if (rules.length === 2)
            break;
    }
    return rules;
}
function nextReallocationSort(current, key, direction) {
    const previous = current.find(rule => rule.key === key);
    const rule = { key, direction: direction ?? (previous?.direction === 'asc' ? 'desc' : 'asc') };
    return previous ? current.map(item => item.key === key ? rule : item) : [...current.slice(0, 1), rule];
}
function sortReallocationRows(rows, rules, getValue) {
    if (!rules.length)
        return rows;
    return [...rows].sort((left, right) => {
        for (const { key, direction } of rules) {
            const a = getValue(left, key);
            const b = getValue(right, key);
            const comparison = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
            if (comparison)
                return direction === 'asc' ? comparison : -comparison;
        }
        return 0;
    });
}
