/**
 * How a full lesson opens (Brian's run 3, item 3).
 *
 * "I have everything I need. Here's the plan." told the teacher nothing. The
 * app says what to do with a full lesson, in its own words, every time, and
 * drops the model's throat-clearing above the plan.
 */
export const FULL_LESSON_FRAMING =
  "Here's a full lesson. You don't have to use all of it. Give it a quick read first, then add the pieces you want to your stack, or take the whole thing.";

const PREAMBLE =
  /^\s*(?:i (?:have|['’]ve got) everything i need|here['’]?s (?:the|your) (?:plan|lesson)|got it|perfect|great|okay|ok|alright|sounds good)\b[^\n]*$/i;

/**
 * The planner narrating its own shopping (Kevin, Dec 6): "The class starter is
 * already specified by the teacher, and the Lounge holds nothing for this
 * novel's context. I'll build the full lesson." What it checked, what it did
 * not find and what it is about to do are not the lesson.
 */
const NARRATION = [
  // What the Lounge had or lacked; the library or catalog only when it lacked.
  /\b(?:teacher['’]?s\s+)?lounge\b[^\n]*\b(?:nothing|holds|has|had|didn['’]t|doesn['’]t|fits?)\b/i,
  /\b(?:library|catalog(?:ue)?)\b[^\n]*\b(?:has nothing|holds nothing|had nothing|didn['’]t have|doesn['’]t have|no match)/i,
  /\bnothing\s+(?:in|from)\s+the\s+(?:teacher['’]?s\s+)?(?:lounge|library|catalog)/i,
  // What the teacher already settled, said back to them.
  /\balready\s+(?:specified|chosen|picked|set|given|decided)\s+(?:by|in)\b/i,
  // What the planner is about to do.
  /^\s*(?:i['’]ll|i\s+will|i['’]m\s+going\s+to|let\s+me|now\s+i['’]ll)\s+(?:build|write|make|put\s+together|draft|plan)\b/i,
];

function isNarration(line: string): boolean {
  return NARRATION.some((pattern) => pattern.test(line));
}

const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

/** The reply without the lines of preamble before its first heading. */
export function stripPlanPreamble(text: string): string {
  const lines = text.split('\n');
  let index = 0;
  let dropped = false;
  while (index < lines.length) {
    const line = lines[index]!;
    if (!line.trim() || (dropped && RULE.test(line))) {
      index += 1;
      continue;
    }
    if (/^\s{0,3}#/.test(line) || !(PREAMBLE.test(line) || isNarration(line))) break;
    dropped = true;
    index += 1;
  }
  return index && dropped ? lines.slice(index).join('\n').replace(/^\n+/, '') : text;
}
