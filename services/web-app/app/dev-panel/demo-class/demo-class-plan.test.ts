import { describe, expect, test } from 'bun:test';
import {
  DEMO_CLASS_AUTO_STUDENTS,
  DEMO_CLASS_STUDENTS,
  DEMO_CLASS_TEACHER_TYPE_KINDS,
  demoClassAutoStudentByEmail,
  isDemoClassTeacherEmail,
} from './demo-class-roster';
import {
  DEMO_CLASS_STARTER_ASSIGNMENTS,
  buildDemoClassWriterMessage,
  demoClassTextToDocument,
  planDemoClassStates,
} from './demo-class-plan';
import { parseAssignmentExitTicket } from '~/utils/assignment-exit-ticket.server';
import { FREE_CLASSROOM_ASSIGNMENT_KINDS } from '~/domain/free-tier/free-classroom-assignment-kinds';

function countStates(states: Map<string, string>) {
  const counts: Record<string, number> = {};
  for (const state of states.values()) counts[state] = (counts[state] ?? 0) + 1;
  return counts;
}

describe('demo class roster', () => {
  test('20 students, the first five editable and the rest on a bell curve', () => {
    expect(DEMO_CLASS_STUDENTS).toHaveLength(20);
    expect(DEMO_CLASS_STUDENTS.slice(0, 5).every((s) => s.editable)).toBe(true);
    expect(DEMO_CLASS_STUDENTS.slice(0, 5).every((s) => s.name.endsWith(' (editable)'))).toBe(true);
    expect(DEMO_CLASS_AUTO_STUDENTS).toHaveLength(15);
    const bands: Record<string, number> = {};
    for (const s of DEMO_CLASS_AUTO_STUDENTS) bands[s.ability!] = (bands[s.ability!] ?? 0) + 1;
    expect(bands).toEqual({ advanced: 2, proficient: 3, developing: 5, basic: 3, beginning: 2 });
  });

  test('editable students sort first by first name and by last name', () => {
    const byFirst = [...DEMO_CLASS_STUDENTS].sort((a, b) => a.name.localeCompare(b.name));
    const lastName = (name: string) => name.replace(' (editable)', '').split(' ').slice(-1)[0]!;
    const byLast = [...DEMO_CLASS_STUDENTS].sort((a, b) =>
      lastName(a.name).localeCompare(lastName(b.name))
    );
    expect(byFirst.slice(0, 5).every((s) => s.editable)).toBe(true);
    expect(byLast.slice(0, 5).every((s) => s.editable)).toBe(true);
  });

  test('emails are unique and only auto students are matched for auto-fill', () => {
    expect(new Set(DEMO_CLASS_STUDENTS.map((s) => s.email)).size).toBe(20);
    expect(demoClassAutoStudentByEmail(DEMO_CLASS_STUDENTS[0]!.email)).toBeNull();
    expect(demoClassAutoStudentByEmail(DEMO_CLASS_STUDENTS[5]!.email.toUpperCase())?.index).toBe(6);
    expect(isDemoClassTeacherEmail('Demo.Brian.Teacher@yawp.local')).toBe(true);
    expect(isDemoClassTeacherEmail('dev.teacher@yawp.local')).toBe(false);
  });
});

describe('planDemoClassStates', () => {
  test('live: twelve submitted, three drafting, nothing graded', () => {
    const states = planDemoClassStates({ mode: 'live', seedKey: 'class-assignment-1' });
    expect(states.size).toBe(15);
    expect(countStates(states)).toEqual({ submitted: 12, in_progress: 3 });
  });

  test('starter: three drafting, five waiting, seven graded with four released', () => {
    for (const seedKey of ['a', 'b', 'cmxyz123', 'another-id']) {
      const states = planDemoClassStates({ mode: 'starter', seedKey });
      expect(countStates(states)).toEqual({
        in_progress: 3,
        submitted: 5,
        graded: 3,
        graded_released: 4,
      });
    }
  });

  test('graded work covers the top and the bottom of the class', () => {
    const states = planDemoClassStates({ mode: 'starter', seedKey: 'spread' });
    const gradedAbilities = new Set(
      DEMO_CLASS_AUTO_STUDENTS.filter((s) => states.get(s.email)?.startsWith('graded')).map(
        (s) => s.ability
      )
    );
    expect(gradedAbilities.size).toBeGreaterThanOrEqual(4);
  });

  test('is stable for one assignment and varies across assignments', () => {
    const first = planDemoClassStates({ mode: 'live', seedKey: 'same' });
    const again = planDemoClassStates({ mode: 'live', seedKey: 'same' });
    expect([...again.entries()]).toEqual([...first.entries()]);
    const drafters = new Set<string>();
    for (const seedKey of ['one', 'two', 'three', 'four', 'five', 'six']) {
      for (const [email, state] of planDemoClassStates({ mode: 'live', seedKey })) {
        if (state === 'in_progress') drafters.add(email);
      }
    }
    expect(drafters.size).toBeGreaterThan(3);
  });
});

