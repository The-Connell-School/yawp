// The Exit Ticket assignment type.
//
// Daily Pages is open-ended: the student writes, and the teacher reads for
// effort. An exit ticket does the opposite job — it is the short piece of
// writing at the end of a lesson that tells the teacher whether the lesson
// landed. So the teacher does not write a prompt here at all. They answer two
// questions in the creation sheet and the student-facing prompt is composed
// from the answers, which keeps every exit ticket in the product phrased the
// same way and keeps "what was this checking?" recoverable later.
//
// Both shapes are writing. Neither is multiple choice, and nothing here is
// auto-scored: the point is to read what the student actually says.
//
// This module is imported by the creation sheet as well as by the server, so
// it stays free of database and framework imports.

import {
  EXIT_TICKET_ACTIVITIES,
  EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH,
  EXIT_TICKET_STARTERS,
  DEFAULT_EXIT_TICKET_STARTER,
  exitTicketActivityKind,
  exitTicketActivityOption,
  exitTicketCloser,
  exitTicketOffersQuestionsLine,
  EXIT_TICKET_QUESTIONS_LINE,
  exitTicketStarterOption,
  composeExplainConceptPrompt,
  normalizeExitTicketPromptText,
  type ExitTicketActivity,
  type ExitTicketStarter,
} from './exit-ticket-activities';

export * from './exit-ticket-activities';

/** The `AssignmentType.kind` Exit Ticket rows carry. */
export const EXIT_TICKET_ASSIGNMENT_TYPE_KIND = 'exit_ticket';

/** Bumped only if a stored config ever has to be read two ways at once. */
export const EXIT_TICKET_CONFIG_SCHEMA_VERSION = 1 as const;

/**
 * `basic` is the standard end-of-lesson check, worded the same for every
 * lesson. `specific` names what the teacher wants evidence of.
 */
export const EXIT_TICKET_MODES = ['basic', 'specific'] as const;
export type ExitTicketMode = (typeof EXIT_TICKET_MODES)[number];

/** What the sheet opens on: the one-click option, not the one with fields. */
export const DEFAULT_EXIT_TICKET_MODE: ExitTicketMode = 'basic';

/**
 * How a teacher thinks about the choice. A reflection asks how the lesson
 * landed and has no answer to get wrong; a check asks for evidence of one
 * specific thing. Each maps onto exactly one stored mode, so the kind is a
 * name for the choice rather than a second switch that could disagree.
 */
export const EXIT_TICKET_KINDS = ['reflection', 'check'] as const;
export type ExitTicketKind = (typeof EXIT_TICKET_KINDS)[number];

/** The quick option: an ungraded reflection needs nothing but a title. */
export const DEFAULT_EXIT_TICKET_KIND: ExitTicketKind = 'reflection';

export type ExitTicketKindOption = {
  value: ExitTicketKind;
  label: string;
  /** One short line. The longer explanation sits behind a disclosure. */
  helperText: string;
};

export const EXIT_TICKET_KIND_OPTIONS: ExitTicketKindOption[] = [
  {
    value: 'reflection',
    label: 'Reflection',
    helperText: 'Open-ended: what landed, what stuck, what is still unclear.',
  },
  {
    value: 'check',
    label: 'Check for understanding',
    helperText: 'Ask for evidence of one specific thing from today.',
  },
];

const MODE_FOR_KIND: Record<ExitTicketKind, ExitTicketMode> = {
  reflection: 'basic',
  check: 'specific',
};

export function exitTicketModeForKind(kind: ExitTicketKind): ExitTicketMode {
  return MODE_FOR_KIND[kind];
}

export function exitTicketKindForMode(mode: ExitTicketMode): ExitTicketKind {
  return mode === 'specific' ? 'check' : 'reflection';
}

function parseExitTicketKind(
  value: string | null | undefined
): ExitTicketKind | null {
  return EXIT_TICKET_KINDS.includes(value as ExitTicketKind)
    ? (value as ExitTicketKind)
    : null;
}

/**
 * Long enough for "the difference between a theme and a topic", short
 * enough that the field cannot quietly become a second prompt box — the
 * composed sentence has to stay readable to a student.
 */
export const EXIT_TICKET_TOPIC_MAX_LENGTH = 200;

/**
 * An exit ticket checks what the student understands on their own. A tutor in
 * the document would be answering the question for them, so the per-assignment
 * tutor toggle starts off for this type where it starts on for every other.
 */
export const EXIT_TICKET_TUTOR_ENABLED_DEFAULT = false;

/**
 * An exit ticket is read to find out whether the lesson landed, so it starts
 * as a feedback-only check: the assistant still reads every response and
 * scores understanding, but nothing lands in the gradebook. A teacher who
 * wants points chooses them deliberately.
 */
export const EXIT_TICKET_SUBMIT_FOR_GRADE_DEFAULT = false;

/**
 * What an exit ticket is worth when a teacher does grade it. Five minutes of
 * writing is not a hundred-point assignment, and the product default of 100
 * would quietly make one lesson check outweigh an essay.
 */
/** Default for new exit tickets while legacy four-band grading is active. */
export const EXIT_TICKET_DEFAULT_POINT_VALUE = 10;

/** Default point total under the Reflection / Check assistants when v2 grading is on. */
export const EXIT_TICKET_V2_DEFAULT_POINT_VALUE = 5;

/** Notes, not lesson plans: long enough for a paragraph each. */
export const EXIT_TICKET_LESSON_NOTE_MAX_LENGTH = 1000;

/**
 * What the teacher can tell us about the lesson the ticket closes. Students
 * never see any of it — "what they absolutely should mention" is the answer
 * key — so none of it is composed into the prompt. It is stored beside the
 * ticket for whoever reads the responses.
 */
export type ExitTicketLessonNotes = {
  mainPoints: string;
  mustMention: string;
  watchFor: string;
};

export type ExitTicketLessonNoteField = {
  key: keyof ExitTicketLessonNotes;
  label: string;
  helperText: string;
  placeholder: string;
};

export const EXIT_TICKET_LESSON_NOTE_FIELDS: ExitTicketLessonNoteField[] = [
  {
    key: 'mainPoints',
    label: 'Main points of the lesson',
    helperText: 'What today was actually about, in a sentence or two.',
    placeholder:
      'e.g., A topic is what a book is about in a word \u2014 loneliness. A theme is what the book says about it: that loneliness makes people careless with each other.',
  },
  {
    key: 'mustMention',
    label: 'What they absolutely should mention',
    helperText:
      'The one thing a response cannot leave out and still show understanding.',
    placeholder:
      'e.g., That a theme has to make a claim, not just name a subject.',
  },
  {
    key: 'watchFor',
    label: 'Mix-ups to watch for',
    helperText: 'The wrong turn students usually take with this.',
    placeholder: 'e.g., Using “theme” and “topic” interchangeably.',
  },
];

/**
 * The v3 form's one optional note, stored as `mainPoints` so the grader, the
 * class summary and the tutor read it where they already read the lesson.
 */
export const EXIT_TICKET_V3_CONTEXT_FIELD: ExitTicketLessonNoteField = {
  key: 'mainPoints',
  label: 'Anything Yawp! should know to give useful feedback?',
  helperText: 'Students don’t see this.',
  placeholder: 'e.g., What you covered in class today',
};

/**
 * How pointed the reading of this ticket can be, given what the teacher has
 * told us. A vague exit ticket is a real choice and often a good one — it
 * catches what you did not think to ask about. But nothing can be judged
 * against a target that was never named, so this is stated plainly in the form
 * rather than left for a teacher to discover from disappointing results.
 */
export function exitTicketTargetingHint(
  lessonNotes: ExitTicketLessonNotes | null | undefined
): string {
  const filled = lessonNotes
    ? EXIT_TICKET_LESSON_NOTE_FIELDS.filter(
        (field) => lessonNotes[field.key].trim().length > 0
      ).length
    : 0;

  if (filled === 0) {
    return 'Nothing here yet. Responses will be read on their own terms — open-ended, and good for catching what you did not think to ask about.';
  }
  if (filled < EXIT_TICKET_LESSON_NOTE_FIELDS.length) {
    return 'Good. Every box you fill in gives the reading of these responses something more specific to look for.';
  }
  return 'All three filled in. This is as targeted as an exit ticket gets: responses can be read against what you actually taught.';
}

/**
 * Whether the lesson notes start open. A specific ticket already has the
 * teacher naming what they are checking, so asking what the lesson covered is
 * the natural next question. A basic ticket is meant to be one click.
 */
export function defaultExitTicketLessonNotesEnabled(
  mode: ExitTicketMode
): boolean {
  return mode === 'specific';
}

/**
 * Whether the thing being checked for has a right answer.
 *
 * The teacher has to answer this, because the grader cannot infer it from a
 * topic and the cost of guessing wrong falls on the student: told they are
 * incorrect for a reading that was defensible all along. There is no default
 * on the form for the same reason.
 */
export const EXIT_TICKET_ANSWER_TYPES = ['objective', 'subjective'] as const;

export type ExitTicketAnswerType = (typeof EXIT_TICKET_ANSWER_TYPES)[number];

/**
 * What a stored ticket means when it never answered the question. Only rows
 * written before this field existed land here, and they read as subjective:
 * a ticket that never claimed a right answer must not be graded as though it
 * had one.
 */
export const EXIT_TICKET_ANSWER_TYPE_FALLBACK: ExitTicketAnswerType =
  'subjective';

export type ExitTicketAnswerTypeOption = {
  value: ExitTicketAnswerType;
  label: string;
  helperText: string;
};

export const EXIT_TICKET_ANSWER_TYPE_OPTIONS: ExitTicketAnswerTypeOption[] = [
  {
    value: 'objective',
    label: 'Yes — there is a right answer',
    helperText:
      'A response that contradicts it is wrong, and will be told so plainly.',
  },
  {
    value: 'subjective',
    label: 'No — more than one answer can be right',
    helperText:
      'Judged on the reasoning and what it is anchored to, never on landing where you would have. A defensible answer you did not expect is still a good answer.',
  },
];

/** One line under "Is there a correct answer?" on the builder (Brian, Oct 31). */
export const EXIT_TICKET_ANSWER_TYPE_HELPER_TEXT =
  'Say yes and fill in the acceptable answer(s). Say no and responses are graded on effort and overall quality.';

export function exitTicketAnswerType(
  value: string | null | undefined
): ExitTicketAnswerType | null {
  return EXIT_TICKET_ANSWER_TYPES.includes(value as ExitTicketAnswerType)
    ? (value as ExitTicketAnswerType)
    : null;
}

/**
 * Kept deliberately short. Six focuses made the teacher choose between options
 * that overlapped, and an exit ticket is a five-minute check — the choice has
 * to be quicker than writing the prompt would have been.
 */
export type ExitTicketFocus =
  | 'explain-concept'
  | 'ask-question'
  | 'understand-text';

