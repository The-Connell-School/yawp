import { describe, expect, test } from 'bun:test';
import { buildNewAssignmentPageHref, tutorOffRequested } from './new-assignment-page-url';

describe('buildNewAssignmentPageHref and the tutor (a cold write, Kevin Dec 9)', () => {
  const params = (href: string) => new URL(href, 'http://local').searchParams;

  test('tutorEnabled false asks the builder to start the tutor off', () => {
    const href = buildNewAssignmentPageHref({ assignmentTypeId: 't1', prompt: 'Why?', tutorEnabled: false });
    expect(params(href).get('tutor')).toBe('off');
    expect(tutorOffRequested(params(href))).toBe(true);
  });

  test('left out, or true, the link says nothing about the tutor', () => {
    expect(params(buildNewAssignmentPageHref({ assignmentTypeId: 't1' })).get('tutor')).toBeNull();
    expect(params(buildNewAssignmentPageHref({ assignmentTypeId: 't1', tutorEnabled: true })).get('tutor')).toBeNull();
  });

  test('only "off" turns it off', () => {
    expect(tutorOffRequested(new URLSearchParams('tutor=on'))).toBe(false);
    expect(tutorOffRequested(new URLSearchParams('tutor=OFF'))).toBe(false);
    expect(tutorOffRequested(new URLSearchParams(''))).toBe(false);
  });
});
