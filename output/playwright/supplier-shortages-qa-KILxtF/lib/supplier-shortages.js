"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatShortageTime = void 0;
exports.shortageLocalTime = shortageLocalTime;
exports.shortageDateTime = shortageDateTime;
exports.shortageDateRange = shortageDateRange;
exports.shortageQuantities = shortageQuantities;
exports.shortageSearchPattern = shortageSearchPattern;
const zone = 'America/Fortaleza';
const localClock = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
const displayClock = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
function shortageLocalTime(now = new Date()) {
    return localClock.format(now).replace(' ', 'T');
}
function shortageDateTime(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
        return null;
    const time = new Date(`${value}:00-03:00`);
    return Number.isFinite(time.getTime()) && shortageLocalTime(time) === value ? time.toISOString() : null;
}
function shortageDateRange(start, end) {
    const from = start ? shortageDateTime(`${start}T00:00`) : null;
    const lastDay = end ? shortageDateTime(`${end}T00:00`) : null;
    if ((start && !from) || (end && !lastDay) || (start && end && start > end))
        return null;
    return { from, until: lastDay ? new Date(Date.parse(lastDay) + 86400000).toISOString() : null };
}
const formatShortageTime = (value) => displayClock.format(new Date(value));
exports.formatShortageTime = formatShortageTime;
function shortageQuantities(requested, confirmed) {
    if (!/^\d+$/.test(requested) || !/^\d+$/.test(confirmed))
        return null;
    const order = Number(requested);
    const filled = Number(confirmed);
    return order > 0 && order <= 2147483647 && filled < order ? { requested: order, confirmed: filled, missing: order - filled } : null;
}
function shortageSearchPattern(value) {
    const literal = value.trim().replace(/[*%_\\]/g, character => character === '*' ? '' : `\\${character}`);
    return literal ? `%${literal}%` : '';
}
