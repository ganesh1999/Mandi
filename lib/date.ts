/** IST day bounds without extra deps (UTC+5:30). */
export function istDayBounds(date = new Date()) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(date.getTime() + istOffsetMs);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();

  const startUtc = Date.UTC(y, m, d, 0, 0, 0, 0) - istOffsetMs;
  const endUtc = Date.UTC(y, m, d, 23, 59, 59, 999) - istOffsetMs;

  const dateKey = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  return {
    start: new Date(startUtc),
    end: new Date(endUtc),
    dateKey,
  };
}
