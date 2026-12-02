import { expect, test } from 'bun:test';
import { howToTeachLockMessage } from './site-license-how-to-teach-lock';

test('a locked tap on a free type says it unlocks on approval (Brian, Nov 28)', () => {
  expect(howToTeachLockMessage({ siteLicense: false, teachingLocked: true })).toBe(
    'Unlocks once your administrator approves.'
  );
});

test('site-license types say so, approved or not', () => {
  for (const teachingLocked of [true, false]) {
    expect(howToTeachLockMessage({ siteLicense: true, teachingLocked })).toBe(
      'Comes with a school site license.'
    );
  }
});
