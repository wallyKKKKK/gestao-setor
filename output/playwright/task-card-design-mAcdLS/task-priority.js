"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TASK_PRIORITY_OPTIONS = exports.DEFAULT_TASK_PRIORITY = void 0;
exports.normalizeTaskPriority = normalizeTaskPriority;
exports.taskPriorityLabel = taskPriorityLabel;
exports.taskPriorityBadgeClassName = taskPriorityBadgeClassName;
exports.compareTaskPriority = compareTaskPriority;
exports.DEFAULT_TASK_PRIORITY = "normal";
exports.TASK_PRIORITY_OPTIONS = [
    {
        value: "alta",
        label: "Alta",
        description: "Mais urgente",
        badgeClassName: "border-red-200 bg-red-50 text-red-700",
        activeClassName: "border-red-500 bg-red-600 text-white shadow-sm",
    },
    {
        value: "normal",
        label: "Normal",
        description: "Padrao",
        badgeClassName: "border-blue-200 bg-blue-50 text-blue-700",
        activeClassName: "border-blue-500 bg-blue-600 text-white shadow-sm",
    },
    {
        value: "baixa",
        label: "Baixa",
        description: "Pode esperar",
        badgeClassName: "border-slate-200 bg-slate-50 text-slate-600",
        activeClassName: "border-slate-700 bg-slate-900 text-white shadow-sm",
    },
];
const PRIORITY_ORDER = {
    alta: 0,
    normal: 1,
    baixa: 2,
};
function normalizeTaskPriority(value) {
    return value === "alta" || value === "baixa" || value === "normal" ? value : exports.DEFAULT_TASK_PRIORITY;
}
function taskPriorityLabel(priority) {
    return exports.TASK_PRIORITY_OPTIONS.find((option) => option.value === normalizeTaskPriority(priority))?.label || "Normal";
}
function taskPriorityBadgeClassName(priority) {
    return exports.TASK_PRIORITY_OPTIONS.find((option) => option.value === normalizeTaskPriority(priority))?.badgeClassName || exports.TASK_PRIORITY_OPTIONS[1].badgeClassName;
}
function compareTaskPriority(left, right) {
    return PRIORITY_ORDER[normalizeTaskPriority(left.priority)] - PRIORITY_ORDER[normalizeTaskPriority(right.priority)];
}
