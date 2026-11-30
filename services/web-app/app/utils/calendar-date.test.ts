import { describe, expect, test } from 'bun:test';
import {
  CALENDAR_DATE_MAX,
  CALENDAR_DATE_MIN,
  CALENDAR_DATE_YEAR_MESSAGE,
  parseCalendarDate,
} from './calendar-date';

describe('parseCalendarDate', () => {
  test('accepts a four-digit school year', () => {
    const result = parseCalendarDate('2026-11-30');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.date.getUTCFullYear()).toBe(2026);
  });

  test('rejects a five-digit year such as 20261', () => {
    const result = parseCalendarDate('20261-01-15');
    expect(result).toEqual({
      ok: false,
      message: CALENDAR_DATE_YEAR_MESSAGE,
    });
  });

  test('rejects years outside 2000 through 2100', () => {
    expect(parseCalendarDate('1999-12-31').ok).toBe(false);
    expect(parseCalendarDate('2101-01-01').ok).toBe(false);
    expect(parseCalendarDate('2000-01-01').ok).toBe(true);
    expect(parseCalendarDate('2100-12-31').ok).toBe(true);
  });

  test('rejects a value that is not a date', () => {
    expect(parseCalendarDate('not-a-date')).toEqual({
      ok: false,
      message: 'The date is invalid.',
    });
  });

  test('exposes the input bounds the date field should use', () => {
    expect(CALENDAR_DATE_MIN).toBe('2000-01-01');
    expect(CALENDAR_DATE_MAX).toBe('2100-12-31');
  });
});
