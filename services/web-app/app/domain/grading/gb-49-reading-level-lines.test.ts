import { describe, expect, test } from 'bun:test';
import { ACT_WRITING_PROMPT_CONFIG } from '~/domain/assignment-types/act-writing-assignment-type';
import { CLAIM_EVIDENCE_REASONING_PROMPT_CONFIG } from '~/domain/assignment-types/claim-evidence-reasoning-assignment-type';
import { GALS_CLAIMS_PROMPT_CONFIG } from '~/domain/assignment-types/gals-claims-rubric';
import galsClaimsLibrarySchema from '~/domain/rubrics/library/gals-claims.json';
import {
  countOccurrences,
  typeReadingLevelLine,
  UNIVERSAL_GRADING_ASSISTANT_BLOCK,
} from './universal-grading-assistant-block';

const GALS_THIRD_TO_FIFTH = typeReadingLevelLine('3rd to 5th');
const GALS_SIXTH_TO_SEVENTH = typeReadingLevelLine('6th to 7th');
const ACT_TENTH = typeReadingLevelLine('10th');
const CER_SIXTH_TO_SEVENTH = typeReadingLevelLine('6th to 7th');

test('GB-49 per-type reading lines match the exact Brian-approved literals', () => {
  expect(ACT_TENTH).toBe(
    'Start at about a 10th grade reading level, and adjust up or down to the writing on the page.'
  );
  expect(GALS_THIRD_TO_FIFTH).toBe(
    'Start at about a 3rd to 5th grade reading level, and adjust up or down to the writing on the page.'
  );
});

describe('GB-49 reading-level lines (ACT 10th, GALS 3rd–5th)', () => {
  test('ACT Writing places the 10th-grade line once, immediately after the universal block', () => {
    const instructions = ACT_WRITING_PROMPT_CONFIG.gradingInstructions ?? '';
    expect(instructions.startsWith(UNIVERSAL_GRADING_ASSISTANT_BLOCK)).toBe(true);
    const afterUniversal = instructions.slice(UNIVERSAL_GRADING_ASSISTANT_BLOCK.length);
    expect(afterUniversal.startsWith(`\n\n${ACT_TENTH}\n\n`)).toBe(true);
    expect(countOccurrences(instructions, ACT_TENTH)).toBe(1);
  });

  test('GALS Claims code defaults and library JSON use 3rd–5th, not 6th–7th', () => {
    for (const instructions of [
      GALS_CLAIMS_PROMPT_CONFIG.gradingInstructions ?? '',
      galsClaimsLibrarySchema.promptConfig.gradingInstructions ?? '',
    ]) {
      expect(instructions).toContain(GALS_THIRD_TO_FIFTH);
      expect(instructions).not.toContain(GALS_SIXTH_TO_SEVENTH);
      expect(countOccurrences(instructions, GALS_THIRD_TO_FIFTH)).toBe(1);
    }
  });

  test('Claim-Evidence-Reasoning is unchanged at 6th–7th', () => {
    const instructions =
      CLAIM_EVIDENCE_REASONING_PROMPT_CONFIG.gradingInstructions ?? '';
    expect(instructions).toContain(CER_SIXTH_TO_SEVENTH);
    expect(countOccurrences(instructions, CER_SIXTH_TO_SEVENTH)).toBe(1);
  });
});
