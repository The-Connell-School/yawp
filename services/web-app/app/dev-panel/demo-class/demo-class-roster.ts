/**
 * Brian Teacher's demo class on demo.yawp.school (Brian, Dec 10 2026).
 *
 * One 9th-grade English class of 20 students, every one a real login that
 * shows up under "Sign in as". The first five are "(editable)": named so they
 * sort to the top of every list, and never touched by the auto-fill, so Brian
 * can play them by hand. The other fifteen get full work the moment an
 * assignment is created, spread across a bell curve of ability.
 *
 * Pure data: the Prisma seed and the web app both import it.
 */

import { FREE_CLASSROOM_BUNDLE_KIND_ORDER } from '../../domain/free-tier/free-classroom-assignment-kinds';

export const DEMO_CLASS_ORG_ID = 'local-dev-org';
export const DEMO_CLASS_SCHOOL_NAME = 'North Ridge High';
export const DEMO_CLASS_PASSWORD = 'yawp-dev';

export const DEMO_CLASS_TEACHER = {
  email: 'demo.brian.teacher@yawp.local',
  name: 'Brian Teacher',
} as const;

export const DEMO_CLASS = {
  title: 'English 9',
  grade: '9',
  period: '2',
  /** Fixed so the seed can find its own class again on every deploy. */
  code: 'BRIAN9',
} as const;

/**
 * AP English practice types, by kind. They show up for Brian Teacher once a
 * type with that kind exists on the demo database (AP Lang is still on its
 * own branch as of Dec 14 2026); until then they are simply skipped.
 */
export const DEMO_CLASS_AP_TYPE_KINDS = [
  'ap_lang_synthesis',
  'ap_lang_rhetorical_analysis',
  'ap_lang_argument',
] as const;

/**
 * Brian (Dec 14 2026): Brian Teacher sees the assignment types a free-tier
 * teacher gets, Short Response as an eighth, and the AP types being built.
 * Nothing else from the demo's catalog (GBA 300, Nonverbal Communication,
 * ACT, QA types). The seed saves this list on his membership, so it scopes him
 * alone and leaves every other demo persona's tiles as they are.
 */
export const DEMO_CLASS_TEACHER_TYPE_KINDS: readonly string[] = [
  ...FREE_CLASSROOM_BUNDLE_KIND_ORDER,
  'daily_pages',
  ...DEMO_CLASS_AP_TYPE_KINDS,
];

export type DemoClassAbility =
  | 'advanced'
  | 'proficient'
  | 'developing'
  | 'basic'
  | 'beginning';

export type DemoClassStudent = {
  /** 1-20, also the order the roster is written in. */
  index: number;
  name: string;
  email: string;
  editable: boolean;
  /** Null for the editable five: Brian decides how well they write. */
  ability: DemoClassAbility | null;
  /** What makes this writer sound like one particular ninth grader. */
  voice: string | null;
};

const EDITABLE_NAMES = [
  'Aaliyah Abbott',
  'Aaron Acosta',
  'Abigail Adams',
  'Adrian Aguilar',
  'Aiden Allen',
] as const;

/**
 * 2 advanced, 3 proficient, 5 developing, 3 basic, 2 beginning: a bell curve.
 * No first or last name starts with A, so the editable five stay on top
 * whichever name a list sorts by.
 */
const AUTO_STUDENTS: Array<{
  name: string;
  ability: DemoClassAbility;
  voice: string;
}> = [
  {
    name: 'Maya Patel',
    ability: 'advanced',
    voice:
      'Reads constantly. Precise, varied sentences, embeds short quotations smoothly, sometimes a little showy with vocabulary.',
  },
  {
    name: 'Ethan Brooks',
    ability: 'advanced',
    voice:
      'Debate team. Builds tight, logical arguments and anticipates counterarguments, but his prose can be dry.',
  },
  {
    name: 'Sofia Ramirez',
    ability: 'proficient',
    voice:
      'Organized and careful. Clear topic sentences and solid evidence, analysis sometimes stays on the surface.',
  },
  {
    name: 'Marcus Johnson',
    ability: 'proficient',
    voice:
      'Confident and conversational. Good ideas and real voice, occasionally drifts from the prompt or summarizes instead of analyzing.',
  },
  {
    name: 'Hannah Kim',
    ability: 'proficient',
    voice:
      'Quiet, thoughtful. Insightful observations, slightly underdeveloped conclusions.',
  },
  {
    name: 'Carlos Mendoza',
    ability: 'developing',
    voice:
      'Multilingual learner (Spanish at home). Strong ideas, some verb tense and article errors, a few run-on sentences.',
  },
  {
    name: 'Emily Carter',
    ability: 'developing',
    voice:
      'Follows the formula closely. Restates the prompt as her thesis, evidence is present but loosely explained.',
  },
  {
    name: 'Jamal Washington',
    ability: 'developing',
    voice:
      'Funny and energetic. Informal word choice ("kind of," "a lot," "stuff"), good instincts, uneven paragraphing.',
  },
  {
    name: 'Lily Nguyen',
    ability: 'developing',
    voice:
      'Careful with grammar, but plays it safe. Leans on plot summary and general statements instead of specific evidence.',
  },
  {
    name: 'Tyler Reed',
    ability: 'developing',
    voice:
      'Athlete, often rushed. Decent claim, thin support, comma splices, ends abruptly.',
  },
  {
    name: 'Brianna Scott',
    ability: 'basic',
    voice:
      'Writes the way she talks. Long paragraphs, repeats the same point, few quotations, some misspellings.',
  },
  {
    name: 'Kevin Murphy',
    ability: 'basic',
    voice:
      'Does the minimum. Short, vague answers, a thesis that is really a fact, little evidence.',
  },
  {
    name: 'Destiny Howard',
    ability: 'basic',
    voice:
      'Personal and earnest. Connects everything to her own life, loses the text along the way, frequent fragments.',
  },
  {
    name: 'Jake Foster',
    ability: 'beginning',
    voice:
      'Struggles to get started. Very short response, mostly summary or opinion, spelling and capitalization errors, no clear structure.',
  },
  {
    name: 'Luis Torres',
    ability: 'beginning',
    voice:
      'Newcomer still learning English. Simple sentences, frequent grammar errors, a real idea buried inside.',
  },
];

export function demoClassStudentEmail(index: number) {
  return `demo.class.s${String(index).padStart(2, '0')}@yawp.local`;
}

export const DEMO_CLASS_STUDENTS: readonly DemoClassStudent[] = [
  ...EDITABLE_NAMES.map((name, offset) => ({
    index: offset + 1,
    name: `${name} (editable)`,
    email: demoClassStudentEmail(offset + 1),
    editable: true,
    ability: null,
    voice: null,
  })),
  ...AUTO_STUDENTS.map((student, offset) => ({
    index: EDITABLE_NAMES.length + offset + 1,
    name: student.name,
    email: demoClassStudentEmail(EDITABLE_NAMES.length + offset + 1),
    editable: false,
    ability: student.ability,
    voice: student.voice,
  })),
];

export const DEMO_CLASS_AUTO_STUDENTS = DEMO_CLASS_STUDENTS.filter(
  (student) => !student.editable
);

export function demoClassAutoStudentByEmail(email: string | null | undefined) {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  return (
    DEMO_CLASS_AUTO_STUDENTS.find((student) => student.email === normalized) ??
    null
  );
}

export function isDemoClassTeacherEmail(email: string | null | undefined) {
  return email?.trim().toLowerCase() === DEMO_CLASS_TEACHER.email;
}