describe('writer prompt and document text', () => {
  const student = DEMO_CLASS_AUTO_STUDENTS[0]!;

  test('names the prompt, the steps, the ability, and whether it is a draft', () => {
    const message = buildDemoClassWriterMessage({
      student,
      assignmentTypeTitle: 'The Thesis-Driven Essay',
      assignmentTitle: 'Is Odysseus a Hero?',
      prompt: 'Is Odysseus a hero worth admiring?',
      steps: ['Pre-writing', 'Write your thesis'],
      draft: true,
    });
    expect(message).toContain('Is Odysseus a hero worth admiring?');
    expect(message).toContain('Write your thesis');
    expect(message).toContain('An A student');
    expect(message).toContain('has NOT finished');
    const full = buildDemoClassWriterMessage({
      student,
      assignmentTypeTitle: null,
      assignmentTitle: null,
      prompt: 'Prompt',
      steps: [],
      draft: false,
    });
    expect(full).toContain('complete, submitted response');
    expect(full).not.toContain('walks students through');
  });

  test('turns paragraphs into editor HTML and escapes markup', () => {
    const doc = demoClassTextToDocument('First line\nstill first.\n\n\nSecond <b>&</b> last.\n');
    expect(doc.text).toBe('First line still first.\n\nSecond <b>&</b> last.');
    expect(doc.html).toBe(
      '<p>First line still first.</p><p></p><p>Second &lt;b&gt;&amp;&lt;/b&gt; last.</p>'
    );
  });

  test('centers a title and leaves a blank line under it and between paragraphs', () => {
    const doc = demoClassTextToDocument(
      'TITLE: The Hunter Becomes the Hunted\n\nFirst paragraph.\n\nSecond paragraph.'
    );
    expect(doc.html).toBe(
      '<p style="text-align: center">The Hunter Becomes the Hunted</p><p></p>' +
        '<p>First paragraph.</p><p></p><p>Second paragraph.</p>'
    );
    expect(doc.text).toBe('The Hunter Becomes the Hunted\n\nFirst paragraph.\n\nSecond paragraph.');
  });

  test('a single paragraph has no spacer and no title', () => {
    expect(demoClassTextToDocument('Just one.').html).toBe('<p>Just one.</p>');
  });
});

describe('starter assignments', () => {
  test('cover every free-tier bundle kind plus Short Response, and nothing else', () => {
    const kinds = DEMO_CLASS_STARTER_ASSIGNMENTS.map((a) => a.kind);
    for (const kind of FREE_CLASSROOM_ASSIGNMENT_KINDS) expect(kinds).toContain(kind);
    for (const kind of kinds) expect(DEMO_CLASS_TEACHER_TYPE_KINDS).toContain(kind);
    expect(kinds).toContain('daily_pages');
    expect(kinds).not.toContain('act_writing');
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  test('the exit ticket parses the way the builder posts it', () => {
    const starter = DEMO_CLASS_STARTER_ASSIGNMENTS.find((a) => a.kind === 'exit_ticket')!;
    const form = new FormData();
    form.set('exitTicketPromptVersion', '3');
    form.set('exitTicketKind', 'reflection');
    form.set('exitTicketPromptText', starter.prompt);
    form.set('submitForGrade', 'true');
    const parsed = parseAssignmentExitTicket(form);
    expect(parsed.success).toBe(true);
  });
});
