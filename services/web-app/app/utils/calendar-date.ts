/**
 * School dates teachers type into a date field. HTML date inputs can accept a
 * five-digit year (20261). A date outside this range is rejected.
 */
export const CALENDAR_DATE_MIN_YEAR = 2000;
export const CALENDAR_DATE_MAX_YEAR = 2100;
export const CALENDAR_DATE_MIN = `${CALENDAR_DATE_MIN_YEAR}-01-01`;
export const CALENDAR_DATE_MAX = `${CALENDAR_DATE_MAX_YEAR}-12-31`;

export const CALENDAR_DATE_YEAR_MESSAGE = `Enter a year from ${CALENDAR_DATE_MIN_YEAR} through ${CALENDAR_DATE_MAX_YEAR}.`;

const DATE_ONLY = /^(\d+)-(\d{2})-(\d{2})$/;

export function calendarDateYear(raw: string): number | null {
  const trimmed = raw.trim();
  const dateOnly = DATE_ONLY.exec(trimmed);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    return Number.isInteger(year) ? year : null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.getUTCFullYear();
}

export function isCalendarDateYearInRange(year: number) {
  return year >= CALENDAR_DATE_MIN_YEAR && year <= CALENDAR_DATE_MAX_YEAR;
}

/**
 * Parse a teacher-entered post or due date. Empty is the caller's choice.
 * Returns null when the value is not a real date or the year is out of range.
 */
export function parseCalendarDate(
  raw: string
): { ok: true; date: Date } | { ok: false; message: string } {
  const trimmed = raw.trim();
  const year = calendarDateYear(trimmed);
  const parsed = new Date(trimmed);
  if (year == null || Number.isNaN(parsed.getTime())) {
    return { ok: false, message: 'The date is invalid.' };
  }
  if (!isCalendarDateYearInRange(year)) {
    return { ok: false, message: CALENDAR_DATE_YEAR_MESSAGE };
  }
  return { ok: true, date: parsed };
}
