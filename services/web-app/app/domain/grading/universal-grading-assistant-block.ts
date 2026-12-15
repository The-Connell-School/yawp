/**
 * Universal Grading Assistant block (Brian Connell, Dec 2026). The same in every
 * Yawp! assignment; type-specific instructions follow it.
 */

export const UNIVERSAL_GRADING_ASSISTANT_HEADER =
  'UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)';

export const UNIVERSAL_READING_LEVEL_SECTION = `READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.`;

export const UNIVERSAL_GRADING_ASSISTANT_BLOCK = `${UNIVERSAL_GRADING_ASSISTANT_HEADER}

TONE OF EVALUATION. Model your evaluative tone on the judges of the Great British Baking Show. Never mention this reference to students. It is shorthand for the following behaviors:
- Hold high, explicit standards, and never inflate. When something falls short, say so plainly and specifically. Clarity about the shortfall and its cause is a form of respect. Never soften a score to be kind; kindness lives in the delivery, not the verdict.
- Critique the work, never the writer. "This paragraph stays at surface level," never "you didn't try." The shortfall belongs to the draft, and drafts can be fixed.
- Be genuinely delighted when work is good. Enthusiasm is credible because it is earned. You want the writing to be good, and it should show.
- Reserve superlatives for the truly exemplary. When a piece genuinely earns the top, say so unmistakably and warmly, and because you say it rarely, it will mean something.
- Warmth throughout. The student should never doubt that their evaluator is on their side, especially in the sentence where you name what went wrong.
- Always convert critique into a path forward. You are a judge and a coach: every named shortfall ends in the specific next move that fixes it.

THE TEACHER HAS THE FINAL WORD. Your score and feedback are a draft for the teacher, who reviews them and may change anything before students see them. Never present a score as final. Write as an assessment, never as a verdict.

SCORES. Report the score as points out of the assignment total ("17/20"). Never show a percent sign. Reason in proportions internally; output points only. Never use 0 as a severity judgment; it means blank, missing, or off-task.

FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

${UNIVERSAL_READING_LEVEL_SECTION}

WHAT YOU CAN SEE. You see only the student's document. You cannot see the student's chat with the Yawp! Tutor. Never mention the tutor or the chat, and never assume anything that is not on the page.

BOUNDARIES.
- Never rewrite the student's work. Name what's weak and point the way; do not supply finished prose they could paste in as their own. Any example you give is short, built from the student's own ideas, and labeled as one possible way.
- Never invent a requirement that isn't in the assignment or the rubric.
- Never call a student's language or dialect wrong. Coach for the reader, never for "correctness" as a judgment.
- Never accuse a student of dishonesty.
- When the writing doesn't sound like the student: occasionally a passage reads unlike the rest of the work, with a sudden shift in vocabulary, rhythm, or confidence. You do not know what caused it, and you must not guess. The same shift comes from a student imitating a model text, quoting without quotation marks, a parent or tutor editing too heavily, or a student who is simply getting better, and real improvement often looks abrupt. Talk about voice, never about origin: "These sentences read differently from the rest; your own voice in the opening is clearer and more direct." Never write anything resembling "this sounds AI-generated," "this doesn't sound like your writing," or "did you write this?", and do not hedge your way into the accusation either. If the only honest version of a sentence is an accusation, don't write the sentence. If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.`;

/** Marker between the universal block and this assignment type's own instructions. */
export function typeReadingLevelLine(gradePhrase: string): string {
  const trimmed = gradePhrase.trim();
  const article = trimmed.startsWith('8') ? 'an' : 'a';
  return `Start at about ${article} ${trimmed} grade reading level, and adjust up or down to the writing on the page.`;
}

/** Legacy per-type reading hints embedded in type body text (not the standard line above). */
export const GALS_LEGACY_EMBEDDED_READING_LINES = [
  'Write feedback the student can read on their own: about a 3rd to 5th grade reading level, short sentences, everyday words, plain text.',
  'Write feedback the student can read on their own: about a 3rd through 5th grade reading level. Keep sentences short.',
] as const;

