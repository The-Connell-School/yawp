import { describe, expect, test } from 'bun:test';
import { classManageSheetShouldClose } from './class-manage-sheet-close';

describe('classManageSheetShouldClose', () => {
  test('stays open when a previous save is still the fetcher result', () => {
    expect(
      classManageSheetShouldClose({
        awaitingResult: false,
        state: 'idle',
        hasData: true,
        hasError: false,
      })
    ).toBe(false);
  });

  test('closes after the save that was just submitted succeeds', () => {
    expect(
      classManageSheetShouldClose({
        awaitingResult: true,
        state: 'idle',
        hasData: true,
        hasError: false,
      })
    ).toBe(true);
  });

  test('stays open while the save is in flight or failed', () => {
    expect(
      classManageSheetShouldClose({
        awaitingResult: true,
        state: 'submitting',
        hasData: false,
        hasError: false,
      })
    ).toBe(false);
    expect(
      classManageSheetShouldClose({
        awaitingResult: true,
        state: 'idle',
        hasData: true,
        hasError: true,
      })
    ).toBe(false);
  });
});
