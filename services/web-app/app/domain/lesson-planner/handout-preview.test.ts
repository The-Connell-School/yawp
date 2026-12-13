import { describe, expect, test } from 'bun:test';
import { handoutPreviewMarkdown } from './handout-preview';

/**
 * The handout in the chat looks like the page it prints as (Kevin, Dec 9:
 * "even the preview has to look good"): room to write is ruled lines, a blank
 * in a sentence is a line to write on, not "[__________]".
 */
describe('handoutPreviewMarkdown', () => {
  test('room to write becomes ruled lines, one for each line left blank', () => {
    const out = handoutPreviewMarkdown('Claim:\n&nbsp;\n&nbsp;\n&nbsp;\n\nEvidence:');
    expect(out).toContain('Claim:');
    expect(out).toContain('<div class="hp-lines" data-lines="3">');
    expect(out.match(/class="hp-line"/g)).toHaveLength(3);
    expect(out).not.toContain('&nbsp;');
    expect(out).toContain('Evidence:');
  });

  test('blank lines between the spaces still make one block of lines', () => {
    const out = handoutPreviewMarkdown('Claim:\n\n&nbsp;\n\n&nbsp;\n\nEvidence:');
    expect(out.match(/class="hp-lines"/g)).toHaveLength(1);
    expect(out.match(/class="hp-line"/g)).toHaveLength(2);
  });

  test('a non-breaking space character counts the same', () => {
    expect(handoutPreviewMarkdown('Q1\n \n')).toContain('class="hp-line"');
  });

  test('a blank in a sentence is a line to write on, without the brackets', () => {
    const out = handoutPreviewMarkdown('Page: [__________]');
    expect(out).toBe('Page: <span class="hp-blank" aria-label="blank"></span>');
  });

  test('a bare run of underscores in a sentence is a blank too', () => {
    expect(handoutPreviewMarkdown('## Day 2 — Pages ___')).toBe('## Day 2 — Pages <span class="hp-blank" aria-label="blank"></span>');
    expect(handoutPreviewMarkdown('a snake_case_name and ___bold___')).toBe('a snake_case_name and ___bold___');
  });

  test('a long run of underscores on its own line is a line to write on, not a rule', () => {
    const out = handoutPreviewMarkdown('5. Explain.\n\n______________________________\n\n______________________________');
    expect(out.match(/class="hp-line"/g)).toHaveLength(2);
  });

  test('a short rule and the rest of the text are left alone', () => {
    const text = '## Day 1\n\nRead the passage.\n\n---\n\n| A | B |\n|---|---|\n| 1 | 2 |';
    expect(handoutPreviewMarkdown(text)).toBe(text);
  });

  test('nothing changes inside a code block', () => {
    const text = '```\n&nbsp;\n[__________]\n```';
    expect(handoutPreviewMarkdown(text)).toBe(text);
  });
});