export type ExitTicketFocusOption = {
  value: ExitTicketFocus;
  /** The dropdown row. */
  label: string;
  /** Shown under the dropdown, so the teacher can tell the options apart. */
  helperText: string;
  /** The topic field's placeholder, phrased to fit this option's sentence. */
  topicPlaceholder: string;
  /** `{topic}` is replaced with what the teacher typed. */
  template: string;
  /**
   * The sentence for a topic that is a clause ("what the frame narrative
   * does in Chapter 1"), when `template` only reads with a noun ("the
   * poem"). See `exitTicketFocusSentence`.
   */
  clauseTemplate?: string;
  /**
   * Retired 2026-11-17. The grading assistant does not read this. Kept so the
   * current builder and its tests still typecheck. Do not paste it into a prompt.
   */
  gradingCriteria: string;
};

/**
 * The kinds of understanding an exit ticket can check for. Each one is a
 * sentence with a hole in it: the teacher picks the sentence and fills the
 * hole, rather than writing a prompt from scratch at the end of a class.
 */
export const EXIT_TICKET_FOCUS_OPTIONS: ExitTicketFocusOption[] = [
  {
    value: 'explain-concept',
    label: 'Explain a concept',
    helperText:
      'Can they put the idea in their own words instead of repeating yours?',
    topicPlaceholder: 'e.g., how to work a quotation into your own sentence',
    template: 'In your own words, explain {topic}.',
    gradingCriteria:
      'Judge whether the student can restate the idea in their own words and whether their explanation would genuinely help someone who missed the lesson. Fluent phrasing borrowed from the teacher or the textbook, with nothing showing the student has made the idea theirs, is names it only however polished it sounds.',
  },
  {
    value: 'ask-question',
    label: 'Ask a question',
    helperText:
      'What do they still want to know? A good question shows what they already have.',
    topicPlaceholder: 'e.g., semicolons',
    template:
      'What is one question you still have about {topic}? Ask the real one — the thing you would actually want answered — and say what you have already worked out that led you to it.',
    gradingCriteria:
      'The student was asked for a question, so not knowing something is the task here and never a failure. Judge what the question reveals rather than whether they were confident: a question that could only be asked by someone who followed the lesson is strong evidence of understanding, and one that could have been asked before the lesson began is weak evidence of it. Look for what they say they had already worked out. Never score a response down for admitting they do not know something.',
  },
  {
    value: 'understand-text',
    label: 'Understand a text or source',
    helperText: 'Did they read it closely, or just get the gist?',
    topicPlaceholder: 'e.g., the second stanza of the poem',
    template:
      'What is {topic} actually saying? Put it in your own words, then point to what in it made you read it that way.',
    // "What is what Macbeth's first aside reveals … actually saying?" (Nov 22
    // review): a clause cannot follow "What is".
    clauseTemplate:
      'In your own words, explain {topic}. Then point to what in the text made you read it that way.',
    gradingCriteria:
      'Judge whether the reading is the student’s own and whether it is anchored to the source. Look for both: a restatement in their own words, and them pointing at what in the text produced that reading. A plausible summary with nothing pointed at is partly there.',
  },
];

/**
 * A topic written as a clause ("what the frame narrative does in Chapter 1",
 * "how Edwards persuades", "why Odysseus shouts his name") rather than a noun
 * ("the poem"). The planner writes clauses as often as nouns.
 */
const CLAUSE_TOPIC = /^(?:what|how|why|whether|who|whom|whose|where|when|which|if)\b(?!['’])/i;

export function isClauseTopic(topic: string): boolean {
  return CLAUSE_TOPIC.test(topic.trim());
}

/** A focus's sentence around the teacher's topic, worded to fit it. */
export function exitTicketFocusSentence(option: ExitTicketFocusOption, topic: string): string {
  const normalized = normalizeTopic(topic);
  const template = option.clauseTemplate && isClauseTopic(normalized) ? option.clauseTemplate : option.template;
  return template.replace('{topic}', normalized);
}

/** The standard prompt every basic exit ticket asks. */
export const BASIC_EXIT_TICKET_PROMPT =
  'Tell me, in your own words, what you learned today. Don’t just name the topic — explain what you understand now that you didn’t understand at the start of class, and be honest about the parts you are still unsure of.';

/**
 * How every "explain it in your own words" ticket ends, exactly (Brian's
 * wording rule, Oct 31). Exit tickets are short by nature, and without an ask
 * for more a lot of students answer in one line.
 *
 * Not every ticket is a "more" situation, though: a question ticket just asks
 * the question, and a teacher's own question is theirs. Those end with the
 * polish note alone. See `exitTicketEnding`.
 *
 * Prompts are composed when a ticket is made and stored, so tickets made
 * before this keep the ending they were made with.
 */
export const EXIT_TICKET_ELABORATION_NOTE =
  'Keep it conversational, in your words, and write as much as you can — the more you can explain your thinking, the better. Don’t worry too much about polish. This is about what you understand, not writing perfectly.';

/**
 * Fine on any exit ticket: they are rarely, if ever, graded on grammar,
 * syntax or polish, and by default are not scored on them at all.
 */
export const EXIT_TICKET_POLISH_NOTE = 'Don’t worry too much about polish.';

/**
 * The reflection prompts a teacher can pick from, plus their own. A short list
 * on purpose: a reflection should take seconds to set up, and the choice has
 * to be quicker than writing the prompt would have been.
 */
export const EXIT_TICKET_REFLECTION_PROMPT_IDS = [
  'learned',
  'interesting',
  'wondering',
  'custom',
] as const;
export type ExitTicketReflectionPromptId =
  (typeof EXIT_TICKET_REFLECTION_PROMPT_IDS)[number];

export const DEFAULT_EXIT_TICKET_REFLECTION_PROMPT: ExitTicketReflectionPromptId =
  'learned';

/** A question, not an essay prompt: long enough for two sentences. */
export const EXIT_TICKET_CUSTOM_PROMPT_MAX_LENGTH = 300;

export type ExitTicketReflectionPromptOption = {
  id: ExitTicketReflectionPromptId;
  label: string;
  /** What students read. Absent only for the teacher's own prompt. */
  prompt?: string;
  /**
   * Retired 2026-11-17. The grading assistant does not read this.
   */
  gradingCriteria?: string;
};

export type ExitTicketReflectionPrompt =
  | { id: 'interesting' | 'wondering' }
  | { id: 'custom'; text: string };

export const EXIT_TICKET_REFLECTION_PROMPT_OPTIONS: ExitTicketReflectionPromptOption[] =
  [
    {
      id: 'learned',
      label: 'What I learned',
      prompt: BASIC_EXIT_TICKET_PROMPT,
    },
    {
      id: 'interesting',
      label: 'Most interesting',
      prompt:
        'What was the most interesting thing from today’s lesson? Explain what it was and why it stuck with you.',
      gradingCriteria:
        'The student was asked what they found most interesting, so there is no right answer to reach. Judge whether they name something specific from the lesson and explain it well enough to show they understood it — a vague "it was all interesting" is names it only. Why it interested them matters less than whether their account of it is accurate and their own.',
    },
    {
      id: 'wondering',
      label: 'Still wondering',
      prompt:
        'What is one question you still have about today’s lesson? Ask the real one — the thing you would actually want answered — and say what you have already worked out that led you to it.',
    },
    {
      id: 'custom',
      label: 'Write your own',
    },
  ];

/**
 * What a graded ticket is graded on. A reflection can be graded for
 * completion — the quick-feedback case, and the common one — or on the quality
 * of the reflection. A check is always read in bands: it exists to find out
 * whether one specific thing landed.
 *
 * Bands, never steps: the rubric is one category with four bands, and a
 * five-minute piece of writing does not have enough in it to step through.
 */
export const EXIT_TICKET_GRADING_BASES = ['completion', 'bands'] as const;
export type ExitTicketGradingBasis = (typeof EXIT_TICKET_GRADING_BASES)[number];

export const EXIT_TICKET_GRADING_BASIS_OPTIONS: {
  value: ExitTicketGradingBasis;
  label: string;
  helperText: string;
}[] = [
  {
    value: 'completion',
    label: 'Completion',
    helperText: 'Full credit for any honest attempt.',
  },
  {
    value: 'bands',
    label: 'Quality',
    helperText: 'Scored on how well they explain it.',
  },
];

/** What the builder opens on when a teacher turns grading on. */
export const DEFAULT_EXIT_TICKET_GRADING_BASIS: ExitTicketGradingBasis =
  'completion';

export const EXIT_TICKET_MIN_WORDS_MAX = 500;
export const EXIT_TICKET_MIN_SENTENCES_MAX = 20;
export const EXIT_TICKET_ASSESS_FOR_MAX_LENGTH = 300;

/**
 * "Correct answer or key points" (Brian, 2026-11-17). Students never see it.
 * Optional in storage: tickets made before the field existed still grade.
 * JSON key: `correctAnswer`. See exit-ticket-grading-assistant.ts.
 */
export const EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH = 2000;

/**
 * What the teacher said a graded ticket is graded on. Stored only on a graded
 * ticket; an ungraded one is read for feedback against the prompt and notes.
 */
export type ExitTicketGrading = {
  basis: ExitTicketGradingBasis;
  /** A floor, not a target: short answers cap out, long ones earn nothing. */
  minWords?: number;
  minSentences?: number;
  /** What to judge when there is no single right answer. */
  assessFor?: string;
};

/**
 * The lesson notes a graded ticket asks for as grading criteria, in the order
 * the builder shows them. The same keys are stored as lesson notes either way,
 * so a criterion typed here and a note typed in "More options" are one field.
 */
export function exitTicketCriteriaNoteKeys({
  kind,
  graded,
  answerType,
  basis,
}: {
  kind: ExitTicketKind;
  graded: boolean;
  answerType: string;
  basis: ExitTicketGradingBasis;
}): (keyof ExitTicketLessonNotes)[] {
  if (!graded) return [];
  if (kind === 'reflection') return basis === 'bands' ? ['mainPoints'] : [];
  return answerType === 'objective' ? ['mustMention', 'watchFor'] : [];
}

type ExitTicketConfigBase = {
  schemaVersion: typeof EXIT_TICKET_CONFIG_SCHEMA_VERSION;
  /**
   * Written by the revised builder (Brian, 2026-11-17) only. Selects the
   * revised wording when the prompt is composed. Absent on every older
   * ticket, which composes exactly as it always did.
   */
  promptVersion?:
    | typeof EXIT_TICKET_REVISED_PROMPT_VERSION
    | typeof EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION;
  /**
   * Simplified builder (Brian, 2026-11-24) only. Check for understanding:
   * whether the question has a single correct answer. True: correctAnswer is
   * the answer and grading is on matching it. False: correctAnswer is the
   * teacher's optional notes on a strong answer. Absent on older tickets.
   */
  singleCorrectAnswer?: boolean;
  /**
   * Simplified builder only. Which check option the teacher clicked, so the
   * builder reopens on it. Never passed to the Grading Assistant.
   */
  checkPreset?: ExitTicketSimplifiedCheckOption;
  /**
   * v3 builder only: what the students do, and the prompt the teacher wrote.
   * Written beside the legacy fields, never instead of them, so a reader that
   * predates v3 still has a whole ticket. `activity` always agrees with
   * `mode`: a reflection is basic, every check is specific.
   */
  activity?: ExitTicketActivity;
  promptText?: string;
  /** A reflection's fixed prompt; absent when the teacher wrote their own. */
  starter?: ExitTicketStarter;
  /** v3 only: end with EXIT_TICKET_QUESTIONS_LINE. Absent means off. */
  invitesQuestions?: true;
  /** Absent, never empty: a ticket without notes stores no key at all. */
  lessonNotes?: ExitTicketLessonNotes;
  /** Present only on a ticket the teacher chose to grade. */
  grading?: ExitTicketGrading;
  /**
   * Check for understanding: the correct answer or key points. Students never
   * see it. Absent on older tickets and on reflections.
   */
  correctAnswer?: string;
};

export type ExitTicketConfig =
  | (ExitTicketConfigBase & {
      mode: 'basic';
      /** Written by the new builder only; derived from `mode` otherwise. */
      kind?: 'reflection';
      /** Absent means the original basic prompt ("what I learned"). */
      reflectionPrompt?: ExitTicketReflectionPrompt;
    })
  | (ExitTicketConfigBase & {
      mode: 'specific';
      kind?: 'check';
      focus: ExitTicketFocus;
      topic: string;
      answerType: ExitTicketAnswerType;
    });

/**
 * Whether an assignment type is an exit ticket. Keyed on `kind` and never on
 * the title, so an organization is free to call theirs "Ticket Out The Door"
 * and a type that merely happens to be titled "Exit Ticket" is untouched.
 */
export function isExitTicketAssignmentType(
  assignmentType: { kind?: string | null } | null | undefined
): boolean {
  return assignmentType?.kind === EXIT_TICKET_ASSIGNMENT_TYPE_KIND;
}

/** Which kind a ticket is, for rows written before the kind was stored too. */
export function exitTicketKind(config: ExitTicketConfig): ExitTicketKind {
  return config.kind ?? exitTicketKindForMode(config.mode);
}

export function exitTicketFocusOption(
  value: string | null | undefined
): ExitTicketFocusOption | null {
  return (
    EXIT_TICKET_FOCUS_OPTIONS.find((option) => option.value === value) ?? null
  );
}

/**
 * Teachers type a phrase, not a sentence fragment engineered to slot into
 * ours. Collapsing whitespace and dropping terminal punctuation is what keeps
 * "the causes of WWI." from composing into "explain the causes of WWI..".
 */
function normalizeTopic(topic: string): string {
  return topic
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?\s]+$/u, '');
}

