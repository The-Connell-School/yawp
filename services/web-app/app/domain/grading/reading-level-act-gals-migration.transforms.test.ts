import { describe, expect, test } from 'bun:test';
import { composeGradingAssistantInstructions } from './universal-grading-assistant-block';
import {
  ACT_NEW_READING_LINE,
  applyActReadingLevelInsert,
  applyGalsReadingLevelReplace,
  GALS_NEW_READING_LINE,
  GALS_OLD_READING_LINE,
} from './reading-level-act-gals-migration.transforms';

describe('GB-49 reading-level migration transforms', () => {
  test('GALS replace swaps 6th–7th for 3rd–5th only when present', () => {
    const before = composeGradingAssistantInstructions({
      typeInstructions: 'Body',
      readingLevelGradePhrase: '6th to 7th',
    });
    const after = applyGalsReadingLevelReplace(before);
    expect(after).toContain(GALS_NEW_READING_LINE);
    expect(after).not.toContain(GALS_OLD_READING_LINE);
    expect(applyGalsReadingLevelReplace(after)).toBe(after);
  });

  test('ACT insert adds 10th line once when universal block has no per-type line', () => {
    const before = composeGradingAssistantInstructions({
      typeInstructions: 'ACT body',
      readingLevelGradePhrase: null,
    });
    const after = applyActReadingLevelInsert(before);
    expect(after).toContain(ACT_NEW_READING_LINE);
    expect(applyActReadingLevelInsert(after)).toBe(after);
  });
});
