import { describe, expect, test } from 'bun:test';
import { buildNewAssignmentPageHref } from './new-assignment-page-url';

describe('buildNewAssignmentPageHref', () => {
  test('carries a source packet id to the builder', () => {
    const href = buildNewAssignmentPageHref({
      assignmentTypeId: 'type-1',
      title: 'Night lights',
      sourcePacketEntryId: ' ap-lang-night-light ',
    });
    const url = new URL(href, 'https://yawp.test');
    expect(url.pathname).toBe('/app/assignments/new');
    expect(url.searchParams.get('sourcePacketEntryId')).toBe(
      'ap-lang-night-light'
    );
  });

  test('leaves the packet out when there is none', () => {
    const href = buildNewAssignmentPageHref({ assignmentTypeId: 'type-1' });
    expect(href).toBe('/app/assignments/new?assignmentTypeId=type-1');
  });
});