type GradingParseResult =
  | { success: true; grading?: ExitTicketGrading }
  | { success: false; message: string };

/** A blank field is no expectation; anything else must be a sane count. */
function parseMinimum(
  value: string | number | null | undefined,
  max: number,
  noun: string
): { success: true; value?: number } | { success: false; message: string } {
  const raw = value?.toString().trim() ?? '';
  if (!raw) return { success: true };
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 1 || count > max) {
    return {
      success: false,
      message: `Minimum ${noun} must be a whole number from 1 to ${max}.`,
    };
  }
  return { success: true, value: count };
}

/**
 * What a graded ticket is graded on. Only a check with a right answer has to
 * name it; everything else is optional and read against the prompt if blank.
 */
function parseGradingInput(
  input: ExitTicketConfigInput,
  kind: ExitTicketKind,
  answerType: ExitTicketAnswerType | null,
  lessonNotes: ExitTicketLessonNotes | undefined
): GradingParseResult {
  if (input.graded !== true) return { success: true };

  const minWords = parseMinimum(
    input.minWords,
    EXIT_TICKET_MIN_WORDS_MAX,
    'words'
  );
  if (!minWords.success) return minWords;
  const minSentences = parseMinimum(
    input.minSentences,
    EXIT_TICKET_MIN_SENTENCES_MAX,
    'sentences'
  );
  if (!minSentences.success) return minSentences;

  const assessFor =
    input.assessFor?.toString().trim().replace(/\s+/g, ' ') ?? '';
  if (assessFor.length > EXIT_TICKET_ASSESS_FOR_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep “what to assess” under ${EXIT_TICKET_ASSESS_FOR_MAX_LENGTH} characters.`,
    };
  }

  let basis: ExitTicketGradingBasis = 'bands';
  if (kind === 'reflection') {
    // The 2026-11-17 builder no longer asks completion vs quality. A posted
    // choice is kept; an omitted one is completion, which is full credit or
    // none. An unrecognised choice is still a bug.
    const posted = input.gradingBasis?.toString().trim() ?? '';
    if (
      posted &&
      !(EXIT_TICKET_GRADING_BASES as readonly string[]).includes(posted)
    ) {
      return {
        success: false,
        message: 'Choose how this reflection is graded.',
      };
    }
    basis = posted ? (posted as ExitTicketGradingBasis) : 'completion';
  } else if (answerType === 'objective') {
    const correctAnswer = normalizeCorrectAnswer(input.correctAnswer);
    if (!lessonNotes?.mustMention && !correctAnswer) {
      return {
        success: false,
        message: 'Add the correct answer so this can be graded.',
      };
    }
  }
  // Main points, what to assess, and a minimum length sharpen the grade but
  // are not required: the form shows them as optional, and a ticket without
  // them is graded against its prompt. Requiring one of them kept Create
  // disabled with every visible field filled in.

  return {
    success: true,
    grading: {
      basis,
      ...(minWords.value !== undefined ? { minWords: minWords.value } : {}),
      ...(minSentences.value !== undefined
        ? { minSentences: minSentences.value }
        : {}),
      ...(assessFor && kind === 'check' && answerType !== 'objective'
        ? { assessFor }
        : {}),
    },
  };
}

/** Stored as written where it can be read; unreadable parts are dropped. */
function parseStoredGrading(value: unknown): ExitTicketGrading | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    !(EXIT_TICKET_GRADING_BASES as readonly unknown[]).includes(record.basis)
  ) {
    return null;
  }
  const count = (entry: unknown, max: number) =>
    typeof entry === 'number' &&
    Number.isInteger(entry) &&
    entry >= 1 &&
    entry <= max
      ? entry
      : undefined;
  const minWords = count(record.minWords, EXIT_TICKET_MIN_WORDS_MAX);
  const minSentences = count(
    record.minSentences,
    EXIT_TICKET_MIN_SENTENCES_MAX
  );
  const assessFor =
    typeof record.assessFor === 'string' ? record.assessFor.trim() : '';
  return {
    basis: record.basis as ExitTicketGradingBasis,
    ...(minWords !== undefined ? { minWords } : {}),
    ...(minSentences !== undefined ? { minSentences } : {}),
    ...(assessFor ? { assessFor } : {}),
  };
}

/** The teacher's key. Blank is "not set". Newlines stay; they are a list. */
function normalizeCorrectAnswer(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function parseCorrectAnswerInput(
  value: string | null | undefined
):
  | { success: true; correctAnswer?: string }
  | { success: false; message: string } {
  const text = normalizeCorrectAnswer(value);
  if (!text) return { success: true };
  if (text.length > EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep the correct answer or key points under ${EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH} characters.`,
    };
  }
  return { success: true, correctAnswer: text };
}

function withCorrectAnswer<T extends ExitTicketConfig>(
  config: T,
  correctAnswer: string | undefined
): T {
  return correctAnswer ? { ...config, correctAnswer } : config;
}

/** Whitespace tidied, wording untouched: this is the teacher's sentence. */
function normalizePromptText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

type ReflectionPromptParseResult =
  | { success: true; reflectionPrompt?: ExitTicketReflectionPrompt }
  | { success: false; message: string };

