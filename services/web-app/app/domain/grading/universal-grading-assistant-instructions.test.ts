import { describe, expect, test } from 'bun:test';
import {
  CANONICAL_GRADING_INSTRUCTIONS_BY_KIND,
  EXPECTED_READING_LEVEL_LINE_BY_KIND,
  SCOPED_GRADING_ASSISTANT_KINDS,
} from './canonical-grading-assistant-instructions';
import {
  countOccurrences,
  ensureUniversalGradingBlock,
  UNIVERSAL_GRADING_ASSISTANT_HEADER,
  UNIVERSAL_READING_LEVEL_SECTION,
} from './universal-grading-assistant-block';

describe('scoped Grading Assistant instructions', () => {
  test.each(SCOPED_GRADING_ASSISTANT_KINDS)(
    '%s starts with the universal block, includes READING LEVEL once, and has the expected reading-level line',
    (kind) => {
      const instructions = CANONICAL_GRADING_INSTRUCTIONS_BY_KIND[kind];
      expect(instructions.length).toBeGreaterThan(100);
      expect(instructions.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)).toBe(true);
      expect(countOccurrences(instructions, UNIVERSAL_READING_LEVEL_SECTION)).toBe(1);

      const expectedLine = EXPECTED_READING_LEVEL_LINE_BY_KIND[kind];
      if (expectedLine) {
        expect(instructions).toContain(expectedLine);
        expect(countOccurrences(instructions, expectedLine)).toBe(1);
      } else {
        expect(kind).toBe('act_writing');
        expect(instructions).not.toMatch(
          /Start at about an? [\w\s-]+ grade reading level/
        );
      }
    }
  );
});

describe('ensureUniversalGradingBlock', () => {
  test('prepends the block when missing', () => {
    const out = ensureUniversalGradingBlock('Grade the essay.');
    expect(out.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)).toBe(true);
    expect(out.endsWith('Grade the essay.')).toBe(true);
  });

  test('adds READING LEVEL to an older universal block', () => {
    const older = `${UNIVERSAL_GRADING_ASSISTANT_HEADER}

FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE. You see only the student's document.

TYPE RULES. Judge engagement.`;
    const out = ensureUniversalGradingBlock(older);
    expect(countOccurrences(out, UNIVERSAL_READING_LEVEL_SECTION)).toBe(1);
    expect(out).toContain('TYPE RULES. Judge engagement.');
  });
});