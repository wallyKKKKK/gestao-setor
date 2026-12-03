'use client';
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useColumnSort = useColumnSort;
exports.columnSortDescription = columnSortDescription;
exports.columnSortHeaderProps = columnSortHeaderProps;
exports.TableSortIndicator = TableSortIndicator;
exports.SortableTableHeader = SortableTableHeader;
exports.SortableGridHeader = SortableGridHeader;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
const lucide_react_1 = require("lucide-react");
const reallocation_table_sort_1 = require("@/lib/reallocation-table-sort");
function useColumnSort() {
    const [rules, setRules] = (0, react_1.useState)([]);
    return {
        rules,
        toggle: (column, direction) => setRules(current => (0, reallocation_table_sort_1.nextReallocationSort)(current, column, direction)),
        clear: () => setRules([]),
        sortRows: (rows, getValue) => (0, reallocation_table_sort_1.sortReallocationRows)(rows, rules, (row, column) => getValue(row, column) ?? ''),
        sortRowsBy: (rows, values) => rules.length ? (0, reallocation_table_sort_1.sortReallocationRows)(rows.map(row => ({ row, values: values(row) })), rules, (entry, column) => entry.values[column] ?? '').map(entry => entry.row) : rows,
    };
}
function columnSortDescription(sort, column) {
    const index = sort.rules.findIndex(rule => rule.key === column);
    return index < 0 ? '' : `Prioridade ${index + 1}: ordem ${sort.rules[index].direction === 'asc' ? 'crescente' : 'decrescente'}.`;
}
function columnSortHeaderProps(sort, column) {
    const primary = sort.rules[0];
    return {
        scope: 'col',
        tabIndex: 0,
        'aria-sort': primary?.key === column ? primary.direction === 'asc' ? 'ascending' : 'descending' : undefined,
        title: `${columnSortDescription(sort, column)} Duplo clique para ordenar. Esc para limpar.`.trim(),
        onDoubleClick: () => sort.toggle(column),
        onKeyDown: event => {
            if (event.target !== event.currentTarget)
                return;
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                sort.toggle(column);
            }
            else if (event.key === 'Escape' && sort.rules.length) {
                event.preventDefault();
                event.stopPropagation();
                sort.clear();
            }
        },
    };
}
function TableSortIndicator({ sort, column }) {
    const index = sort.rules.findIndex(rule => rule.key === column);
    if (index < 0)
        return null;
    const Arrow = sort.rules[index].direction === 'asc' ? lucide_react_1.ArrowUp : lucide_react_1.ArrowDown;
    return (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsxs)("span", { "aria-hidden": "true", className: "ml-1 inline-flex items-center gap-0.5 align-middle tabular-nums text-blue-700", children: [(0, jsx_runtime_1.jsx)(Arrow, { size: 11 }), (0, jsx_runtime_1.jsx)("span", { children: index + 1 })] }), (0, jsx_runtime_1.jsx)("span", { className: "sr-only", children: columnSortDescription(sort, column) })] });
}
function SortableTableHeader({ sort, column, children, className, ...rest }) {
    return (0, jsx_runtime_1.jsxs)("th", { ...rest, ...columnSortHeaderProps(sort, column), className: `select-none ${className ?? ''}`, children: [children ?? column, (0, jsx_runtime_1.jsx)(TableSortIndicator, { sort: sort, column: column })] });
}
function SortableGridHeader({ sort, column, label, className }) {
    const description = columnSortDescription(sort, column);
    return (0, jsx_runtime_1.jsxs)("button", { type: "button", className: className, title: `${description} Duplo clique para ordenar. Esc para limpar.`.trim(), "aria-label": `${label}${description ? `. ${description}` : ''}`, onDoubleClick: () => sort.toggle(column), onClick: event => { if (event.detail === 0)
            sort.toggle(column); }, onKeyDown: event => {
            if (event.key !== 'Escape' || !sort.rules.length)
                return;
            event.preventDefault();
            event.stopPropagation();
            sort.clear();
        }, children: [(0, jsx_runtime_1.jsx)("span", { className: "truncate", children: label }), (0, jsx_runtime_1.jsx)(TableSortIndicator, { sort: sort, column: column })] });
}
