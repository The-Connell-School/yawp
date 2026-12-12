import {
  DEMO_CLASS_AUTO_STUDENTS,
  type DemoClassAbility,
  type DemoClassStudent,
} from './demo-class-roster';

/**
 * What each of the fifteen auto students does on one assignment.
 *
 * `live` is an assignment Brian Teacher just created: twelve submit full work
 * for him to grade on stage, three are partway through a draft. `starter` is
 * the class's opening set: the same three drafts, and of the twelve who
 * submitted, seven come back graded by the real Grading Assistant (four of
 * those released to the student) and five wait for grading.
 */
export type DemoClassFillMode = 'live' | 'starter';

export type DemoClassStudentState =
  | 'in_progress'
  | 'submitted'
  | 'graded'
  | 'graded_released';

export const DEMO_CLASS_IN_PROGRESS_COUNT = 3;
export const DEMO_CLASS_STARTER_GRADED_COUNT = 7;
export const DEMO_CLASS_STARTER_RELEASED_COUNT = 4;

/** Stable small number from an id, so a rerun picks the same students. */
export function demoClassSeed(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

export function planDemoClassStates(params: {
  mode: DemoClassFillMode;
  /** Usually the class assignment id; rotates who is still drafting. */
  seedKey: string;
  students?: readonly DemoClassStudent[];
}): Map<string, DemoClassStudentState> {
  const students = params.students ?? DEMO_CLASS_AUTO_STUDENTS;
  const count = students.length;
  const states = new Map<string, DemoClassStudentState>();
  if (count === 0) return states;

  // Three drafters, a third of the roster apart, so the unfinished work is
  // spread across ability levels rather than bunched in one band.
  const offset = demoClassSeed(params.seedKey) % count;
  const step = Math.max(1, Math.floor(count / DEMO_CLASS_IN_PROGRESS_COUNT));
  const drafting = new Set<number>();
  for (let i = 0; i < Math.min(DEMO_CLASS_IN_PROGRESS_COUNT, count); i++) {
    let position = (offset + i * step) % count;
    while (drafting.has(position)) position = (position + 1) % count;
    drafting.add(position);
  }

  const finished = students.filter((_, position) => !drafting.has(position));
  // Every other finished student is graded, top of the class to the bottom,
  // so the graded set covers the whole range.
  const graded = new Set<string>();
  if (params.mode === 'starter') {
    for (
      let i = 0;
      i < finished.length && graded.size < DEMO_CLASS_STARTER_GRADED_COUNT;
      i += 2
    ) {
      graded.add(finished[i]!.email);
    }
    for (
      let i = finished.length - 1;
      i >= 0 && graded.size < DEMO_CLASS_STARTER_GRADED_COUNT;
      i--
    ) {
      graded.add(finished[i]!.email);
    }
  }

  let released = 0;
  students.forEach((student, position) => {
    if (drafting.has(position)) {
      states.set(student.email, 'in_progress');
    } else if (graded.has(student.email)) {
      const release = released < DEMO_CLASS_STARTER_RELEASED_COUNT;
      if (release) released += 1;
      states.set(student.email, release ? 'graded_released' : 'graded');
    } else {
      states.set(student.email, 'submitted');
    }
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
- Write only the student's text. No title, no name, no heading, no commentary, no notes to the teacher, no markdown.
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

/** Plain text and the `<p>` per paragraph HTML the editor stores. */
export function demoClassTextToDocument(raw: string) {
  const paragraphs = raw
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
  return {
    text: paragraphs.join('\n\n'),
    html: paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join(''),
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
    {
      kind: 'act_writing',
      title: 'ACT Practice: Public Libraries',
      prompt: `Public Libraries in a Digital Age

Many towns are debating whether public libraries still deserve tax money now that so much information is free online. Some people see libraries as outdated; others say they matter more than ever. Read and carefully consider these perspectives.

Perspective One: Libraries are a relic. Almost everything a person needs to know is online, so towns should spend that money on things residents actually use.

Perspective Two: Libraries are not just about books. They give everyone free internet, quiet places to study, and help from trained staff, which many families cannot get anywhere else.

Perspective Three: Libraries should survive only if they change. They should become community tech centers and maker spaces instead of rooms full of shelves.

Write a unified, coherent essay about the future of public libraries. In your essay, be sure to: clearly state your own perspective and analyze its relationship with at least one other perspective; develop and support your ideas with reasoning and examples; organize your ideas clearly and logically; communicate your ideas effectively in standard written English.`,
    },
  ];