function parseReflectionPromptInput(
  input: ExitTicketConfigInput
): ReflectionPromptParseResult {
  const id = input.reflectionPrompt?.toString().trim() ?? '';
  if (!id || id === 'learned') return { success: true };

  if (!(EXIT_TICKET_REFLECTION_PROMPT_IDS as readonly string[]).includes(id)) {
    return { success: false, message: 'Choose a reflection prompt.' };
  }
  if (id !== 'custom') {
    return {
      success: true,
      reflectionPrompt: { id: id as 'interesting' | 'wondering' },
    };
  }

  const text = normalizePromptText(
    input.reflectionPromptText?.toString() ?? ''
  );
  if (!text) {
    return {
      success: false,
      message: 'Write the question students will answer.',
    };
  }
  if (text.length > EXIT_TICKET_CUSTOM_PROMPT_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep your question under ${EXIT_TICKET_CUSTOM_PROMPT_MAX_LENGTH} characters.`,
    };
  }
  return { success: true, reflectionPrompt: { id: 'custom', text } };
}

/** Stored as written, or nothing: an unreadable value is the default prompt. */
function parseStoredReflectionPrompt(
  value: unknown
): ExitTicketReflectionPrompt | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.id === 'interesting' || record.id === 'wondering') {
    return { id: record.id };
  }
  if (record.id === 'custom' && typeof record.text === 'string') {
    const text = normalizePromptText(record.text);
    return text ? { id: 'custom', text } : null;
  }
  return null;
}

/** Which reflection prompt a ticket asks; the default for everything else. */
export function exitTicketReflectionPromptId(
  config: ExitTicketConfig
): ExitTicketReflectionPromptId {
  if (config.mode !== 'basic') return DEFAULT_EXIT_TICKET_REFLECTION_PROMPT;
  return config.reflectionPrompt?.id ?? DEFAULT_EXIT_TICKET_REFLECTION_PROMPT;
}

export function exitTicketReflectionPromptOption(
  id: string | null | undefined
): ExitTicketReflectionPromptOption | null {
  return (
    EXIT_TICKET_REFLECTION_PROMPT_OPTIONS.find((option) => option.id === id) ??
    null
  );
}

/** The words a reflection asks, before the elaboration note. */
function reflectionPromptText(config: ExitTicketConfig): string {
  if (config.mode !== 'basic' || !config.reflectionPrompt) {
    return BASIC_EXIT_TICKET_PROMPT;
  }
  if (config.reflectionPrompt.id === 'custom') {
    return config.reflectionPrompt.text;
  }
  return (
    exitTicketReflectionPromptOption(config.reflectionPrompt.id)?.prompt ??
    BASIC_EXIT_TICKET_PROMPT
  );
}

/** The prompt the student actually sees. */
/**
 * The line a ticket ends with. Explain-it tickets ask for as much as students
 * can write; question tickets (what are you still wondering?) and a teacher's
 * own question get no length push, only the polish note.
 */
function exitTicketEnding(config: ExitTicketConfig): string {
  if (config.mode === 'basic') {
    const id = config.reflectionPrompt?.id;
    return id === 'wondering' || id === 'custom'
      ? EXIT_TICKET_POLISH_NOTE
      : EXIT_TICKET_ELABORATION_NOTE;
  }
  return config.focus === 'ask-question'
    ? EXIT_TICKET_POLISH_NOTE
    : EXIT_TICKET_ELABORATION_NOTE;
}

export function composeExitTicketPrompt(config: ExitTicketConfig): string {
  if (config.promptVersion === EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION) {
    return composeSimplifiedExitTicketPrompt(config);
  }
  if (config.promptVersion === EXIT_TICKET_REVISED_PROMPT_VERSION) {
    return composeRevisedExitTicketPrompt(config);
  }
  if (config.activity && config.promptText) {
    return [
      config.promptText,
      exitTicketCloser(config.activity, config.starter),
      config.invitesQuestions ? EXIT_TICKET_QUESTIONS_LINE : null,
    ]
      .filter((part): part is string => Boolean(part))
      .join('\n\n');
  }
  if (config.mode === 'basic') {
    return `${reflectionPromptText(config)}\n\n${exitTicketEnding(config)}`;
  }

  const option = exitTicketFocusOption(config.focus);
  // An unknown focus can only mean a stored row from a future or renamed
  // option set. Falling back to the standard prompt keeps the assignment
  // readable rather than showing a student a template with a hole in it.
  if (!option) {
    return `${BASIC_EXIT_TICKET_PROMPT}\n\n${EXIT_TICKET_ELABORATION_NOTE}`;
  }

  const sentence = exitTicketFocusSentence(option, config.topic);
  return `${sentence}\n\n${exitTicketEnding(config)}`;
}

export type ExitTicketConfigParseResult =
  | { success: true; config: ExitTicketConfig }
  | { success: false; message: string };

export type ExitTicketConfigInput = {
  /** Posted by the revised builder only; selects the revised parse. */
  promptVersion?: string | number | null;
  /** Posted by the v3 builder only; its presence selects the v3 parse. */
  activity?: string | null;
  promptText?: string | null;
  starter?: string | null;
  /** v3 only: the questions line, as a checkbox posts it. */
  invitesQuestions?: string | boolean | null;
  /** Posted by the new builder. Absent from every v1 client. */
  kind?: string | null;
  mode?: string | null;
  /** Reflection only. Absent or 'learned' stores nothing. */
  reflectionPrompt?: string | null;
  reflectionPromptText?: string | null;
  /**
   * Whether the teacher is grading this ticket. Only the quick builder says;
   * absent means "not asked", and nothing below is checked or stored.
   */
  graded?: boolean | null;
  gradingBasis?: string | null;
  minWords?: string | number | null;
  minSentences?: string | number | null;
  assessFor?: string | null;
  focus?: string | null;
  topic?: string | null;
  answerType?: string | null;
  lessonMainPoints?: string | null;
  lessonMustMention?: string | null;
  lessonWatchFor?: string | null;
  /**
   * Check for understanding. The correct answer or key points. Students never
   * see it. Absent from every client that predates the 2026-11-17 builder.
   */
  correctAnswer?: string | null;
  /** Simplified builder only: "yes" or "no" to "Is there a single correct answer?" */
  singleCorrectAnswer?: string | boolean | null;
};

type LessonNotesParseResult =
  | { success: true; lessonNotes?: ExitTicketLessonNotes }
  | { success: false; message: string };

function parseLessonNotesInput(
  input: ExitTicketConfigInput
): LessonNotesParseResult {
  const notes: ExitTicketLessonNotes = {
    mainPoints: input.lessonMainPoints?.toString().trim() ?? '',
    mustMention: input.lessonMustMention?.toString().trim() ?? '',
    watchFor: input.lessonWatchFor?.toString().trim() ?? '',
  };

  for (const field of EXIT_TICKET_LESSON_NOTE_FIELDS) {
    if (notes[field.key].length > EXIT_TICKET_LESSON_NOTE_MAX_LENGTH) {
      return {
        success: false,
        message: `Keep “${field.label}” under ${EXIT_TICKET_LESSON_NOTE_MAX_LENGTH} characters.`,
      };
    }
  }

  const hasAny = Object.values(notes).some((value) => value.length > 0);
  return hasAny ? { success: true, lessonNotes: notes } : { success: true };
}

function withLessonNotes<T extends ExitTicketConfig>(
  config: T,
  parsed: { lessonNotes?: ExitTicketLessonNotes }
): T {
  return parsed.lessonNotes
    ? { ...config, lessonNotes: parsed.lessonNotes }
    : config;
}

/**
 * Writing: strict about the specific path, forgiving about an absent mode.
 *
 * An absent mode is the backward-compatible case — a client that does not
 * render the toggle posts nothing — and it yields the basic exit ticket. An
 * explicitly wrong mode is a bug worth reporting rather than silently
 * downgrading, because the teacher chose something we did not understand.
 */
export function parseExitTicketConfigInput(
  input: ExitTicketConfigInput
): ExitTicketConfigParseResult {
  if (
    input.promptVersion?.toString().trim() ===
    String(EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION)
  ) {
    return parseSimplifiedConfigInput(input);
  }
  if (
    input.promptVersion?.toString().trim() ===
    String(EXIT_TICKET_REVISED_PROMPT_VERSION)
  ) {
    return parseRevisedConfigInput(input);
  }
  if (input.activity?.toString().trim()) return parseV3ConfigInput(input);

  const rawKind = input.kind?.toString().trim() ?? '';
  const postedMode = input.mode?.toString().trim() ?? '';

  if (postedMode && !EXIT_TICKET_MODES.includes(postedMode as ExitTicketMode)) {
    return { success: false, message: 'Exit ticket type is invalid.' };
  }

  // A kind names the same choice as a mode. The new builder posts both; if
  // they ever disagree, the form sent something nobody chose.
  const kind = rawKind ? parseExitTicketKind(rawKind) : null;
  if (rawKind && !kind) {
    return { success: false, message: 'Exit ticket type is invalid.' };
  }
  if (kind && postedMode && exitTicketModeForKind(kind) !== postedMode) {
    return { success: false, message: 'Exit ticket type is invalid.' };
  }
  const rawMode = kind ? exitTicketModeForKind(kind) : postedMode;

  const notes = parseLessonNotesInput(input);
  if (!notes.success) return notes;

  const correct = parseCorrectAnswerInput(input.correctAnswer);
  if (!correct.success) return correct;

  if (!rawMode || rawMode === 'basic') {
    const reflection = parseReflectionPromptInput(input);
    if (!reflection.success) return reflection;
    const grading = parseGradingInput(
      input,
      'reflection',
      null,
      notes.lessonNotes
    );
    if (!grading.success) return grading;
    return {
      success: true,
      config: withCorrectAnswer(
        withLessonNotes(
          {
            schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
            mode: 'basic',
            ...(kind ? { kind: 'reflection' as const } : {}),
            ...(reflection.reflectionPrompt
              ? { reflectionPrompt: reflection.reflectionPrompt }
              : {}),
            ...(grading.grading ? { grading: grading.grading } : {}),
          },
          notes
        ),
        correct.correctAnswer
      ),
    };
  }

  const option = exitTicketFocusOption(input.focus?.toString().trim());
  if (!option) {
    return {
      success: false,
      message: 'Choose what this exit ticket is checking for.',
    };
  }

  const topic = input.topic?.toString().trim() ?? '';
  if (!topic) {
    return {
      success: false,
      message: 'Tell students what this exit ticket is about.',
    };
  }
  if (topic.length > EXIT_TICKET_TOPIC_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep the topic under ${EXIT_TICKET_TOPIC_MAX_LENGTH} characters.`,
    };
  }

  const rawAnswer = input.answerType?.toString().trim() ?? '';
  const postedAnswer = rawAnswer ? exitTicketAnswerType(rawAnswer) : null;
  if (rawAnswer && !postedAnswer) {
    return {
      success: false,
      message: 'Say whether there is a desired response.',
    };
  }
  // The new check form always has a key and no longer asks yes/no. An omitted
  // answer type with a key is a right-answer check. Omitting both still has
  // to be answered, which is every older client.
  const answerType =
    postedAnswer ?? (correct.correctAnswer ? 'objective' : null);
  if (!answerType) {
    return {
      success: false,
      message: 'Say whether there is a desired response.',
    };
  }

  const grading = parseGradingInput(
    input,
    'check',
    answerType,
    notes.lessonNotes
  );
  if (!grading.success) return grading;

  return {
    success: true,
    config: withCorrectAnswer(
      withLessonNotes(
        {
          schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
          mode: 'specific',
          ...(kind ? { kind: 'check' as const } : {}),
          focus: option.value,
          topic,
          answerType,
          ...(grading.grading ? { grading: grading.grading } : {}),
        },
        notes
      ),
      correct.correctAnswer
    ),
  };
}

/**
 * Reading: null for anything that is not a config this version wrote. Every
 * assignment created before this column existed lands here, so an unreadable
 * value has to mean "not an exit ticket config" and never an error.
 */
export function parseStoredExitTicketConfig(
  value: unknown
): ExitTicketConfig | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== EXIT_TICKET_CONFIG_SCHEMA_VERSION) return null;

  const notes = parseStoredLessonNotes(record.lessonNotes);
  // Mode is the source of truth. A kind is kept only when it agrees, so a
  // stored row can never read as a reflection and a check at once.
  const storedKind = parseExitTicketKind(
    typeof record.kind === 'string' ? record.kind : null
  );
  const storedGrading = parseStoredGrading(record.grading);
  const gradingField = storedGrading ? { grading: storedGrading } : {};
  const correctAnswer = parseStoredCorrectAnswer(record.correctAnswer);
  const correctAnswerField = correctAnswer ? { correctAnswer } : {};
  const simplified =
    record.promptVersion === EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION;
  const revised =
    simplified || record.promptVersion === EXIT_TICKET_REVISED_PROMPT_VERSION;
  const revisedField = simplified
    ? {
        promptVersion: EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION,
        ...parseStoredSimplifiedFields(record),
      }
    : revised
      ? { promptVersion: EXIT_TICKET_REVISED_PROMPT_VERSION }
      : {};

  if (record.mode === 'basic') {
    const reflectionPrompt = parseStoredReflectionPrompt(
      record.reflectionPrompt
    );
    return withLessonNotes(
      {
        schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
        ...revisedField,
        mode: 'basic',
        ...(storedKind === 'reflection' ? { kind: storedKind } : {}),
        ...parseStoredV3Fields(record, 'basic'),
        ...(reflectionPrompt ? { reflectionPrompt } : {}),
        ...gradingField,
        ...correctAnswerField,
      },
      notes
    );
  }

  if (record.mode !== 'specific') return null;

  const option = exitTicketFocusOption(
    typeof record.focus === 'string' ? record.focus : null
  );
  if (!option) return null;

  const topic = typeof record.topic === 'string' ? record.topic.trim() : '';
  if (!topic) return null;

  return withLessonNotes(
    {
      schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
      ...revisedField,
      mode: 'specific',
      ...(storedKind === 'check' ? { kind: storedKind } : {}),
      ...parseStoredV3Fields(record, 'specific'),
      ...(revised ? parseStoredRevisedPromptText(record) : {}),
      focus: option.value,
      topic,
      answerType:
        exitTicketAnswerType(
          typeof record.answerType === 'string' ? record.answerType : null
        ) ?? EXIT_TICKET_ANSWER_TYPE_FALLBACK,
      ...gradingField,
      ...correctAnswerField,
    },
    notes
  );
}

