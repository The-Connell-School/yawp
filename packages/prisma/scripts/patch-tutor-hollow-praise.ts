/**
 * One-time patch: bring every pasted copy of the Universal Yawp! Tutor block
 * up to the 2026-12-07 wording (Brian's hollow-praise rules), in place, and
 * fix the St. Joe's Prep "Looking Back, Looking Forward" example lines that
 * taught the Tutor those habits.
 *
 * Live assignments carry their own pasted copies of the universal block,
 * usually in AssignmentType.tutorInstructions (the "General Tutor
 * Instructions" box) and sometimes at the top of a module or step box, each
 * followed by school or course layers. Re-seeding would overwrite those
 * layers, so this script only swaps exact sentences and leaves every other
 * character alone:
 *
 *   1. NO AI TELLS gains pattern (6), hollow affirmations ("That's yours,"
 *      "And you named it," "That's the moment"). Older pastes that stop at
 *      four patterns also get pattern (5), "doing real work" praise.
 *   2. CONTINUITY gains a line against repeated openers ("Here's what I want
 *      to know"), re-praising, and re-asking answered questions.
 *   3. The "THAT is [amazing...]" catchphrase is limited to its own words.
 *   4. Seven St. Joe's Prep example lines are replaced with Brian's approved
 *      rewrites. Each is a sentence that exists only in that pack.
 *
 * A change is made only when its anchor sentence appears exactly once in the
 * box and the new wording isn't already there, so a school layer that happens
 * to quote an anchor is never edited; the change is reported instead. Boxes
 * where a universal anchor is missing (an older or hand-edited paste) are
 * listed for a manual paste rather than guessed at.
 *
 * Dry run (default, writes nothing):
 *   cd packages/prisma && DATABASE_URL=... bun run scripts/patch-tutor-hollow-praise.ts
 * Apply:
 *   cd packages/prisma && DATABASE_URL=... bun run scripts/patch-tutor-hollow-praise.ts --apply
 */

export const DOING_REAL_WORK_PATTERN =
  '; (5) stock praise that says a sentence or word is working hard, such as "That sentence is doing real work," "doing the heavy lifting," "doing a lot of work here," or "pulling its weight." When part of the student\'s writing works, say plainly what it does for the reader instead, such as "That last line tells us why the move mattered to you."';

export const HOLLOW_AFFIRMATIONS_PATTERN =
  ' (6) hollow affirmations: a short line that points at what the student said and stamps it as important without saying why, such as "That\'s yours," "And it\'s yours," "And you named it," "That\'s the moment," "THAT is the moment right there," "That\'s the change, right there," "That\'s not a small thing," "That\'s a real story," or "Now we\'re getting somewhere." Either react plainly and say why, or skip the praise and ask the next question. For example, instead of "A 100 on that Latin quiz. THAT is the moment right there," say "A 100 on a Latin vocab quiz? That\'s amazing. And it shows real change from the kid who thought he might fail out in August." Many turns need no praise at all.';

export const NO_REPEATED_OPENERS_LINE =
  ' Don\'t repeat yourself from turn to turn. Don\'t open replies with the same frame, such as "Here\'s what I want to know," "Here\'s what I want you to add," or "Here\'s the one thing missing." Just ask the question. Once you\'ve praised or quoted something (a grade, a line from earlier), don\'t bring it back to praise it again. Once the student answers a question, don\'t ask it again in new words. Build on the answer.';

export const CATCHPHRASE_LIMIT =
  'right after a line the student wrote that lands. Only with those words, and never to point at a fact or a moment ("THAT is the moment").';

type Replacement = { anchor: string; replacement: string };

type PatchDefinition = {
  name: string;
  // Present once the patch has been applied, so a second run is a no-op.
  marker: string;
  // Universal patches are expected in every pasted universal block, so a
  // missing anchor there means "paste by hand". Line patches only exist in one
  // pack, so a missing anchor just means "not this box".
  scope: 'universal' | 'line';
  // Every replacement must find its anchor exactly once, or the patch is
  // skipped. Alternatives are tried in order; the first that fits wins.
  alternatives: Replacement[][];
};

