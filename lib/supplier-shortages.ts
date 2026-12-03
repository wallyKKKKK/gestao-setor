const zone = 'America/Fortaleza';
const localClock = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
const displayClock = new Intl.DateTimeFormat('pt-BR', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });

export function shortageLocalTime(now = new Date()) {
  return localClock.format(now).replace(' ', 'T');
}

export function shortageDateTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const time = new Date(`${value}:00-03:00`);
  return Number.isFinite(time.getTime()) && shortageLocalTime(time) === value ? time.toISOString() : null;
}

export function shortageDateRange(start: string, end: string) {
  const from = start ? shortageDateTime(`${start}T00:00`) : null;
  const lastDay = end ? shortageDateTime(`${end}T00:00`) : null;
  if ((start && !from) || (end && !lastDay) || (start && end && start > end)) return null;
  return { from, until: lastDay ? new Date(Date.parse(lastDay) + 86_400_000).toISOString() : null };
}

export const formatShortageTime = (value: string) => displayClock.format(new Date(value));

export function shortageQuantities(requested: string, confirmed: string) {
  if (!/^\d+$/.test(requested) || !/^\d+$/.test(confirmed)) return null;
  const order = Number(requested);
  const filled = Number(confirmed);
  return order > 0 && order <= 2147483647 && filled < order ? { requested: order, confirmed: filled, missing: order - filled } : null;
}

export function shortageSearchPattern(value: string) {
  const literal = value.trim().replace(/[*%_\\]/g, character => character === '*' ? '' : `\\${character}`);
  return literal ? `%${literal}%` : '';
}
