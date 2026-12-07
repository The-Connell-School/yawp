import { describe, expect, test } from 'bun:test';
import {
  CATCHPHRASE_LIMIT,
  DOING_REAL_WORK_PATTERN,
  HOLLOW_AFFIRMATIONS_PATTERN,
  NO_REPEATED_OPENERS_LINE,
  applyHollowPraisePatch,
  patchTutorHollowPraise,
} from './patch-tutor-hollow-praise';

// The three anchor passages exactly as they appear in a 2026-11-30 paste,
// wrapped in a school layer the patch must not touch.
const PASTED_BLOCK = [
  '**WHO YOU ARE.** You are the Yawp! Tutor.',
  "**CONTINUITY: ONE CONVERSATION.** Praise a thing once, when it's new; don't re-discover it on every pass. Most responses should simply continue, the way a person sitting at the table with them would.",
  '- "THAT is [amazing / great / beautiful writing]!" right after a line that lands.',
  '**NO AI TELLS.** Never use these five patterns: (5) ... such as "That last line tells us why the move mattered to you." Never use em dashes.',
  '',
  'ST. JOE\'S PREP LAYER. Keep it about the Prep.',
].join('\n');

describe('applyHollowPraisePatch', () => {
  test('makes all three insertions and leaves everything else alone', () => {
    const result = applyHollowPraisePatch(PASTED_BLOCK);
    expect(result.applied).toEqual([
      'hollow-affirmations',
      'no-repeated-openers',
      'catchphrase-limit',
    ]);
    expect(result.needsManual).toEqual([]);
    expect(result.text).toContain('Never use these six patterns');
    expect(result.text).toContain(
      `why the move mattered to you."${HOLLOW_AFFIRMATIONS_PATTERN} Never use em dashes.`
    );
    expect(result.text).toContain(
      `sitting at the table with them would.${NO_REPEATED_OPENERS_LINE}`
    );
    expect(result.text).toContain(CATCHPHRASE_LIMIT);
    expect(result.text).toContain("ST. JOE'S PREP LAYER. Keep it about the Prep.");
    expect(result.text).toContain('**WHO YOU ARE.** You are the Yawp! Tutor.');
  });

  test('a school layer that quotes an anchor sentence makes that patch skip, not edit the layer', () => {
    const quoted = `${PASTED_BLOCK}\nSCHOOL NOTE: "THAT is great!" right after a line that lands.`;
    const result = applyHollowPraisePatch(quoted);
    expect(result.needsManual).toEqual(['catchphrase-limit']);
    expect(result.text.endsWith('SCHOOL NOTE: "THAT is great!" right after a line that lands.')).toBe(true);
  });

  test('is idempotent: a second run changes nothing', () => {
    const once = applyHollowPraisePatch(PASTED_BLOCK).text;
    const twice = applyHollowPraisePatch(once);
    expect(twice.applied).toEqual([]);
    expect(twice.alreadyPresent).toHaveLength(3);
    expect(twice.text).toBe(once);
  });

  test('falls back to the older CONTINUITY ending', () => {
    const older = PASTED_BLOCK.replace(
      ' Most responses should simply continue, the way a person sitting at the table with them would.',
      ''
    );
    const result = applyHollowPraisePatch(older);
    expect(result.applied).toContain('no-repeated-openers');
    expect(result.text).toContain(
      `don't re-discover it on every pass.${NO_REPEATED_OPENERS_LINE}`
    );
  });

  test('reports a patch for manual paste when its anchor is missing, and does not guess', () => {
    const preNov30 = PASTED_BLOCK.replace('Never use these five patterns', 'Never use these four patterns');
    const result = applyHollowPraisePatch(preNov30);
    expect(result.needsManual).toEqual(['hollow-affirmations']);
    expect(result.text).not.toContain('hollow affirmations');
    expect(result.applied).toEqual(['no-repeated-openers', 'catchphrase-limit']);
  });

  test('skips a patch whose anchor appears twice', () => {
    const doubled = `${PASTED_BLOCK}\n- "THAT is great!" right after a line that lands.`;
    expect(applyHollowPraisePatch(doubled).needsManual).toEqual(['catchphrase-limit']);
  });
});