function parseStoredCorrectAnswer(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = normalizeCorrectAnswer(value);
  if (!text || text.length > EXIT_TICKET_CORRECT_ANSWER_MAX_LENGTH) return null;
  return text;
}

/**
 * Notes as stored. A value that is not the shape this version writes reads as
 * no notes rather than an error, so the ticket itself still opens.
 */
function parseStoredLessonNotes(value: unknown): {
  lessonNotes?: ExitTicketLessonNotes;
} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const read = (key: keyof ExitTicketLessonNotes) =>
    typeof record[key] === 'string' ? (record[key] as string).trim() : '';
  const notes: ExitTicketLessonNotes = {
    mainPoints: read('mainPoints'),
    mustMention: read('mustMention'),
    watchFor: read('watchFor'),
  };
  const hasAny = Object.values(notes).some((entry) => entry.length > 0);
  return hasAny ? { lessonNotes: notes } : {};
}

// ---------------------------------------------------------------------------
// v3 builder: the teacher picks what students do; the prompt follows from it.
// ---------------------------------------------------------------------------

function parseExitTicketActivity(
  value: string | null | undefined
): ExitTicketActivity | null {
  return EXIT_TICKET_ACTIVITIES.includes(value as ExitTicketActivity)
    ? (value as ExitTicketActivity)
    : null;
}

function parseExitTicketStarter(
  value: string | null | undefined
): ExitTicketStarter | null {
  return EXIT_TICKET_STARTERS.includes(value as ExitTicketStarter)
    ? (value as ExitTicketStarter)
    : null;
}

/** A checkbox or a hidden field, as the form or a link posts it. */
function postedTrue(value: string | boolean | null | undefined): boolean {
  if (value === true) return true;
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return text === 'true' || text === 'on' || text === 'yes';
}

/** Only a prompt still in a starter's exact words keeps that starter. */
function keptStarter(
  activity: ExitTicketActivity,
  starter: ExitTicketStarter | null,
  promptText: string
): ExitTicketStarter | null {
  if (activity !== 'reflect' || !starter) return null;
  return exitTicketStarterOption(starter)?.prompt === promptText
    ? starter
    : null;
}

/** The topic a check dual-writes: the prompt, shortened to fit the field. */
function legacyTopicFor(promptText: string): string {
  const flat = normalizeTopic(promptText);
  if (flat.length <= EXIT_TICKET_TOPIC_MAX_LENGTH) return flat;
  return normalizeTopic(flat.slice(0, EXIT_TICKET_TOPIC_MAX_LENGTH));
}

/** What the old reflection reader needs to reopen the same question. */
function legacyReflectionPrompt(
  starter: ExitTicketStarter | null,
  promptText: string
): ExitTicketReflectionPrompt | undefined {
  if (starter === 'learned') return undefined;
  if (starter === 'interesting' || starter === 'wondering') {
    return { id: starter };
  }
  return { id: 'custom', text: normalizePromptText(promptText) };
}

/**
 * The v3 parse.
 *
 * - A reflection is one of the fixed prompts (`starter`) or the teacher's
 *   own question (`promptText`).
 * - "Explain a concept" takes the concept (`topic`) and builds the sentence.
 *   Without a topic, a written prompt is read as "Answer a question", which
 *   is what a Lesson Planner block that wrote out the whole question means.
 * - The other checks take the teacher's prompt.
 * - A check has a correct answer or it does not. Unanswered means no, the
 *   reading that cannot mark a defensible answer wrong, unless the correct
 *   answer was given (the planner gives it without saying so).
 *
 * Grading is no longer asked for. A ticket that is already graded keeps its
 * grade when it is edited, so a posted grade is still read.
 */
