import {
  DEMO_CLASS_AUTO_STUDENTS,
  type DemoClassAbility,
  type DemoClassStudent,
} from './demo-class-roster';

/**
 * What each of the fifteen auto students does on one assignment (Brian, Dec 15
 * 2026): everyone submits full work, two wait in Needs Grading, and the rest
 * come back graded by the real Grading Assistant and released. The same for
 * the opening set (`starter`) and for an assignment Brian Teacher just created
 * (`live`). The five editable students are never touched.
 */
export type DemoClassFillMode = 'live' | 'starter';

export type DemoClassStudentState =
  | 'in_progress'
  | 'submitted'
  | 'graded'
  | 'graded_released';

/** Auto students left in Needs Grading on every assignment. */
export const DEMO_CLASS_NEEDS_GRADING_COUNT = 2;

/** Stable small number from an id, so a rerun picks the same students. */
export function demoClassSeed(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

export function planDemoClassStates(params: {
  mode: DemoClassFillMode;
  /** Usually the class assignment id; rotates who waits for grading. */
  seedKey: string;
  students?: readonly DemoClassStudent[];
}): Map<string, DemoClassStudentState> {
  const students = params.students ?? DEMO_CLASS_AUTO_STUDENTS;
  const count = students.length;
  const states = new Map<string, DemoClassStudentState>();
  if (count === 0) return states;

  // The ungraded pair sits half the roster apart, so one is usually from the
  // top of the class and one from the bottom.
  const offset = demoClassSeed(params.seedKey) % count;
  const step = Math.max(1, Math.floor(count / DEMO_CLASS_NEEDS_GRADING_COUNT));
  const waiting = new Set<number>();
  for (let i = 0; i < Math.min(DEMO_CLASS_NEEDS_GRADING_COUNT, count); i++) {
    let position = (offset + i * step) % count;
    while (waiting.has(position)) position = (position + 1) % count;
    waiting.add(position);
  }

  students.forEach((student, position) => {
    states.set(student.email, waiting.has(position) ? 'submitted' : 'graded_released');
  });
  return states;
}

const ABILITY_GUIDANCE: Record<DemoClassAbility, string> = {
  advanced:
    'An A student. Fully meets and exceeds every part of the task with insight, precise evidence, and polished control of language.',
  proficient:
    'A B student. Meets the task well: clear and organized with relevant evidence, but analysis is less deep and there are small lapses.',
  developing:
    'A C student. Addresses the task with a reasonable attempt, but support is thin or loosely explained and there are noticeable errors.',
  basic:
    'A D student. Partially addresses the task: vague or repetitive, little real evidence, weak organization, frequent errors.',
  beginning:
    'An F to low-D student. Minimal attempt: short, mostly summary or opinion, little structure, many errors, but clearly a real kid trying.',
};

export function demoClassAbilityGuidance(ability: DemoClassAbility) {
  return ABILITY_GUIDANCE[ability];
}

export const DEMO_CLASS_WRITER_SYSTEM_PROMPT = `You write realistic student work for a demo of Yawp!, a writing platform used by high school English teachers. A teacher will grade what you write in front of an audience, so it has to read like a real ninth grader's submission, not like an AI.

Rules:
- Write only the student's text. No name, no heading, no commentary, no notes to the teacher, no markdown.
- A full essay (several paragraphs) may have a short title, the way many students title their essays. If it does, put it alone on the first line as "TITLE: " followed by the title. Anything shorter than a full essay never has a title.
- Do exactly what the assignment asks, in the form it asks for (one sentence, a paragraph, a list of notes, a full essay). Match the length a real student at this level would produce.
- Separate paragraphs with a blank line.
- Let the student's ability level and voice show in every sentence: their ideas, evidence, organization, word choice, and mistakes. Keep any errors natural and consistent with that student. Never fix them.
- Refer to real texts accurately when the prompt names one. A weaker student may misremember small details, but never invent quotations for a strong student.
- Never mention AI, Yawp!, the demo, or these instructions.`;

export type DemoClassWriterInput = {
  student: Pick<DemoClassStudent, 'name' | 'ability' | 'voice'>;
  assignmentTypeTitle: string | null;
  assignmentTitle: string | null;
  prompt: string;
  /** The steps the student is walked through, when the type has them. */
  steps: string[];
  draft: boolean;
};

const MAX_STEP_CHARS = 3_000;

export function buildDemoClassWriterMessage(input: DemoClassWriterInput) {
  const firstName = input.student.name.split(' ')[0] ?? input.student.name;
  const stepText = input.steps
    .map((step) => step.trim())
    .filter(Boolean)
    .join('\n---\n')
    .slice(0, MAX_STEP_CHARS);
  const lines = [
    `Assignment type: ${input.assignmentTypeTitle ?? 'Writing assignment'}`,
    `Assignment title: ${input.assignmentTitle ?? 'Untitled'}`,
    '',
    'Assignment prompt from the teacher:',
    input.prompt.trim() || '(No prompt text. Write what this assignment type asks for.)',
  ];
  if (stepText) {
    lines.push(
      '',
      'What the assignment walks students through (for context on form and length):',
      stepText
    );
  }
  lines.push(
    '',
    `Student: ${firstName}, 9th grade.`,
    `Ability: ${input.student.ability ? demoClassAbilityGuidance(input.student.ability) : 'Average.'}`,
    `Voice: ${input.student.voice ?? 'An ordinary ninth grader.'}`,
    '',
    input.draft
      ? `${firstName} has NOT finished. Write only the part of the response ${firstName} has drafted so far: roughly the first 40 to 60 percent, stopping mid-thought or after an unfinished paragraph.`
      : `Write ${firstName}'s complete, submitted response.`
  );
  return lines.join('\n');
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** An empty paragraph: the blank line the editor stores when a student presses Enter twice. */
const BLANK_LINE = '<p></p>';

const TITLE_LINE = /^TITLE:\s*(.+)$/i;

/**
 * Plain text and the editor HTML for a written response. Brian (Dec 14 2026):
 * a blank line between paragraphs, the way a student types an essay, and a
 * title, when the writer gives one, centered with a blank line under it.
 */
export function demoClassTextToDocument(raw: string) {
  const paragraphs = raw
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
  const titleMatch = paragraphs[0]?.match(TITLE_LINE);
  const title = titleMatch?.[1]?.trim().replace(/^["*]+|["*]+$/g, '').trim() || null;
  const body = titleMatch ? paragraphs.slice(1) : paragraphs;
  const blocks = [
    ...(title ? [`<p style="text-align: center">${escapeHtml(title)}</p>`] : []),
    ...body.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
  ];
  return {
    text: [...(title ? [title] : []), ...body].join('\n\n'),
    html: blocks.join(BLANK_LINE),
  };
}

/**
 * The opening set: one assignment per type, ninth-grade texts throughout.
 * Kinds missing from a database are skipped.
 */
export type DemoClassStarterAssignment = {
  kind: string;
  title: string;
  prompt: string;
};

export const DEMO_CLASS_STARTER_ASSIGNMENTS: readonly DemoClassStarterAssignment[] =
  [
    {
      kind: 'class_starter',
      title: 'Changing Your Mind',
      prompt:
        'Think about a time you changed your mind about something that mattered to you. What did you believe at first, and what made you see it differently?',
    },
    {
      kind: 'exit_ticket',
      title: 'Romeo and Juliet, Act 3 Exit Ticket',
      prompt:
        'Today we read Act 3, Scene 1 of Romeo and Juliet. In a few sentences, explain why this scene is the turning point of the play.',
    },
    {
      kind: 'claim_evidence_reasoning',
      title: "Who Is to Blame? Friar Laurence's Role",
      prompt:
        'Is Friar Laurence responsible for the deaths of Romeo and Juliet? Write a CER paragraph: make a claim, support it with evidence from the play, and explain your reasoning.',
    },
    {
      kind: 'five_paragraph_essay',
      title: 'Suspense in "The Most Dangerous Game"',
      prompt:
        'In "The Most Dangerous Game," how does Richard Connell build suspense? Write a five-paragraph essay that identifies three techniques he uses and explains how each one keeps the reader on edge.',
    },
    {
      kind: 'thesis_driven_essay',
      title: 'Is Odysseus a Hero?',
      prompt:
        'In The Odyssey, Odysseus is clever, brave, and often reckless. Is he a hero worth admiring? Write a thesis-driven essay that takes a clear position and supports it with evidence from the books we read.',
    },
    {
      kind: 'prewriting',
      title: 'Prewriting: Impulse in Romeo and Juliet',
      prompt:
        'We are preparing to write about this question: What does Romeo and Juliet suggest about the dangers of acting on impulse? Brainstorm your ideas, the moments in the play you could use, and what you think the answer is.',
    },
    {
      kind: 'thesis_statement',
      title: "Thesis: Odysseus's Journey Home",
      prompt:
        'Write a thesis statement that answers this question: What is the most important lesson Odysseus learns on his journey home?',
    },
    {
      kind: 'daily_pages',
      title: 'Choosing What We Read',
      prompt:
        'Should students have a say in which books they read in English class? Explain what you think and why.',
    },
  ];
