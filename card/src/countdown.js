export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export function padNumber(value) {
  return String(Math.max(0, Math.floor(value))).padStart(2, "0");
}

export function getTimeLeft(nowMs, deadlineMs) {
  const total = Number.isFinite(deadlineMs)
    ? Math.max(0, deadlineMs - nowMs)
    : 0;

  return {
    total,
    expired: total === 0,
    days: padNumber(total / DAY_MS),
    hours: padNumber((total % DAY_MS) / HOUR_MS),
    minutes: padNumber((total % HOUR_MS) / MINUTE_MS),
    seconds: padNumber((total % MINUTE_MS) / SECOND_MS),
  };
}

export function formatDeadlineLabel(deadlineMs, timeZone = "Europe/Moscow") {
  if (!Number.isFinite(deadlineMs)) return "";

  const parts = new Intl.DateTimeFormat("ru-RU", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(deadlineMs));

  const part = (type) => parts.find((item) => item.type === type)?.value ?? "";

  return `${part("day")}.${part("month")}.${part("year")}, ${part("hour")}:${part("minute")} МСК`;
}
