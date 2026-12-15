/**
 * Behavioral spec for GB-49 reading-level migration (ACT 10th, GALS 3rd–5th).
 */

import {
  typeReadingLevelLine,
  UNIVERSAL_GRADING_ASSISTANT_BLOCK,
} from './universal-grading-assistant-block';

export const RL_ACT_GALS_BACKUP_TABLE = '_rl_act_gals_backup_20261215';

export const GALS_OLD_READING_LINE = typeReadingLevelLine('6th to 7th');
export const GALS_NEW_READING_LINE = typeReadingLevelLine('3rd to 5th');
export const ACT_NEW_READING_LINE = typeReadingLevelLine('10th');

const UNIVERSAL_BLOCK_LEN = UNIVERSAL_GRADING_ASSISTANT_BLOCK.length;

function leftMatchesUniversalBlock(text: string): boolean {
  return text.slice(0, UNIVERSAL_BLOCK_LEN) === UNIVERSAL_GRADING_ASSISTANT_BLOCK;
}

/** GALS replace only (for rubric / gals_claims assignment rows). */
export function applyGalsReadingLevelReplace(instructions: string): string {
  if (!instructions.includes(GALS_OLD_READING_LINE)) return instructions;
  return instructions.split(GALS_OLD_READING_LINE).join(GALS_NEW_READING_LINE);
}

/** ACT insert only (for act_writing / ACT-titled assignment types). */
export function applyActReadingLevelInsert(instructions: string): string {
  if (
    !leftMatchesUniversalBlock(instructions) ||
    instructions.includes('Start at about')
  ) {
    return instructions;
  }
  const suffix = instructions.slice(UNIVERSAL_BLOCK_LEN);
  const body = suffix.startsWith('\n\n') ? suffix.slice(2) : suffix;
  return `${UNIVERSAL_GRADING_ASSISTANT_BLOCK}\n\n${ACT_NEW_READING_LINE}\n\n${body}`;
}
