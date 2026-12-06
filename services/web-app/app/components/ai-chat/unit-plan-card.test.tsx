import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import type { UnitPlan } from '~/domain/lesson-planner/unit-plan';
import { UnitPlanCard } from './unit-plan-card';

const builtFor =
  'Leave with: a defensible claim about what Bradbury seems to say about conformity, knowledge, or freedom · mostly writing · no companion text · ends on the Thesis-Driven Essay';

const unit = {
  title: 'Fahrenheit 451, Parts 1–2',
  subtitle: 'English 11 · Period 5',
  builtFor,
  rubric: [
    { criterion: 'An arguable claim about what Bradbury seems to say', taughtOn: 3 },
    { criterion: 'At least two quotations chosen because they prove the claim', taughtOn: 5 },
    { criterion: 'A counterclaim named and answered' },
  ],
  days: [
    { day: 1, title: 'Enter the world', objective: 'Meet Montag.', students: 'Read pp. 1–10.' },
    { day: 2, title: 'The hearth', objective: 'Trace a change.', students: 'Annotate.' },
  ],
} as unknown as UnitPlan;

function render(props: Partial<Parameters<typeof UnitPlanCard>[0]> = {}) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <UnitPlanCard unit={unit} onBuildDay={() => {}} {...props} />
    </MemoryRouter>
  );
}

describe('UnitPlanCard: Built for and Graded on fold to a preview (Kevin, Dec 6)', () => {
  test('Built for is a closed drop-down whose summary previews the purpose', () => {
    const html = render();
    expect(html).toMatch(/<details[^>]*data-testid="unit-built-for"(?![^>]*\sopen)/);
    expect(html).toMatch(/<summary[\s\S]*?Built for:[\s\S]*?data-testid="unit-built-for-preview"[\s\S]*?<\/summary>/);
    expect(html).toContain('data-testid="unit-change-purpose"');
  });

  test('Graded on is closed too, its summary counting the criteria', () => {
    const html = render();
    expect(html).toMatch(/<details[^>]*data-testid="unit-graded-on"(?![^>]*\sopen)/);
    expect(html).toMatch(/<summary[\s\S]*?Graded on:[\s\S]*?3 criteria[\s\S]*?<\/summary>/);
  });

  test('opened, Graded on lists each whole criterion and the day it is taught, said once', () => {
    const html = render();
    expect(html).toContain('At least two quotations chosen because they prove the claim');
    expect(html).toContain('taught Day 5');
    expect(html).not.toContain('data-testid="unit-rubric"');
  });

  test('in the printed packet, with nothing to click, both start open', () => {
    const html = render({ onBuildDay: null });
    expect(html).toMatch(/<details[^>]*data-testid="unit-built-for"[^>]*\sopen/);
    expect(html).toMatch(/<details[^>]*data-testid="unit-graded-on"[^>]*\sopen/);
  });
});
