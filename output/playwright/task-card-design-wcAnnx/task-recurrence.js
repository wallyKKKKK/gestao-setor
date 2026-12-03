"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNextOccurrence = exports.getLastOccurrence = exports.formatToBR = exports.addDaysToDateStr = exports.getTodayStr = exports.MONTHLY_WEEKDAY_ORDINALS = void 0;
exports.buildMonthlyWeekdayRepeat = buildMonthlyWeekdayRepeat;
exports.parseMonthlyWeekdayRepeats = parseMonthlyWeekdayRepeats;
exports.parseMonthlyWeekdayRepeat = parseMonthlyWeekdayRepeat;
exports.getRecurrenceLabel = getRecurrenceLabel;
exports.getScheduleDisplayLabel = getScheduleDisplayLabel;
exports.getPreviousIncompleteOccurrence = getPreviousIncompleteOccurrence;
exports.monthlyWeekdayOccursOnDate = monthlyWeekdayOccursOnDate;
const WEEK_DAYS = {
    seg: 1,
    ter: 2,
    qua: 3,
    qui: 4,
    sex: 5,
};
const WEEK_DAY_LABELS = {
    seg: "SEG",
    ter: "TER",
    qua: "QUA",
    qui: "QUI",
    sex: "SEX",
};
exports.MONTHLY_WEEKDAY_ORDINALS = [
    { value: "1", label: "1a" },
    { value: "2", label: "2a" },
    { value: "3", label: "3a" },
    { value: "4", label: "4a" },
    { value: "last", label: "Ultima" },
];
function buildMonthlyWeekdayRepeat(ordinal, weekday) {
    return `mw:${ordinal}:${weekday}`;
}
function parseMonthlyWeekdayRepeats(repeatDays) {
    return (repeatDays || "")
        .split(",")
        .map((part) => part.trim())
        .map((part) => {
        const [prefix, ordinal, weekday] = part.split(":");
        if (prefix !== "mw")
            return null;
        if (!exports.MONTHLY_WEEKDAY_ORDINALS.some((item) => item.value === ordinal))
            return null;
        if (!(weekday in WEEK_DAYS))
            return null;
        return {
            ordinal: ordinal,
            weekday,
            value: buildMonthlyWeekdayRepeat(ordinal, weekday),
        };
    })
        .filter((item) => Boolean(item));
}
function parseMonthlyWeekdayRepeat(repeatDays) {
    return parseMonthlyWeekdayRepeats(repeatDays)[0] || null;
}
function getRecurrenceLabel(task) {
    if (task.is_one_off || !task.repeat_days)
        return "PONTUAL";
    const monthlyWeekdayRepeats = parseMonthlyWeekdayRepeats(task.repeat_days);
    if (monthlyWeekdayRepeats.length) {
        const labels = monthlyWeekdayRepeats.map((repeat) => {
            const ordinalLabel = exports.MONTHLY_WEEKDAY_ORDINALS.find((item) => item.value === repeat.ordinal)?.label || "1a";
            const weekdayLabel = WEEK_DAY_LABELS[repeat.weekday] || repeat.weekday.toUpperCase();
            return `${ordinalLabel} ${weekdayLabel}`;
        });
        return `${labels.join(" + ")} DO MES`;
    }
    const dayOfMonth = parseInt(task.repeat_days);
    if (!isNaN(dayOfMonth) && !task.repeat_days.includes(",")) {
        return `DIA ${dayOfMonth} DO MES`;
    }
    const weekdays = task.repeat_days
        .split(",")
        .map((day) => WEEK_DAY_LABELS[day] || day.toUpperCase())
        .join(" ");
    const interval = task.repeat_interval || 1;
    return interval > 1 ? `A CADA ${interval} SEMANAS - ${weekdays}` : `SEMANAL - ${weekdays}`;
}
function getScheduleDisplayLabel(task) {
    const recurrenceLabel = getRecurrenceLabel(task);
    const nextDate = task.nextOcc && task.nextOcc !== "--/--/----" ? task.nextOcc : "";
    if (!nextDate)
        return recurrenceLabel;
    if (recurrenceLabel === "PONTUAL")
        return nextDate;
    return `${recurrenceLabel}: ${nextDate}`;
}
const getTodayStr = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
exports.getTodayStr = getTodayStr;
const addDaysToDateStr = (dateStr, days) => {
    const [year, month, day] = dateStr.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
exports.addDaysToDateStr = addDaysToDateStr;
const formatToBR = (dateStr) => {
    if (!dateStr || dateStr === "1970-01-01" || dateStr.includes("/"))
        return dateStr;
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
};
exports.formatToBR = formatToBR;
function toDateStr(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function getMonthlyWeekdayOccurrence(year, monthIndex, ordinal, weekday) {
    const targetDay = WEEK_DAYS[weekday];
    if (ordinal === "last") {
        const occurrence = new Date(year, monthIndex + 1, 0);
        const currentDay = occurrence.getDay() === 0 ? 7 : occurrence.getDay();
        occurrence.setDate(occurrence.getDate() - ((currentDay - targetDay + 7) % 7));
        return occurrence;
    }
    const occurrence = new Date(year, monthIndex, 1);
    const currentDay = occurrence.getDay() === 0 ? 7 : occurrence.getDay();
    occurrence.setDate(occurrence.getDate() + ((targetDay - currentDay + 7) % 7) + (Number(ordinal) - 1) * 7);
    return occurrence.getMonth() === monthIndex ? occurrence : null;
}
const getLastOccurrence = (task, referenceDate = (0, exports.getTodayStr)()) => {
    const todayStr = referenceDate;
    const [year, month, day] = referenceDate.split("-").map(Number);
    const today = new Date(year, month - 1, day);
    const createdAtStr = task.created_at.split("T")[0];
    if (!task.repeat_days || task.repeat_days === "")
        return task.due_date || task.last_done_date || "1970-01-01";
    let theoreticalLastStr = "1970-01-01";
    const monthlyWeekdayRepeats = parseMonthlyWeekdayRepeats(task.repeat_days);
    if (monthlyWeekdayRepeats.length) {
        const interval = task.repeat_interval || 1;
        for (let monthOffset = -interval * 24; monthOffset <= 0; monthOffset += interval) {
            for (const repeat of monthlyWeekdayRepeats) {
                const occurrence = getMonthlyWeekdayOccurrence(today.getFullYear(), today.getMonth() + monthOffset, repeat.ordinal, repeat.weekday);
                const occStr = occurrence ? toDateStr(occurrence) : "";
                if (occStr && occStr <= todayStr && occStr > theoreticalLastStr)
                    theoreticalLastStr = occStr;
            }
        }
    }
    else {
        const dayOfMonth = parseInt(task.repeat_days);
        if (!isNaN(dayOfMonth) && !task.repeat_days.includes(",")) {
            const thisMonthOcc = new Date(today.getFullYear(), today.getMonth(), dayOfMonth);
            const lastMonthOcc = new Date(today.getFullYear(), today.getMonth() - 1, dayOfMonth);
            const targetDate = today.getDate() >= dayOfMonth ? thisMonthOcc : lastMonthOcc;
            theoreticalLastStr = targetDate.toISOString().split("T")[0];
        }
        else {
            const taskDays = task.repeat_days.split(",").map((d) => WEEK_DAYS[d]);
            const startDate = new Date(task.created_at);
            const startMonday = new Date(startDate);
            startMonday.setDate(startDate.getDate() - (startDate.getDay() === 0 ? 6 : startDate.getDay() - 1));
            for (let w = 0; w < 52; w++) {
                if (w % (task.repeat_interval || 1) === 0) {
                    const currWeekMon = new Date(startMonday);
                    currWeekMon.setDate(startMonday.getDate() + w * 7);
                    for (const dayOffset of taskDays) {
                        const occurrence = new Date(currWeekMon);
                        occurrence.setDate(currWeekMon.getDate() + (dayOffset - 1));
                        const occStr = occurrence.toISOString().split("T")[0];
                        if (occStr <= todayStr && occStr > theoreticalLastStr)
                            theoreticalLastStr = occStr;
                    }
                }
                const nextW = new Date(startMonday);
                nextW.setDate(startMonday.getDate() + (w + 1) * 7);
                if (nextW.toISOString().split("T")[0] > todayStr)
                    break;
            }
        }
    }
    if (theoreticalLastStr < createdAtStr) {
        const nextOccBR = (0, exports.getNextOccurrence)(task);
        const [d, m, y] = nextOccBR.split("/");
        return `${y}-${m}-${d}`;
    }
    return theoreticalLastStr;
};
exports.getLastOccurrence = getLastOccurrence;
function getPreviousIncompleteOccurrence(task, occurrenceDate) {
    if (task.is_one_off || !task.repeat_days || occurrenceDate === "1970-01-01")
        return null;
    const previous = (0, exports.getLastOccurrence)(task, (0, exports.addDaysToDateStr)(occurrenceDate, -1));
    if (previous === "1970-01-01" || previous >= occurrenceDate || previous < task.created_at.split("T")[0])
        return null;
    if (task.last_done_date && task.last_done_date >= previous)
        return null;
    return previous;
}
function monthlyWeekdayOccursOnDate(repeatDays, dateStr, interval = 1, createdAt) {
    const repeats = parseMonthlyWeekdayRepeats(repeatDays);
    if (!repeats.length)
        return false;
    const [year, month, day] = dateStr.split("-").map(Number);
    const target = new Date(year, month - 1, day);
    if (createdAt && interval > 1) {
        const created = new Date(createdAt);
        const monthsSinceStart = (target.getFullYear() - created.getFullYear()) * 12 + (target.getMonth() - created.getMonth());
        if (monthsSinceStart < 0 || monthsSinceStart % interval !== 0)
            return false;
    }
    return repeats.some((repeat) => {
        const occurrence = getMonthlyWeekdayOccurrence(target.getFullYear(), target.getMonth(), repeat.ordinal, repeat.weekday);
        return occurrence ? toDateStr(occurrence) === dateStr : false;
    });
}
const getNextOccurrence = (task) => {
    const today = new Date();
    const todayStr = (0, exports.getTodayStr)();
    if (!task.repeat_days || task.repeat_days === "")
        return task.due_date || "--/--/----";
    const monthlyWeekdayRepeats = parseMonthlyWeekdayRepeats(task.repeat_days);
    if (monthlyWeekdayRepeats.length) {
        for (let monthOffset = 0; monthOffset <= 60; monthOffset += task.repeat_interval || 1) {
            const occurrences = monthlyWeekdayRepeats
                .map((repeat) => getMonthlyWeekdayOccurrence(today.getFullYear(), today.getMonth() + monthOffset, repeat.ordinal, repeat.weekday))
                .filter((date) => Boolean(date))
                .map(toDateStr)
                .sort();
            const nextDate = occurrences.find((occStr) => occStr >= todayStr);
            if (nextDate)
                return (0, exports.formatToBR)(nextDate);
        }
        return "--/--/----";
    }
    const dayOfMonth = parseInt(task.repeat_days);
    if (!isNaN(dayOfMonth) && !task.repeat_days.includes(",")) {
        const thisMonthOcc = new Date(today.getFullYear(), today.getMonth(), dayOfMonth);
        const nextMonthOcc = new Date(today.getFullYear(), today.getMonth() + (task.repeat_interval || 1), dayOfMonth);
        const nextDate = today.getDate() < dayOfMonth ? thisMonthOcc : nextMonthOcc;
        return (0, exports.formatToBR)(nextDate.toISOString().split("T")[0]);
    }
    const taskDays = task.repeat_days.split(",").map((d) => WEEK_DAYS[d]);
    const startDate = new Date(task.created_at);
    const startMonday = new Date(startDate);
    startMonday.setDate(startDate.getDate() - (startDate.getDay() === 0 ? 6 : startDate.getDay() - 1));
    for (let w = 0; w < 52; w += task.repeat_interval || 1) {
        const currMon = new Date(startMonday);
        currMon.setDate(startMonday.getDate() + w * 7);
        for (const dayOffset of taskDays) {
            const occ = new Date(currMon);
            occ.setDate(currMon.getDate() + (dayOffset - 1));
            const occStr = occ.toISOString().split("T")[0];
            if (occStr >= todayStr)
                return (0, exports.formatToBR)(occStr);
        }
    }
    return "--/--/----";
};
exports.getNextOccurrence = getNextOccurrence;
