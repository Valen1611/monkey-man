/**
 * Transaction dates are stored as the user's local wall time, because months and days are read
 * straight from the string ("2026-11-30…"). The zone comes from TZ (set in docker-compose).
 */

const pad = (n, len = 2) => String(Math.abs(n)).padStart(len, '0');

/** A Date as local ISO with offset: 2026-11-30T22:15:00.000-03:00 */
function localIso(d = new Date()) {
  const offset = -d.getTimezoneOffset();
  const hours = Math.trunc(Math.abs(offset) / 60);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}` +
    `${offset < 0 ? '-' : '+'}${pad(hours)}:${pad(Math.abs(offset) % 60)}`
  );
}

/** Today as YYYY-MM-DD in local time. */
const localDay = (d = new Date()) => localIso(d).slice(0, 10);

/** Normalizes a date for storage. Bare days and unparseable values are kept as they are. */
function toStoredDate(value) {
  if (!value) return localIso();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : localIso(d);
}

module.exports = { localIso, localDay, toStoredDate };
