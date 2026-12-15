import { describe, expect, mock, test } from 'bun:test';
import {
  celebrateStudentSubmit,
  onStudentSubmitYawp,
} from './student-submit-yawp.client';

describe('student submit Yawp! event', () => {
  test('carries whether the sound plays to whoever is listening', () => {
    const target = new EventTarget();
    const listener = mock();
    const stop = onStudentSubmitYawp(listener, target);

    expect(celebrateStudentSubmit({ sound: false }, target)).toBe(true);
    expect(listener).toHaveBeenCalledWith({ sound: false });

    stop();
    celebrateStudentSubmit({ sound: true }, target);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('does nothing on the server', () => {
    expect(celebrateStudentSubmit({ sound: true }, null)).toBe(false);
  });
});