function parseV3ConfigInput(
  input: ExitTicketConfigInput
): ExitTicketConfigParseResult {
  let activity = parseExitTicketActivity(input.activity?.toString().trim());
  if (!activity) {
    return { success: false, message: 'Choose what students will do.' };
  }

  let promptText = normalizeExitTicketPromptText(
    input.promptText?.toString() ?? ''
  );
  let topic = '';
  let starter: ExitTicketStarter | null = null;

  if (activity === 'reflect') {
    starter = parseExitTicketStarter(input.starter?.toString().trim());
    const fixed = exitTicketStarterOption(starter)?.prompt;
    if (fixed) {
      // A fixed prompt and its id cannot disagree: an edited fixed prompt
      // is the teacher's own question.
      if (!promptText) promptText = fixed;
      starter = keptStarter(activity, starter, promptText);
    } else {
      starter = null;
    }
  } else if (activity === 'explain-concept') {
    topic = normalizeTopic(input.topic?.toString() ?? '');
    if (topic) {
      if (topic.length > EXIT_TICKET_TOPIC_MAX_LENGTH) {
        return {
          success: false,
          message: `Keep the concept under ${EXIT_TICKET_TOPIC_MAX_LENGTH} characters.`,
        };
      }
      promptText = composeExplainConceptPrompt(topic);
    } else if (promptText) {
      activity = 'answer-question';
    } else {
      return {
        success: false,
        message: 'Name the concept students will explain.',
      };
    }
  }

  if (!promptText) {
    return {
      success: false,
      message:
        activity === 'reflect'
          ? 'Write the question students will answer.'
          : 'Write the prompt students will answer.',
    };
  }
  if (promptText.length > EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep the prompt under ${EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH} characters.`,
    };
  }

  const kind = exitTicketActivityKind(activity);
  const mode = exitTicketModeForKind(kind);
  const postedKind = input.kind?.toString().trim() ?? '';
  const postedMode = input.mode?.toString().trim() ?? '';
  if (
    (postedKind && postedKind !== kind) ||
    (postedMode && postedMode !== mode)
  ) {
    return { success: false, message: 'Exit ticket type is invalid.' };
  }

  const notes = parseLessonNotesInput(input);
  if (!notes.success) return notes;
  const correct = parseCorrectAnswerInput(input.correctAnswer);
  if (!correct.success) return correct;

  let grading: ExitTicketGrading | undefined;
  if (input.graded === true) {
    const basis = input.gradingBasis?.toString().trim() || 'completion';
    if (!(EXIT_TICKET_GRADING_BASES as readonly string[]).includes(basis)) {
      return { success: false, message: 'Choose how this ticket is graded.' };
    }
    const minWords = parseMinimum(
      input.minWords,
      EXIT_TICKET_MIN_WORDS_MAX,
      'words'
    );
    if (!minWords.success) return minWords;
    const minSentences = parseMinimum(
      input.minSentences,
      EXIT_TICKET_MIN_SENTENCES_MAX,
      'sentences'
    );
    if (!minSentences.success) return minSentences;
    grading = {
      basis: basis as ExitTicketGradingBasis,
      ...(minWords.value !== undefined ? { minWords: minWords.value } : {}),
      ...(minSentences.value !== undefined
        ? { minSentences: minSentences.value }
        : {}),
    };
  }

  const v3 = {
    activity,
    promptText,
    ...(starter ? { starter } : {}),
    ...(postedTrue(input.invitesQuestions) &&
    exitTicketOffersQuestionsLine({ activity, starter })
      ? { invitesQuestions: true as const }
      : {}),
  };
  const gradingField = grading ? { grading } : {};

  if (mode === 'basic') {
    const reflectionPrompt = legacyReflectionPrompt(starter, promptText);
    return {
      success: true,
      config: withCorrectAnswer(
        withLessonNotes(
          {
            schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
            mode: 'basic',
            kind: 'reflection',
            ...v3,
            ...(reflectionPrompt ? { reflectionPrompt } : {}),
            ...gradingField,
          },
          notes
        ),
        correct.correctAnswer
      ),
    };
  }

  const answerType =
    exitTicketAnswerType(input.answerType?.toString().trim()) ??
    (notes.lessonNotes?.mustMention ? 'objective' : 'subjective');

  return {
    success: true,
    config: withCorrectAnswer(
      withLessonNotes(
        {
          schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
          mode: 'specific',
          kind: 'check',
          ...v3,
          focus:
            exitTicketActivityOption(activity)?.legacyFocus ??
            'explain-concept',
          topic: topic || legacyTopicFor(promptText),
          answerType,
          ...gradingField,
        },
        notes
      ),
      correct.correctAnswer
    ),
  };
}

/** v3 keys from a stored row, kept only when they agree with its mode. */
function parseStoredV3Fields(
  record: Record<string, unknown>,
  mode: ExitTicketMode
): Pick<
  ExitTicketConfigBase,
  'activity' | 'promptText' | 'starter' | 'invitesQuestions'
> {
  const activity = parseExitTicketActivity(
    typeof record.activity === 'string' ? record.activity : null
  );
  const promptText =
    typeof record.promptText === 'string'
      ? normalizeExitTicketPromptText(record.promptText)
      : '';
  if (!activity || !promptText) return {};
  if (exitTicketModeForKind(exitTicketActivityKind(activity)) !== mode) {
    return {};
  }
  const starter = keptStarter(
    activity,
    parseExitTicketStarter(
      typeof record.starter === 'string' ? record.starter : null
    ),
    promptText
  );
  const invitesQuestions =
    record.invitesQuestions === true &&
    exitTicketOffersQuestionsLine({ activity, starter });
  return {
    activity,
    promptText,
    ...(starter ? { starter } : {}),
    ...(invitesQuestions ? { invitesQuestions: true as const } : {}),
  };
}

/** What the v3 builder edits. */
export type ExitTicketV3Draft = {
  activity: ExitTicketActivity;
  /** A reflection's fixed prompt; null for the teacher's own question. */
  starter: ExitTicketStarter | null;
  /** The teacher's question or prompt. Unused by fixed reflections. */
  promptText: string;
  /** The concept, for "Explain a concept in their own words". */
  topic: string;
  /** Checks only. */
  answerType: ExitTicketAnswerType;
  /** Ends the ticket with EXIT_TICKET_QUESTIONS_LINE. Off by default. */
  invitesQuestions: boolean;
};

export function emptyExitTicketV3Draft(
  patch: Partial<ExitTicketV3Draft> = {}
): ExitTicketV3Draft {
  return {
    activity: 'reflect',
    starter: DEFAULT_EXIT_TICKET_STARTER,
    promptText: '',
    topic: '',
    answerType: 'subjective',
    invitesQuestions: false,
    ...patch,
  };
}

/** What the draft posts, for the same parser the server runs. */
export function exitTicketV3DraftInput(
  draft: ExitTicketV3Draft
): Pick<
  ExitTicketConfigInput,
  | 'activity'
  | 'promptText'
  | 'starter'
  | 'topic'
  | 'answerType'
  | 'invitesQuestions'
> {
  const fixed =
    draft.activity === 'reflect'
      ? exitTicketStarterOption(draft.starter)
      : null;
  return {
    activity: draft.activity,
    promptText:
      draft.activity === 'explain-concept'
        ? ''
        : fixed
          ? fixed.prompt
          : draft.promptText,
    starter: fixed ? fixed.id : null,
    topic: draft.activity === 'explain-concept' ? draft.topic : null,
    answerType:
      exitTicketActivityKind(draft.activity) === 'check'
        ? draft.answerType
        : null,
    invitesQuestions:
      draft.invitesQuestions && exitTicketOffersQuestionsLine(draft),
  };
}

/**
 * Any ticket, as the v3 builder opens it: a new one, a v3 one, or one the
 * quick builder or the Lesson Planner wrote.
 */
export function exitTicketV3DraftFromConfig(
  config: ExitTicketConfig | null | undefined
): ExitTicketV3Draft {
  const draft = draftFromConfigFields(config);
  return config?.invitesQuestions
    ? { ...draft, invitesQuestions: true }
    : draft;
}

function draftFromConfigFields(
  config: ExitTicketConfig | null | undefined
): ExitTicketV3Draft {
  if (!config) return emptyExitTicketV3Draft();
  const answerType =
    config.mode === 'specific' ? config.answerType : 'subjective';

  if (config.activity && config.promptText) {
    if (config.activity === 'reflect') {
      return config.starter
        ? emptyExitTicketV3Draft({ starter: config.starter })
        : emptyExitTicketV3Draft({
            starter: null,
            promptText: config.promptText,
          });
    }
    if (config.activity === 'explain-concept') {
      const topic = config.mode === 'specific' ? config.topic : '';
      return composeExplainConceptPrompt(topic) === config.promptText
        ? emptyExitTicketV3Draft({
            activity: 'explain-concept',
            starter: null,
            topic,
            answerType,
          })
        : emptyExitTicketV3Draft({
            activity: 'answer-question',
            starter: null,
            promptText: config.promptText,
            answerType,
          });
    }
    return emptyExitTicketV3Draft({
      activity: config.activity,
      starter: null,
      promptText: config.promptText,
      answerType,
    });
  }

  if (config.mode === 'basic') {
    const reflection = config.reflectionPrompt;
    if (!reflection) return emptyExitTicketV3Draft();
    if (reflection.id === 'custom') {
      return emptyExitTicketV3Draft({
        starter: null,
        promptText: reflection.text,
      });
    }
    return emptyExitTicketV3Draft({ starter: reflection.id });
  }

  const topic = normalizeTopic(config.topic);
  if (config.focus === 'ask-question') {
    return emptyExitTicketV3Draft({
      starter: null,
      promptText: `What is one question you still have about ${topic}?`,
    });
  }
  if (config.focus === 'understand-text') {
    return emptyExitTicketV3Draft({
      activity: 'engage-text',
      starter: null,
      promptText: isClauseTopic(topic)
        ? `In your own words, explain ${topic}. Point to the part that shows it.`
        : `What is ${topic} saying? Point to the part that shows it.`,
      answerType,
    });
  }
  return emptyExitTicketV3Draft({
    activity: 'explain-concept',
    starter: null,
    topic,
    answerType,
  });
}

// ---------------------------------------------------------------------------
// The revised builder (Brian, 2026-11-17).
//
// One Exit Ticket, built the same way on the free tier and on main, and
// switched on with the Grading Assistant it was written for
// (exit-ticket-grading-v2). A reflection is one of two stock questions, each
// inviting a question, or the teacher's own. A check is the teacher's whole
// question plus the correct answer or key points; what it checks for no
// longer changes the prompt, it is passed to the Grading Assistant. Every
// ticket ends with EXIT_TICKET_IDEAS_NOTE.
//
// Stored at schemaVersion 1 beside the fields older readers need (a topic,
// an answer type, the key in lessonNotes.mustMention), so switching the flag
// off reads every ticket made under it.
// ---------------------------------------------------------------------------

/** `promptVersion` on a ticket the revised builder made. */
export const EXIT_TICKET_REVISED_PROMPT_VERSION = 2 as const;

/** The point total a revised ticket starts at. */
export const EXIT_TICKET_REVISED_DEFAULT_POINT_VALUE =
  EXIT_TICKET_V2_DEFAULT_POINT_VALUE;

/**
 * Where the tutor toggle was, and on the Exit Ticket page: exit tickets made
 * with the revised builder have no tutor.
 */
export const EXIT_TICKET_NO_TUTOR_LINE =
  'Exit tickets have no tutor. Students offer a quick reflection, a question, or their understanding of a concept. This is something they can do on their own without tutor support.';

/** How every revised ticket ends. Replaces both older endings. */
export const EXIT_TICKET_IDEAS_NOTE =
  'Ideas matter more than grammar or polish.';

/** Every stock reflection invites a question; "Still wondering" is retired. */
export const EXIT_TICKET_REFLECTION_QUESTION_LINE =
  'Still have a question about today’s lesson? Ask it here too.';

export const EXIT_TICKET_REVISED_LEARNED_PROMPT =
  'Tell me in your own words what you learned today. Don’t just name the topic — explain what you understand now that you didn’t understand at the start of class.';

export const EXIT_TICKET_REVISED_INTERESTING_PROMPT =
  'What was the most interesting thing from today’s lesson? Explain what it was and why it stuck with you.';

export type ExitTicketRevisedReflectionId =
  | 'learned'
  | 'interesting'
  | 'custom';

export const EXIT_TICKET_REVISED_REFLECTION_OPTIONS: {
  id: ExitTicketRevisedReflectionId;
  label: string;
  /** Absent only for the teacher's own question. */
  prompt?: string;
}[] = [
  {
    id: 'learned',
    label: 'What I learned',
    prompt: EXIT_TICKET_REVISED_LEARNED_PROMPT,
  },
  {
    id: 'interesting',
    label: 'Most interesting',
    prompt: EXIT_TICKET_REVISED_INTERESTING_PROMPT,
  },
  { id: 'custom', label: 'Write your own' },
];

export type ExitTicketRevisedFocus = 'explain-concept' | 'understand-text';

/** "Ask a question" is retired; the other two keep their helper lines. */
export const EXIT_TICKET_REVISED_FOCUS_OPTIONS: {
  value: ExitTicketRevisedFocus;
  label: string;
  helperText: string;
}[] = (['explain-concept', 'understand-text'] as const).map((value) => {
  const option = exitTicketFocusOption(value)!;
  return { value, label: option.label, helperText: option.helperText };
});

export const EXIT_TICKET_REVISED_QUESTION_PLACEHOLDER =
  'e.g., Look at the first page of The Catcher in the Rye. Quote one line that shows Holden is an unreliable narrator, and explain how it shows that.';

export const EXIT_TICKET_CORRECT_ANSWER_FIELD_COPY = {
  label: 'Correct answer or key points',
  helperText:
    'What a correct response needs to include. Students don’t see this. Spelling and wording don’t count against them.',
  placeholder:
    'e.g., A direct quote from page one; Holden exaggerates, contradicts himself, or admits he lies.',
} as const;

function isRevisedFocus(value: string): value is ExitTicketRevisedFocus {
  return value === 'explain-concept' || value === 'understand-text';
}

/** "Write at least 3 sentences." The line students see for a minimum. */
function minimumLengthLine(
  grading: ExitTicketGrading | undefined
): string | null {
  const count = (n: number, noun: string) =>
    `Write at least ${n} ${noun}${n === 1 ? '' : 's'}.`;
  if (grading?.minSentences) return count(grading.minSentences, 'sentence');
  if (grading?.minWords) return count(grading.minWords, 'word');
  return null;
}

function composeRevisedExitTicketPrompt(config: ExitTicketConfig): string {
  if (config.mode === 'basic') {
    const reflection = config.reflectionPrompt;
    if (reflection?.id === 'custom') {
      return `${reflection.text}\n\n${EXIT_TICKET_IDEAS_NOTE}`;
    }
    const stock =
      reflection?.id === 'interesting'
        ? EXIT_TICKET_REVISED_INTERESTING_PROMPT
        : EXIT_TICKET_REVISED_LEARNED_PROMPT;
    return [
      stock,
      EXIT_TICKET_REFLECTION_QUESTION_LINE,
      EXIT_TICKET_IDEAS_NOTE,
    ].join('\n\n');
  }
  return [
    config.promptText || config.topic,
    minimumLengthLine(config.grading),
    EXIT_TICKET_IDEAS_NOTE,
  ]
    .filter((part): part is string => Boolean(part))
    .join('\n\n');
}

function parseStoredRevisedPromptText(record: Record<string, unknown>): {
  promptText?: string;
} {
  if (typeof record.promptText !== 'string') return {};
  const promptText = normalizeExitTicketPromptText(record.promptText);
  return promptText ? { promptText } : {};
}

function parseRevisedConfigInput(
  input: ExitTicketConfigInput
): ExitTicketConfigParseResult {
  const kind =
    parseExitTicketKind(input.kind?.toString().trim() ?? null) ??
    (input.mode?.toString().trim() === 'specific' ? 'check' : null) ??
    (input.mode?.toString().trim() === 'basic' ? 'reflection' : null);
  if (!kind) return { success: false, message: 'Exit ticket type is invalid.' };

  const base = {
    schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
    promptVersion: EXIT_TICKET_REVISED_PROMPT_VERSION,
  };
  const graded = input.graded === true;

  if (kind === 'reflection') {
    const id = input.reflectionPrompt?.toString().trim() || 'learned';
    if (!EXIT_TICKET_REVISED_REFLECTION_OPTIONS.some((o) => o.id === id)) {
      return { success: false, message: 'Choose a reflection prompt.' };
    }
    const reflection = parseReflectionPromptInput({
      reflectionPrompt: id,
      reflectionPromptText: input.reflectionPromptText,
    });
    if (!reflection.success) return reflection;
    return {
      success: true,
      config: {
        ...base,
        mode: 'basic',
        kind: 'reflection',
        ...(reflection.reflectionPrompt
          ? { reflectionPrompt: reflection.reflectionPrompt }
          : {}),
        // Full credit or none. Nothing else is asked or stored.
        ...(graded ? { grading: { basis: 'completion' as const } } : {}),
      },
    };
  }

  const focus = input.focus?.toString().trim() ?? '';
  if (!isRevisedFocus(focus)) {
    return {
      success: false,
      message: 'Choose what this exit ticket is checking for.',
    };
  }

  const promptText = normalizeExitTicketPromptText(
    input.promptText?.toString() ?? ''
  );
  if (!promptText) {
    return {
      success: false,
      message: 'Write the question students will answer.',
    };
  }
  if (promptText.length > EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep your question under ${EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH} characters.`,
    };
  }

  const correct = parseCorrectAnswerInput(input.correctAnswer);
  if (!correct.success) return correct;
  if (!correct.correctAnswer) {
    return { success: false, message: 'Add the correct answer or key points.' };
  }

  let grading: ExitTicketGrading | undefined;
  if (graded) {
    const minWords = parseMinimum(
      input.minWords,
      EXIT_TICKET_MIN_WORDS_MAX,
      'words'
    );
    if (!minWords.success) return minWords;
    const minSentences = parseMinimum(
      input.minSentences,
      EXIT_TICKET_MIN_SENTENCES_MAX,
      'sentences'
    );
    if (!minSentences.success) return minSentences;
    if (minWords.value !== undefined && minSentences.value !== undefined) {
      return {
        success: false,
        message: 'Set a minimum in words or in sentences, not both.',
      };
    }
    grading = {
      basis: 'bands',
      ...(minWords.value !== undefined ? { minWords: minWords.value } : {}),
      ...(minSentences.value !== undefined
        ? { minSentences: minSentences.value }
        : {}),
    };
  }

  return {
    success: true,
    config: {
      ...base,
      mode: 'specific',
      kind: 'check',
      focus,
      promptText,
      // Older readers: a topic to name the ticket by, a right-answer check,
      // and the key where the legacy grader looks for it.
      topic: legacyTopicFor(promptText),
      answerType: 'objective',
      correctAnswer: correct.correctAnswer,
      lessonNotes: {
        mainPoints: '',
        mustMention: correct.correctAnswer.slice(
          0,
          EXIT_TICKET_LESSON_NOTE_MAX_LENGTH
        ),
        watchFor: '',
      },
      ...(grading ? { grading } : {}),
    },
  };
}

