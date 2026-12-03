"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MARGIN_FLOW_CATEGORY = void 0;
exports.canUseMarginFlowTasks = canUseMarginFlowTasks;
exports.parseMarginFlowTaskNotes = parseMarginFlowTaskNotes;
exports.buildMarginFlowTaskNotes = buildMarginFlowTaskNotes;
exports.marginRuleToTaskData = marginRuleToTaskData;
exports.marginFlowTaskTitle = marginFlowTaskTitle;
exports.formatMarginPercent = formatMarginPercent;
const permissions_1 = require("@/lib/permissions");
exports.MARGIN_FLOW_CATEGORY = "Fluxo de margens";
const START_MARKER = "[[MARGIN_FLOW]]";
const END_MARKER = "[[/MARGIN_FLOW]]";
function normalizeValue(value) {
    return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
}
function canUseMarginFlowTasks(userSector) {
    return (0, permissions_1.isPricingSector)(String(userSector || ""));
}
function parseMarginFlowTaskNotes(notes) {
    const rawNotes = String(notes || "");
    const startIndex = rawNotes.indexOf(START_MARKER);
    const endIndex = rawNotes.indexOf(END_MARKER);
    if (startIndex < 0 || endIndex < startIndex) {
        return { data: null, cleanNotes: rawNotes.trim() };
    }
    const jsonText = rawNotes.slice(startIndex + START_MARKER.length, endIndex).trim();
    const cleanNotes = `${rawNotes.slice(0, startIndex)}${rawNotes.slice(endIndex + END_MARKER.length)}`.trim();
    try {
        const parsed = JSON.parse(jsonText);
        const data = {
            line: normalizeValue(parsed.line),
            department: normalizeValue(parsed.department),
            category: normalizeValue(parsed.category),
            classificationPath: normalizeValue(parsed.classificationPath),
            marginPercent: Number(parsed.marginPercent || 0),
            markupPercent: Number(parsed.markupPercent || 0),
        };
        if (!data.line && !data.department && !data.category)
            return { data: null, cleanNotes };
        return { data, cleanNotes };
    }
    catch {
        return { data: null, cleanNotes };
    }
}
function buildMarginFlowTaskNotes(notes, data) {
    const { cleanNotes } = parseMarginFlowTaskNotes(notes);
    if (!data)
        return cleanNotes;
    const normalizedData = {
        line: normalizeValue(data.line),
        department: normalizeValue(data.department),
        category: normalizeValue(data.category),
        classificationPath: normalizeValue(data.classificationPath),
        marginPercent: Number(data.marginPercent || 0),
        markupPercent: Number(data.markupPercent || 0),
    };
    return [
        cleanNotes,
        START_MARKER,
        JSON.stringify(normalizedData),
        END_MARKER,
    ].filter(Boolean).join("\n");
}
function marginRuleToTaskData(rule) {
    return {
        line: normalizeValue(rule.line),
        department: normalizeValue(rule.department),
        category: normalizeValue(rule.category),
        classificationPath: normalizeValue(rule.classification_path),
        marginPercent: Number(rule.desired_margin_percent || 0),
        markupPercent: Number(rule.desired_markup_percent || 0),
    };
}
function marginFlowTaskTitle(data) {
    if (!data)
        return "";
    return [data.line, data.department, data.category]
        .map((part) => normalizeValue(part))
        .filter(Boolean)
        .join(" - ");
}
function formatMarginPercent(value) {
    return `${Number(value || 0).toFixed(2).replace(".", ",")}%`;
}
