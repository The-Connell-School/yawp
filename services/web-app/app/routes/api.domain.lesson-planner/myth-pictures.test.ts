import { describe, expect, test } from 'bun:test';
import { buildContextToolsSection } from './build-system-prompt';

describe('a lesson on a myth shows its art (Kevin, Dec 3)', () => {
  const text = buildContextToolsSection({ foundPictures: true }).join('\n');
  test('the planner asks for the figure or its famous paintings, at least two slides of them', () => {
    expect(text).toContain('Myth, legend and scripture are the exception');
    expect(text).toContain('at least two slides');
    expect(text).toContain('"Prometheus Bound (Rubens)"');
  });
  test('the painting rule no longer forbids a myth its art', () => {
    expect(text).toContain('Never stand a painting in for a picture of the real place or people of history');
  });
});