/**
 * What the builder edits. Strings, because they are inputs. Since
 * 2026-11-24 it posts the simplified (v3) ticket; v2 tickets still read.
 */
export type ExitTicketRevisedDraft = {
  kind: ExitTicketKind;
  reflectionPromptId: ExitTicketRevisedReflectionId;
  /** The reflection Prompt box: a preset's stock text, or the teacher's own. */
  reflectionPromptText: string;
  focus: ExitTicketSimplifiedCheckOption;
  /** The check Prompt box. */
  promptText: string;
  singleCorrectAnswer: 'yes' | 'no';
  /** The one answer box: the correct answer, or notes on a strong one. */
  correctAnswer: string;
  minWords: string;
  minSentences: string;
};

export function emptyExitTicketRevisedDraft(
  patch: Partial<ExitTicketRevisedDraft> = {}
): ExitTicketRevisedDraft {
  return {
    kind: 'reflection',
    reflectionPromptId: 'learned',
    reflectionPromptText: EXIT_TICKET_SIMPLIFIED_LEARNED_PROMPT,
    focus: 'explain-concept',
    promptText: '',
    singleCorrectAnswer: 'yes',
    correctAnswer: '',
    minWords: '',
    minSentences: '',
    ...patch,
  };
}

/** The draft's minimum as numbers, for the length line in the Prompt box. */
export function exitTicketRevisedDraftMinimum(
  draft: Pick<ExitTicketRevisedDraft, 'minWords' | 'minSentences'>
): ExitTicketMinimumLength {
  const read = (value: string) => {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  return {
    minWords: read(draft.minWords),
    minSentences: read(draft.minSentences),
  };
}

/** What the draft posts, for the same parser the server runs. */
export function exitTicketRevisedDraftInput(
  draft: ExitTicketRevisedDraft,
  graded: boolean
): ExitTicketConfigInput {
  const shared = {
    promptVersion: String(EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION),
    graded,
    minWords: graded ? draft.minWords : null,
    minSentences: graded ? draft.minSentences : null,
  };
  if (draft.kind === 'reflection') {
    return {
      ...shared,
      kind: 'reflection',
      reflectionPrompt: draft.reflectionPromptId,
      promptText: draft.reflectionPromptText,
    };
  }
  return {
    ...shared,
    kind: 'check',
    focus: draft.focus,
    promptText: draft.promptText,
    singleCorrectAnswer: draft.singleCorrectAnswer,
    correctAnswer: draft.correctAnswer,
  };
}

/**
 * Any ticket, as the builder opens it: a new one, a simplified or revised
 * one, or one an older builder or the Lesson Planner wrote. Retired choices
 * open on the nearest one that is left. The Prompt box shows the text with
 * its length line, as students see it.
 */
export function exitTicketRevisedDraftFromConfig(
  config: ExitTicketConfig | null | undefined
): ExitTicketRevisedDraft {
  if (!config) return emptyExitTicketRevisedDraft();
  const grading = config.grading;
  const minimums = {
    minWords: grading?.minWords ? String(grading.minWords) : '',
    minSentences: grading?.minSentences ? String(grading.minSentences) : '',
  };
  const simplified =
    config.promptVersion === EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION;
  const withLength = (text: string) => withExitTicketLengthLine(text, grading);

  if (config.mode === 'basic') {
    const reflection = config.reflectionPrompt;
    if (simplified && config.promptText) {
      return emptyExitTicketRevisedDraft({
        reflectionPromptId:
          reflection?.id === 'custom'
            ? 'custom'
            : reflection?.id === 'interesting'
              ? 'interesting'
              : 'learned',
        reflectionPromptText: withLength(config.promptText),
        ...minimums,
      });
    }
    // A v3-activity reflection keeps its own question when it wrote one.
    if (config.activity === 'reflect' && config.promptText && !config.starter) {
      return emptyExitTicketRevisedDraft({
        reflectionPromptId: 'custom',
        reflectionPromptText: withLength(config.promptText),
        ...minimums,
      });
    }
    if (reflection?.id === 'custom') {
      return emptyExitTicketRevisedDraft({
        reflectionPromptId: 'custom',
        reflectionPromptText: withLength(reflection.text),
        ...minimums,
      });
    }
    const starter = config.starter ?? reflection?.id;
    const id = starter === 'interesting' ? 'interesting' : 'learned';
    return emptyExitTicketRevisedDraft({
      reflectionPromptId: id,
      reflectionPromptText: withLength(
        exitTicketSimplifiedReflectionPrompt(id)
      ),
      ...minimums,
    });
  }

  const focus: ExitTicketSimplifiedCheckOption =
    config.checkPreset ??
    (config.focus === 'understand-text'
      ? 'understand-text'
      : 'explain-concept');
  const option = exitTicketFocusOption(config.focus);
  const promptText =
    config.promptText ||
    (option
      ? exitTicketFocusSentence(option, config.topic)
      : config.topic);
  const answer = config.correctAnswer ?? config.lessonNotes?.mustMention ?? '';
  // Before v3 every check had a key; a subjective one reads as "No".
  const single =
    config.singleCorrectAnswer ??
    (simplified ? Boolean(answer) : config.answerType !== 'subjective');
  return emptyExitTicketRevisedDraft({
    kind: 'check',
    focus,
    promptText: withLength(promptText),
    singleCorrectAnswer: single ? 'yes' : 'no',
    correctAnswer: answer,
    ...minimums,
  });
}

// ---------------------------------------------------------------------------
// The simplified builder (Brian, 2026-11-24).
//
// Both ticket types work the same way: pick a preset or write your own, and
// the prompt box holds exactly what students see. Reflections are graded on
// completion (plus an optional minimum length). A check asks "Is there a
// single correct answer?": yes stores the answer, no stores the teacher's
// optional notes on a strong answer. A minimum length always shows up in the
// prompt as "(Write at least ...)".
//
// Stored at schemaVersion 1 with promptVersion 3, beside the fields older
// readers need (a reflection prompt id, a topic, an answer type, the key in
// lessonNotes.mustMention), so switching the flag off reads every ticket.
// ---------------------------------------------------------------------------

/** `promptVersion` on a ticket the simplified builder made. */
export const EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION = 3 as const;

/** The stock length suggestion. A teacher's minimum replaces it. */
export const EXIT_TICKET_AIM_LINE = '(Aim for a few sentences.)';

export const EXIT_TICKET_SIMPLIFIED_LEARNED_PROMPT = `What did you learn today? Don’t just name the topic. Tell me what you understand now that you didn’t know at the start of class. Might be a term or a way of seeing things about our topic. If you have a question you couldn’t ask in class, ask it here so I can answer it for you. Keep it conversational and don’t worry too much about polish. ${EXIT_TICKET_AIM_LINE}`;

export const EXIT_TICKET_SIMPLIFIED_INTERESTING_PROMPT = `What did you find most interesting from today’s lesson? Explain what it was and why it stuck with you. If nothing stood out, or you have a question you couldn’t ask in class, ask it here so I can answer it for you. Keep it conversational and don’t worry too much about polish. ${EXIT_TICKET_AIM_LINE}`;

export const EXIT_TICKET_SIMPLIFIED_REFLECTION_PLACEHOLDER =
  'e.g., What did you relate to in today’s chapter?';

/** The stock text a reflection preset fills the prompt box with. */
export function exitTicketSimplifiedReflectionPrompt(
  id: ExitTicketRevisedReflectionId
): string {
  if (id === 'interesting') return EXIT_TICKET_SIMPLIFIED_INTERESTING_PROMPT;
  if (id === 'learned') return EXIT_TICKET_SIMPLIFIED_LEARNED_PROMPT;
  return '';
}

export type ExitTicketSimplifiedCheckOption =
  | 'explain-concept'
  | 'understand-text'
  | 'custom';

export const EXIT_TICKET_SIMPLIFIED_CHECK_OPTIONS: {
  value: ExitTicketSimplifiedCheckOption;
  label: string;
  /** Empty for "Write your own". */
  helperText: string;
}[] = [
  {
    value: 'explain-concept',
    label: 'Explain a concept',
    helperText:
      exitTicketFocusOption('explain-concept')?.helperText ??
      'Can they put the idea in their own words instead of repeating yours?',
  },
  {
    value: 'understand-text',
    label: 'Understand a text or source',
    helperText:
      exitTicketFocusOption('understand-text')?.helperText ??
      'Did they read it closely, or just get the gist?',
  },
  { value: 'custom', label: 'Write your own', helperText: '' },
];

type CheckPlaceholders = { prompt: string; answer: string };

/** Example text for the prompt and answer boxes, by option and yes/no. */
export const EXIT_TICKET_SIMPLIFIED_CHECK_PLACEHOLDERS: Record<
  ExitTicketSimplifiedCheckOption,
  { yes: CheckPlaceholders; no: CheckPlaceholders }
> = {
  'explain-concept': {
    yes: {
      prompt: 'e.g., What is an unreliable narrator?',
      answer: 'Unreliable narrator',
    },
    no: {
      prompt: 'e.g., What is an unreliable narrator?',
      answer:
        'An unreliable narrator is one the reader can’t trust due to dishonesty, mental instability, drunkenness, or other limitations. Responses can point to an example in the text or not.',
    },
  },
  'understand-text': {
    yes: {
      prompt: 'e.g., What does Nick say Gatsby sprang from?',
      answer: 'His Platonic conception of himself',
    },
    no: {
      prompt:
        'e.g., What does Nick Carraway mean when he says that Gatsby ‘sprang from his Platonic conception of himself’?',
      answer:
        'Gatsby built himself from his own ideal of who he should be, not from his real past. Strong answers connect it to his new name, his invented history, or his pursuit of Daisy.',
    },
  },
  custom: {
    yes: {
      prompt: 'e.g., What’s the difference between ‘allegory’ and ‘symbolism’?',
      answer:
        'A symbol is one thing that stands for an idea; an allegory is a whole story where the characters and events stand for ideas.',
    },
    no: {
      prompt: 'e.g., What’s the difference between ‘allegory’ and ‘symbolism’?',
      answer:
        'A symbol is a single object, person, or image that stands for something larger. An allegory carries that through the whole story, so the plot itself means something else. Any clear example is fine.',
    },
  },
};

export const EXIT_TICKET_SIMPLIFIED_COPY = {
  reflectionGradingLine:
    'Reflections are graded on completion. An honest attempt gets full credit.',
  checkGradingLine:
    'Responses are graded on accuracy, based on the answer or notes you enter below.',
  reflectionWhy:
    'A reflection asks how the lesson landed (what stuck, what is still unclear). No real right or wrong to grade here; good for engaging students at the end of class and getting a sense of where they are.',
  checkWhy:
    'A check for understanding asks for evidence of one specific thing. It’s good for knowing whether students truly got the lesson.',
  promptLabel: 'Prompt',
  promptHint: '(what students will see)',
  singleAnswerQuestion: 'Is there a single correct answer?',
  singleAnswerYes:
    'Enter the answer below. Student responses will be given credit based on correctness.',
  singleAnswerNo:
    'More than one answer can be right. Students will be graded on content and reasoning, and (optional) any notes you add below.',
  correctAnswerLabel: 'Correct answer',
  correctAnswerHelp:
    'Students need to give this answer. Not case-sensitive; slight misspellings will be accepted.',
  strongAnswerLabel: 'What a strong answer includes',
  strongAnswerHelp:
    'Key points, answers you’d accept, or mix-ups to watch for. The Grading Assistant uses these; students never see them.',
} as const;

export type ExitTicketMinimumLength = {
  minWords?: number | null;
  minSentences?: number | null;
};

/** "(Write at least 3 sentences and 50 words.)", or null with no minimum. */
export function exitTicketMinimumLengthLine(
  minimum: ExitTicketMinimumLength | null | undefined
): string | null {
  const sentences = minimum?.minSentences ?? 0;
  const words = minimum?.minWords ?? 0;
  const count = (n: number, noun: string) =>
    `${n} ${noun}${n === 1 ? '' : 's'}`;
  const parts = [
    sentences > 0 ? count(sentences, 'sentence') : null,
    words > 0 ? count(words, 'word') : null,
  ].filter((part): part is string => Boolean(part));
  if (parts.length === 0) return null;
  return `(Write at least ${parts.join(' and ')}.)`;
}

const TRAILING_LENGTH_LINE =
  /\s*\((?:Aim for a few sentences|Write at least [^()]*)\.\)\s*$/;

/**
 * The prompt with its length line brought up to date. A teacher's minimum
 * replaces "(Aim for a few sentences.)" or an older "(Write at least ...)".
 * With no minimum, a prompt that had the aim line keeps it, and one that had
 * a minimum line loses it. Running it twice changes nothing.
 */
export function withExitTicketLengthLine(
  text: string,
  minimum: ExitTicketMinimumLength | null | undefined,
  /** Put the aim line back even if the text lost it (a reflection preset). */
  { aimWhenNoMinimum = false }: { aimWhenNoMinimum?: boolean } = {}
): string {
  const match = text.match(TRAILING_LENGTH_LINE);
  const base = match ? text.slice(0, match.index) : text.trimEnd();
  const hadAim = match ? match[0].includes('Aim for a few sentences') : false;
  const line =
    exitTicketMinimumLengthLine(minimum) ??
    (hadAim || aimWhenNoMinimum ? EXIT_TICKET_AIM_LINE : null);
  if (!line) return base;
  if (!base) return line;
  return /\n$/.test(base) ? `${base}${line}` : `${base} ${line}`;
}

function composeSimplifiedExitTicketPrompt(config: ExitTicketConfig): string {
  const text =
    config.promptText ||
    (config.mode === 'basic'
      ? config.reflectionPrompt?.id === 'custom'
        ? config.reflectionPrompt.text
        : exitTicketSimplifiedReflectionPrompt(
            config.reflectionPrompt?.id === 'interesting'
              ? 'interesting'
              : 'learned'
          )
      : config.topic);
  return withExitTicketLengthLine(text, config.grading);
}

function parseStoredSimplifiedFields(record: Record<string, unknown>): {
  promptText?: string;
  singleCorrectAnswer?: boolean;
  checkPreset?: ExitTicketSimplifiedCheckOption;
} {
  const promptText =
    typeof record.promptText === 'string'
      ? normalizeExitTicketPromptText(record.promptText)
      : '';
  const preset = EXIT_TICKET_SIMPLIFIED_CHECK_OPTIONS.find(
    (option) => option.value === record.checkPreset
  )?.value;
  return {
    ...(promptText ? { promptText } : {}),
    ...(typeof record.singleCorrectAnswer === 'boolean'
      ? { singleCorrectAnswer: record.singleCorrectAnswer }
      : {}),
    ...(preset ? { checkPreset: preset } : {}),
  };
}

function parseSingleCorrectAnswer(
  value: string | boolean | null | undefined
): boolean | null {
  if (value === true || value === false) return value;
  const raw = value?.toString().trim().toLowerCase() ?? '';
  if (raw === 'yes' || raw === 'true') return true;
  if (raw === 'no' || raw === 'false') return false;
  return null;
}

function parseSimplifiedConfigInput(
  input: ExitTicketConfigInput
): ExitTicketConfigParseResult {
  const kind =
    parseExitTicketKind(input.kind?.toString().trim() ?? null) ??
    (input.mode?.toString().trim() === 'specific' ? 'check' : null) ??
    (input.mode?.toString().trim() === 'basic' ? 'reflection' : null);
  if (!kind) return { success: false, message: 'Exit ticket type is invalid.' };

  const base = {
    schemaVersion: EXIT_TICKET_CONFIG_SCHEMA_VERSION,
    promptVersion: EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION,
  };
  const graded = input.graded === true;

  // Words, sentences, or both. Only read on a graded ticket.
  let minimum: { minWords?: number; minSentences?: number } = {};
  if (graded) {
    const minWords = parseMinimum(
      input.minWords,
      EXIT_TICKET_MIN_WORDS_MAX,
      'words'
    );
    if (!minWords.success) return minWords;
    const minSentences = parseMinimum(
      input.minSentences,
      EXIT_TICKET_MIN_SENTENCES_MAX,
      'sentences'
    );
    if (!minSentences.success) return minSentences;
    minimum = {
      ...(minWords.value !== undefined ? { minWords: minWords.value } : {}),
      ...(minSentences.value !== undefined
        ? { minSentences: minSentences.value }
        : {}),
    };
  }

  const rawText = normalizeExitTicketPromptText(
    input.promptText?.toString() ?? ''
  );
  // The length line is the product's, not the teacher's: strip it and let
  // composing put the right one back.
  // `promptText` is the teacher's words alone; `storedText` keeps the stock
  // aim line when the prompt had one.
  const promptText = withExitTicketLengthLine(rawText, null).trimEnd();
  const storedText = withExitTicketLengthLine(rawText, {});
  if (!promptText) {
    return {
      success: false,
      message:
        kind === 'reflection'
          ? 'Write the prompt students will answer.'
          : 'Write the question students will answer.',
    };
  }
  if (storedText.length > EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH) {
    return {
      success: false,
      message: `Keep the prompt under ${EXIT_TICKET_PROMPT_TEXT_MAX_LENGTH} characters.`,
    };
  }

  if (kind === 'reflection') {
    const id = input.reflectionPrompt?.toString().trim() || 'learned';
    if (!EXIT_TICKET_REVISED_REFLECTION_OPTIONS.some((o) => o.id === id)) {
      return { success: false, message: 'Choose a reflection prompt.' };
    }
    const reflectionPrompt: ExitTicketReflectionPrompt | undefined =
      id === 'interesting'
        ? { id: 'interesting' }
        : id === 'custom'
          ? { id: 'custom', text: promptText }
          : undefined;
    return {
      success: true,
      config: {
        ...base,
        mode: 'basic',
        kind: 'reflection',
        promptText: storedText,
        ...(reflectionPrompt ? { reflectionPrompt } : {}),
        ...(graded
          ? { grading: { basis: 'completion' as const, ...minimum } }
          : {}),
      },
    };
  }

  const preset = EXIT_TICKET_SIMPLIFIED_CHECK_OPTIONS.find(
    (option) => option.value === input.focus?.toString().trim()
  )?.value;
  if (!preset) {
    return {
      success: false,
      message: 'Choose what this exit ticket is checking for.',
    };
  }
  const single = parseSingleCorrectAnswer(input.singleCorrectAnswer);
  if (single === null) {
    return {
      success: false,
      message: 'Say whether there is a single correct answer.',
    };
  }
  const correct = parseCorrectAnswerInput(input.correctAnswer);
  if (!correct.success) return correct;
  if (single && !correct.correctAnswer) {
    return { success: false, message: 'Enter the correct answer.' };
  }
  const answer = correct.correctAnswer ?? '';

  return {
    success: true,
    config: {
      ...base,
      mode: 'specific',
      kind: 'check',
      // Older readers know two focuses; "Write your own" reads as a concept.
      focus:
        preset === 'understand-text' ? 'understand-text' : 'explain-concept',
      checkPreset: preset,
      singleCorrectAnswer: single,
      promptText: storedText,
      topic: legacyTopicFor(promptText),
      answerType: single ? 'objective' : 'subjective',
      ...(answer ? { correctAnswer: answer } : {}),
      ...(answer
        ? {
            lessonNotes: {
              mainPoints: '',
              mustMention: answer.slice(0, EXIT_TICKET_LESSON_NOTE_MAX_LENGTH),
              watchFor: '',
            },
          }
        : {}),
      ...(graded ? { grading: { basis: 'bands' as const, ...minimum } } : {}),
    },
  };
}
