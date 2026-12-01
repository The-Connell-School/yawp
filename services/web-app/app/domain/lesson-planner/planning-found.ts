/**
 * What Yawp! has found, in a sentence, while the lesson is being written
 * (Kevin, Dec 1: "little vanishing sentences of what it's found while it's
 * loading"). The progress bar says what is being looked up; these say what
 * came back: the class starters, the companion poem, the Lounge deck, and in
 * the last minute what the checks and pictures did.
 *
 * Each is a sentence a teacher reads at a glance: never a function's name,
 * never an id, and nothing at all when a lookup came back empty. Free of
 * imports, like planning-progress.ts, so it can be read anywhere.
 */
type Json = Record<string, unknown>;

const MAX_QUOTE = 70;

function quote(text: unknown, max = MAX_QUOTE): string | null {
  if (typeof text !== 'string') return null;
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return null;
  return `“${flat.length > max ? `${flat.slice(0, max - 1).replace(/[\s,;:.]+$/, '')}…` : flat}”`;
}

function parse(result: string): Json | null {
  try {
    const value = JSON.parse(result);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
  } catch {
    return null;
  }
}

const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter((item): item is Json => Boolean(item) && typeof item === 'object') : []);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** A companion's kind, as a teacher says it. */
const KIND: Record<string, string> = { poem: 'a poem', story: 'a story', essay: 'an essay', speech: 'a speech', letter: 'a letter', clip: 'a clip', chapter: 'a chapter' };

/** The sentence for a lookup that came back, or null when there is nothing worth saying. */
export function foundFromTool(name: string, result: string): string | null {
  const data = parse(result);
  if (!data || data.error) return null;
  switch (name) {
    case 'search_daily_pages_prompts':
    case 'search_short_form_prompts': {
      const prompts = list(data.prompts);
      if (!prompts.length) return null;
      const what = name === 'search_daily_pages_prompts' ? plural(prompts.length, 'class starter', 'class starters') : plural(prompts.length, 'Short Response prompt', 'Short Response prompts');
      const first = quote(prompts[0]!.prompt, 60);
      if (prompts.length === 1) return first ? `Found a ${what}: ${first}` : null;
      return first ? `Found ${prompts.length} ${what}, like ${first}` : `Found ${prompts.length} ${what}`;
    }
    case 'search_companion_texts': {
      const companions = list(data.companions);
      const first = companions[0];
      if (!first || typeof first.title !== 'string') return null;
      const kind = KIND[String(first.kind)] ?? 'a text';
      const by = typeof first.author === 'string' && first.author ? ` by ${first.author}` : '';
      const more = companions.length > 1 ? `, and ${companions.length - 1} more` : '';
      return `Found ${kind} to pair with it: ${quote(first.title)}${by}${more}`;
    }
    case 'list_lounge_materials': {
      const trainings = list(data.trainings);
      if (!trainings.length) return null;
      const first = quote(trainings[0]!.title, 50);
      return trainings.length === 1 && first ? `Found a Teacher's Lounge deck: ${first}` : `Found ${trainings.length} Teacher's Lounge decks${first ? `, like ${first}` : ''}`;
    }
    case 'read_lounge_material': {
      const title = quote(data.title, 50);
      return title ? `Reading the Lounge deck ${title}` : null;
    }
    case 'list_writing_lessons': {
      const lessons = list(data.lessons);
      if (!lessons.length) return null;
      return `Found ${lessons.length} Quick Writing ${plural(lessons.length, 'Lesson', 'Lessons')} that fit`;
    }
    case 'get_writing_lesson': {
      const title = quote(data.title, 50);
      return title ? `Reading the Quick Writing Lesson ${title}` : null;
    }
    case 'search_my_lessons': {
      const lessons = list(data.lessons);
      if (!lessons.length) return null;
      const first = quote(lessons[0]!.title, 50);
      return lessons.length === 1 && first ? `Found one of your lessons: ${first}` : `Found ${lessons.length} of your saved lessons`;
    }
    case 'read_my_lesson': {
      const title = quote(data.title, 50);
      return title ? `Reading your lesson ${title}` : null;
    }
    default:
      return null;
  }
}

/** What the checks found and did, in the last stretch: one sentence each, only for what happened. */
export type ChecksFound = {
  /** The work the quotations were checked against, and how many were found; "your pages" for the teacher's own. */
  checkedAgainst?: string | null;
  verified?: number;
  corrected?: number;
  factsCorrected?: number;
  repaired?: number;
  worldSlide?: string | null;
  exitTicketsAdded?: number;
  startersAsked?: number;
  pictures?: number;
};

export function foundFromChecks(found: ChecksFound): string[] {
  const out: string[] = [];
  const checked = (found.verified ?? 0) + (found.corrected ?? 0);
  if (found.checkedAgainst && checked) out.push(`Checked ${checked} ${plural(checked, 'quotation', 'quotations')} against ${found.checkedAgainst}`);
  if (found.corrected) out.push(`Set ${found.corrected} ${plural(found.corrected, 'quotation', 'quotations')} to the author's exact words`);
  if (found.factsCorrected) out.push(`Fixed ${found.factsCorrected} ${plural(found.factsCorrected, 'fact', 'facts')} the first draft got wrong`);
  if (found.repaired) out.push(`Tightened ${found.repaired} ${plural(found.repaired, 'part', 'parts')} of the lesson`);
  if (found.worldSlide) out.push(`Added a slide of ${found.worldSlide}`);
  if (found.startersAsked) out.push(`Asked the class ${plural(found.startersAsked, 'starter', 'starters')} as open questions`);
  if (found.exitTicketsAdded) out.push(`Added ${found.exitTicketsAdded} more exit ${plural(found.exitTicketsAdded, 'ticket', 'tickets')} to choose from`);
  if (found.pictures) out.push(`Found ${found.pictures} ${plural(found.pictures, 'picture', 'pictures')} for the slides`);
  return out;
}
