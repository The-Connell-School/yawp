import { describe, expect, test } from 'bun:test';
import { ACAP_TDW_ASSIGNMENT_TYPE_KINDS } from '~/domain/assignment-types/acap-tdw-kinds';
import { acapPromptsForKind, acapWritingTask, type AcapPrompt } from './data';
import promptsRaw from './prompts.json';

const prompts = promptsRaw as AcapPrompt[];

describe('ACAP prompt library', () => {
  test('36 prompts, four per mode per grade, with stable ACAP-NNN ids', () => {
    expect(prompts).toHaveLength(36);
    expect(new Set(prompts.map((p) => p.id)).size).toBe(36);
    for (const p of prompts) expect(p.id).toMatch(/^ACAP-\d{3}$/);
    for (const mode of ['argument', 'informative', 'narrative'] as const) {
      for (const grade of [6, 7, 8] as const) {
        expect(prompts.filter((p) => p.mode === mode && p.grade === grade)).toHaveLength(4);
      }
    }
  });

  test('every prompt holds its grade, a writing task, and the passage, in the prompt box', () => {
    for (const p of prompts) {
      expect(p.prompt.startsWith(`Grade ${p.grade} ACAP Text-Dependent Writing practice`)).toBe(true);
      expect(acapWritingTask(p).length).toBeGreaterThan(40);
      expect(p.prompt.length).toBeGreaterThan(1500);
      expect(p.prompt).toContain('Passage written for Yawp!');
    }
  });

  test('argument types get their own grade; informative and narrative get grades 6 to 8', () => {
    expect(acapPromptsForKind('acap_tdw_argument_g7', prompts).map((p) => p.grade)).toEqual([7, 7, 7, 7]);
    expect(acapPromptsForKind('acap_practice_argument_g6', prompts).every((p) => p.mode === 'argument' && p.grade === 6)).toBe(true);
    expect(acapPromptsForKind('acap_tdw_informative', prompts)).toHaveLength(12);
    expect(acapPromptsForKind('acap_practice_narrative', prompts).every((p) => p.mode === 'narrative')).toBe(true);
    for (const kind of ACAP_TDW_ASSIGNMENT_TYPE_KINDS) {
      expect(acapPromptsForKind(kind, prompts).length).toBeGreaterThanOrEqual(4);
    }
    expect(acapPromptsForKind('act_writing', prompts)).toEqual([]);
  });

  test('uses no em dashes (house style)', () => {
    expect(JSON.stringify(prompts)).not.toContain('\u2014');
  });
});
