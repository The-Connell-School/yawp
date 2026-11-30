import { describe, expect, test } from 'bun:test';
import {
  ASSIGNMENT_CREATED_YAWP_EVENT,
  celebrateAssignmentCreated,
  onAssignmentCreatedYawp,
} from './assignment-created-yawp.client';

describe('assignment-created-yawp.client', () => {
  test('tells every listener that an assignment was just created', () => {
    const target = new EventTarget();
    let heard = 0;
    const stop = onAssignmentCreatedYawp(() => {
      heard += 1;
    }, target);

    expect(celebrateAssignmentCreated(target)).toBe(true);
    expect(celebrateAssignmentCreated(target)).toBe(true);
    expect(heard).toBe(2);

    stop();
    celebrateAssignmentCreated(target);
    expect(heard).toBe(2);
  });

  test('uses one shared event name', () => {
    const target = new EventTarget();
    let heard = false;
    target.addEventListener(ASSIGNMENT_CREATED_YAWP_EVENT, () => {
      heard = true;
    });
    celebrateAssignmentCreated(target);
    expect(heard).toBe(true);
  });

  test('does nothing on the server', () => {
    expect(celebrateAssignmentCreated(undefined)).toBe(false);
    expect(() => onAssignmentCreatedYawp(() => {}, undefined)()).not.toThrow();
  });
});