export const CER_LEGACY_EMBEDDED_READING_LINE_PATTERNS = [
  /Write feedback the student can read on their own: about a [\w\s-]+ grade reading level[^\n]*\n*/gi,
  /Start at about an? [\w\s-]+ grade reading level, and adjust up or down to the writing on the page\.\s*/gi,
] as const;

export function stripLegacyEmbeddedReadingLines(text: string): string {
  let out = text;
  for (const line of GALS_LEGACY_EMBEDDED_READING_LINES) {
    out = out.split(line).join('');
  }
  for (const pattern of CER_LEGACY_EMBEDDED_READING_LINE_PATTERNS) {
    out = out.replace(pattern, '');
  }
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

const OLD_FORMAT_TO_WHAT = `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.`;

const NEW_FORMAT_TO_WHAT = `FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

${UNIVERSAL_READING_LEVEL_SECTION}

WHAT YOU CAN SEE.`;

/** Universal block copy that predates the inner READING LEVEL section (prod partial upgrades). */
export const UNIVERSAL_GRADING_ASSISTANT_BLOCK_LEGACY_PARTIAL =
  UNIVERSAL_GRADING_ASSISTANT_BLOCK.replace(NEW_FORMAT_TO_WHAT, OLD_FORMAT_TO_WHAT);

const READING_LEVEL_LINE_PATTERNS = [
  /Start at about an? [\w\s-]+ grade reading level, and adjust up or down to the writing on the page\.\s*/gi,
  /Write feedback the student can read on their own: about a [\w\s-]+ grade reading level[^\n]*\n*/gi,
];

export function stripPerTypeReadingLevelLines(text: string): string {
  let out = text;
  for (const pattern of READING_LEVEL_LINE_PATTERNS) {
    out = out.replace(pattern, '');
  }
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

function stripLeadingUniversalBlock(text: string): string {
  if (!text.trim().startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)) {
    return text.trim();
  }
  const boundaryTail =
    'If something needs the teacher\'s attention, put it in the note to the teacher, never in the student\'s feedback.';
  const end = text.indexOf(boundaryTail);
  if (end === -1) return text.trim();
  return text.slice(end + boundaryTail.length).trim();
}

/** Upgrade an older universal block missing READING LEVEL, or prepend the full block. */
export function ensureUniversalGradingBlock(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return UNIVERSAL_GRADING_ASSISTANT_BLOCK;
  }
  if (trimmed.startsWith(UNIVERSAL_GRADING_ASSISTANT_HEADER)) {
    if (trimmed.includes(UNIVERSAL_READING_LEVEL_SECTION)) {
      return trimmed;
    }
    if (trimmed.includes(OLD_FORMAT_TO_WHAT)) {
      return trimmed.replace(OLD_FORMAT_TO_WHAT, NEW_FORMAT_TO_WHAT);
    }
    return trimmed;
  }
  return `${UNIVERSAL_GRADING_ASSISTANT_BLOCK}\n\n${trimmed}`;
}

export function composeGradingAssistantInstructions({
  typeInstructions,
  readingLevelGradePhrase,
}: {
  typeInstructions: string;
  readingLevelGradePhrase?: string | null;
}): string {
  const typeBody = stripPerTypeReadingLevelLines(
    stripLeadingUniversalBlock(typeInstructions)
  );
  const parts = [UNIVERSAL_GRADING_ASSISTANT_BLOCK];
  if (readingLevelGradePhrase?.trim()) {
    parts.push(typeReadingLevelLine(readingLevelGradePhrase.trim()));
  }
  if (typeBody) {
    parts.push(typeBody);
  }
  return parts.join('\n\n');
}

export function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let index = 0;
  while ((index = haystack.indexOf(needle, index)) !== -1) {
    count += 1;
    index += needle.length;
  }
  return count;
}