const UNIVERSAL_PATCHES: PatchDefinition[] = [
  {
    name: 'hollow-affirmations',
    marker: '(6) hollow affirmations',
    scope: 'universal',
    alternatives: [
      [
        { anchor: 'Never use these five patterns', replacement: 'Never use these six patterns' },
        {
          anchor: 'why the move mattered to you."',
          replacement: `why the move mattered to you."${HOLLOW_AFFIRMATIONS_PATTERN}`,
        },
      ],
      // Pastes from before 2026-11-30 (e.g., the Thesis-Driven Essay) stop at
      // four patterns; they get (5) and (6) together.
      [
        { anchor: 'Never use these four patterns', replacement: 'Never use these six patterns' },
        {
          anchor: 'It\'s a ___ problem." Never use em dashes.',
          replacement: `It's a ___ problem."${DOING_REAL_WORK_PATTERN}${HOLLOW_AFFIRMATIONS_PATTERN} Never use em dashes.`,
        },
      ],
    ],
  },
  {
    name: 'no-repeated-openers',
    marker: "Don't repeat yourself from turn to turn.",
    scope: 'universal',
    alternatives: [
      [
        {
          anchor: 'sitting at the table with them would.',
          replacement: `sitting at the table with them would.${NO_REPEATED_OPENERS_LINE}`,
        },
      ],
      // Older CONTINUITY wording (e.g., the St. Joe's Daily Pages pack) ends
      // on this sentence instead.
      [
        {
          anchor: "don't re-discover it on every pass.",
          replacement: `don't re-discover it on every pass.${NO_REPEATED_OPENERS_LINE}`,
        },
      ],
    ],
  },
  {
    name: 'catchphrase-limit',
    marker: 'never to point at a fact or a moment',
    scope: 'universal',
    alternatives: [
      [{ anchor: 'right after a line that lands.', replacement: CATCHPHRASE_LIMIT }],
    ],
  },
];

// St. Joe's Prep "Looking Back, Looking Forward" (Rocchi) example lines,
// approved by Brian 2026-12-07.
const SJP_LINE_FIXES: [string, string, string][] = [
  [
    'sjp-diamond-example',
    '"That\'s a diamond. The moment you realized the test wasn\'t the problem, your studying was. That\'s the kind of moment this essay is built on."',
    '"That\'s a diamond: the night you figured out your studying was the problem. Part 2 is built on moments like that."',
  ],
  [
    'sjp-done-example',
    'it was how you studied. That\'s a real story, and it\'s yours."',
    'it was how you studied. That turn is what Part 2 is about."',
  ],
  [
    'sjp-real-change-example',
    'Tutor: That\'s a real change, and you said it straight. Take me back',
    'Tutor: Lazy in August, studying more now. Take me back',
  ],
  [
    'sjp-getting-somewhere-example',
    'Tutor: Now we\'re getting somewhere. What went through',
    'Tutor: A 64 on the first bio test. What went through',
  ],
  [
    'sjp-whole-week-example',
    'A whole week. That\'s real, and a lot of guys here have felt it.',
    'A whole week. A lot of guys here have sat on a grade like that.',
  ],
  [
    'sjp-part1-moment-example',
    'Tutor: That\'s the moment. Last piece: was that belief true?',
    'Tutor: You didn\'t even open your notes? Ha! That shows exactly who you were in August. Last piece: was that belief true?',
  ],
  [
    'sjp-small-thing-example',
    'That\'s not a small thing to learn. Be proud of yourself.',
    'Be proud of yourself.',
  ],
];

const LINE_PATCHES: PatchDefinition[] = SJP_LINE_FIXES.map(([name, anchor, replacement]) => ({
  name,
  marker: replacement,
  scope: 'line',
  alternatives: [[{ anchor, replacement }]],
}));

const ALL_PATCHES = [...UNIVERSAL_PATCHES, ...LINE_PATCHES];

function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

export type HollowPraisePatchResult = {
  text: string;
  applied: string[];
  alreadyPresent: string[];
  needsManual: string[];
};

