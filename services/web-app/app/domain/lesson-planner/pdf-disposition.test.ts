import { describe, expect, test } from 'bun:test';
import { pdfDisposition, PLAN_PREVIEW_QUERY, wantsInlinePdf } from './pdf-disposition';

describe('pdfDisposition', () => {
  test('a download, by default, with an ASCII name and the real one', () => {
    expect(pdfDisposition('Day 1 — Night.pdf')).toBe(
      `attachment; filename="Day 1 _ Night.pdf"; filename*=UTF-8''Day%201%20%E2%80%94%20Night.pdf`
    );
  });

  test('inline for a preview, with the same names', () => {
    expect(pdfDisposition('Plan.pdf', { inline: true })).toBe(
      `inline; filename="Plan.pdf"; filename*=UTF-8''Plan.pdf`
    );
  });
});

describe('wantsInlinePdf', () => {
  test('only the preview link asks for it inline', () => {
    expect(wantsInlinePdf(new URL(`https://x/app/lesson-planner/c/plan.pdf?${PLAN_PREVIEW_QUERY}`))).toBe(true);
    expect(wantsInlinePdf(new URL('https://x/app/lesson-planner/c/plan.pdf'))).toBe(false);
    expect(wantsInlinePdf(new URL('https://x/app/lesson-planner/c/plan.pdf?view=other'))).toBe(false);
  });
});