describe('older pastes and St. Joe\'s lines', () => {
  test('a four-pattern paste gets patterns (5) and (6) together', () => {
    const fourPattern = PASTED_BLOCK.replace(
      '**NO AI TELLS.** Never use these five patterns: (5) ... such as "That last line tells us why the move mattered to you." Never use em dashes.',
      '**NO AI TELLS.** Never use these four patterns: (4) negative parallelism, such as "That\'s not a ___ problem. It\'s a ___ problem." Never use em dashes.'
    );
    const result = applyHollowPraisePatch(fourPattern);
    expect(result.applied).toContain('hollow-affirmations');
    expect(result.text).toContain('Never use these six patterns');
    expect(result.text).toContain(
      `It's a ___ problem."${DOING_REAL_WORK_PATTERN}${HOLLOW_AFFIRMATIONS_PATTERN} Never use em dashes.`
    );
  });

  test('swaps a St. Joe\'s example line in a step box with no universal block', () => {
    const stepBox = 'SCHOOL STEP. Keep it about the Prep.\nTutor: That\'s the moment. Last piece: was that belief true?\nNo yapping.';
    const result = applyHollowPraisePatch(stepBox);
    expect(result.applied).toEqual(['sjp-part1-moment-example']);
    expect(result.needsManual).toEqual([]);
    expect(result.text).toBe(
      'SCHOOL STEP. Keep it about the Prep.\nTutor: You didn\'t even open your notes? Ha! That shows exactly who you were in August. Last piece: was that belief true?\nNo yapping.'
    );
  });

  test('leaves a box with neither a universal block nor a St. Joe\'s line untouched', () => {
    const other = 'Some other school\'s step instructions.';
    const result = applyHollowPraisePatch(other);
    expect(result).toEqual({ text: other, applied: [], alreadyPresent: [], needsManual: [] });
  });
});

describe('patchTutorHollowPraise', () => {
  type FakeRow = { id: string; title: string; tutorInstructions: string | null };
  function fakePrisma(byTable: Partial<Record<'assignmentType' | 'assignmentModule' | 'assignmentModuleInstruction', FakeRow[]>>) {
    const updates: { table: string; id: string; text: string }[] = [];
    const delegate = (table: 'assignmentType' | 'assignmentModule' | 'assignmentModuleInstruction') => ({
      findMany: async () => byTable[table] ?? [],
      update: async (args: unknown) => {
        const { where, data } = args as { where: { id: string }; data: { tutorInstructions: string } };
        updates.push({ table, id: where.id, text: data.tutorInstructions });
      },
    });
    return {
      updates,
      client: {
        assignmentType: delegate('assignmentType'),
        assignmentModule: delegate('assignmentModule'),
        assignmentModuleInstruction: delegate('assignmentModuleInstruction'),
      },
    };
  }

  const tables = {
    assignmentType: [
      { id: 'a', title: "St. Joe's Looking Back", tutorInstructions: PASTED_BLOCK },
      { id: 'b', title: 'Thesis-Driven Essay', tutorInstructions: PASTED_BLOCK },
      { id: 'c', title: 'Old paste', tutorInstructions: 'NO AI TELLS. Never use these three patterns.' },
    ],
    assignmentModule: [
      { id: 'm', title: 'Part 1', tutorInstructions: "Tutor: That's the moment. Last piece: was that belief true?" },
    ],
  };

  test('dry run writes nothing but reports what it would do', async () => {
    const { client, updates } = fakePrisma(tables);
    const report = await patchTutorHollowPraise(client, { apply: false });
    expect(updates).toEqual([]);
    expect(report.patched.map((r) => r.id)).toEqual(['a', 'b', 'm']);
    expect(report.needsManual.map((r) => r.id)).toEqual(['c']);
  });

  test('--apply writes only the patched boxes, in the right table', async () => {
    const { client, updates } = fakePrisma(tables);
    await patchTutorHollowPraise(client, { apply: true });
    expect(updates.map((u) => `${u.table}:${u.id}`)).toEqual([
      'assignmentType:a',
      'assignmentType:b',
      'assignmentModule:m',
    ]);
    expect(updates[0].text).toContain(HOLLOW_AFFIRMATIONS_PATTERN);
  });

  test('a second run finds everything already current', async () => {
    const patch = (rows: FakeRow[]) =>
      rows.map((r) => ({ ...r, tutorInstructions: applyHollowPraisePatch(r.tutorInstructions ?? '').text }));
    const { client, updates } = fakePrisma({
      assignmentType: patch(tables.assignmentType.slice(0, 2)),
      assignmentModule: patch(tables.assignmentModule),
    });
    const report = await patchTutorHollowPraise(client, { apply: true });
    expect(updates).toEqual([]);
    expect(report.patched).toEqual([]);
    expect(report.alreadyCurrent.map((r) => r.id)).toEqual(['a', 'b', 'm']);
  });
});