export function applyHollowPraisePatch(input: string): HollowPraisePatchResult {
  let text = input;
  const result: HollowPraisePatchResult = { text, applied: [], alreadyPresent: [], needsManual: [] };
  const hasUniversalBlock = input.includes('NO AI TELLS');

  for (const patch of ALL_PATCHES) {
    if (patch.scope === 'universal' && !hasUniversalBlock) continue;
    if (patch.scope === 'universal' && text.includes(patch.marker)) {
      result.alreadyPresent.push(patch.name);
      continue;
    }
    const fit = patch.alternatives.find((replacements) =>
      replacements.every(({ anchor }) => countOccurrences(text, anchor) === 1)
    );
    if (!fit) {
      const anchorSeen = patch.alternatives.some((replacements) =>
        replacements.some(({ anchor }) => text.includes(anchor))
      );
      // A line patch with no anchor at all simply isn't for this box.
      if (patch.scope === 'universal' || anchorSeen) result.needsManual.push(patch.name);
      continue;
    }
    for (const { anchor, replacement } of fit) {
      text = text.replace(anchor, () => replacement);
    }
    result.applied.push(patch.name);
  }

  result.text = text;
  return result;
}

export type TutorInstructionTable =
  | 'assignmentType'
  | 'assignmentModule'
  | 'assignmentModuleInstruction';

const TABLES: TutorInstructionTable[] = [
  'assignmentType',
  'assignmentModule',
  'assignmentModuleInstruction',
];

// A box is a candidate if it holds a universal block or any St. Joe's line.
const CANDIDATE_NEEDLES = ['NO AI TELLS', ...SJP_LINE_FIXES.map(([, anchor]) => anchor)];

type Row = { id: string; title: string; tutorInstructions: string | null };

type TableDelegate = {
  findMany: (args: unknown) => Promise<Row[]>;
  update: (args: unknown) => Promise<unknown>;
};

export type HollowPraisePrismaClient = Record<TutorInstructionTable, TableDelegate>;

type ReportRow = { table: TutorInstructionTable; id: string; title: string };

export type HollowPraiseRunReport = {
  patched: (ReportRow & { applied: string[] })[];
  alreadyCurrent: ReportRow[];
  needsManual: (ReportRow & { missing: string[] })[];
};

export async function patchTutorHollowPraise(
  prisma: HollowPraisePrismaClient,
  { apply }: { apply: boolean }
): Promise<HollowPraiseRunReport> {
  const report: HollowPraiseRunReport = { patched: [], alreadyCurrent: [], needsManual: [] };

  for (const table of TABLES) {
    const rows = await prisma[table].findMany({
      where: {
        OR: CANDIDATE_NEEDLES.map((needle) => ({ tutorInstructions: { contains: needle } })),
      },
      select: { id: true, title: true, tutorInstructions: true },
      orderBy: { id: 'asc' },
    });

    for (const row of rows) {
      if (!row.tutorInstructions) continue;
      const result = applyHollowPraisePatch(row.tutorInstructions);
      const where = { table, id: row.id, title: row.title };

      if (result.applied.length > 0) {
        if (apply) {
          await prisma[table].update({
            where: { id: row.id },
            data: { tutorInstructions: result.text },
          });
        }
        report.patched.push({ ...where, applied: result.applied });
      } else if (result.needsManual.length === 0) {
        report.alreadyCurrent.push(where);
      }
      if (result.needsManual.length > 0) {
        report.needsManual.push({ ...where, missing: result.needsManual });
      }
    }
  }

  return report;
}

if (import.meta.main) {
  const apply = process.argv.includes('--apply');
  const { createPrismaClient } = await import('./local-dev/connection');
  const prisma = createPrismaClient();
  const report = await patchTutorHollowPraise(
    prisma as unknown as HollowPraisePrismaClient,
    { apply }
  );

  const verb = apply ? 'Patched' : 'Would patch';
  console.log(`${verb} ${report.patched.length} tutor instruction box(es):`);
  for (const row of report.patched) {
    console.log(`  [${row.table}] ${row.title} (${row.id}): ${row.applied.join(', ')}`);
  }
  console.log(`Already current: ${report.alreadyCurrent.length}`);
  for (const row of report.alreadyCurrent) console.log(`  [${row.table}] ${row.title} (${row.id})`);
  console.log(`Need a manual paste: ${report.needsManual.length}`);
  for (const row of report.needsManual) {
    console.log(`  [${row.table}] ${row.title} (${row.id}): ${row.missing.join(', ')}`);
  }
  if (!apply) console.log('Dry run only. Re-run with --apply to write.');

  await prisma.$disconnect();
}
