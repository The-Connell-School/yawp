import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { textFormOf, withShortQuotesInTextForm } from './short-quotes';

// The teacher's pages for Gatsby, chapters 1 and 2 (Nov 30).
const SOURCE = readFileSync(join(import.meta.dir, 'fixtures/accuracy/source-gatsby.txt'), 'utf8');

describe('short quotations checked for word form (B8; TP1b, TP2b)', () => {
  it('sets "reserves all judgments" to the text\'s "reserve all judgments"', () => {
    expect(textFormOf('reserves all judgments', SOURCE)).toBe('reserve all judgments');
  });

  it('leaves a quotation that is in the text as written, or that matches nothing', () => {
    expect(textFormOf('reserve all judgments', SOURCE)).toBeNull();
    expect(textFormOf('a completely different phrase', SOURCE)).toBeNull();
  });

  it('fixes the quotation where students read it, inside JSON too, and counts it', () => {
    const reply = 'Nick says he is "inclined to reserves all judgments" — or is he?\n\n```yawp-slides\n{"body": "He tries to \\"reserves all judgments\\"."}\n```';
    const { reply: out, fixed } = withShortQuotesInTextForm(reply, SOURCE);
    expect(fixed).toBeGreaterThanOrEqual(1);
    expect(out).not.toContain('reserves all judgments');
  });
});
