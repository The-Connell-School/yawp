import { describe, expect, test } from 'bun:test';
import {
  builderExitToFromTypePage,
  LESSON_MADE_PARAM,
  lessonBackHref,
  lessonMadeHref,
  stackCreateLink,
  type WritingTypeIds,
} from './stack-create-link';

const typeIds = { dailyPages: 'dp-type', classStarter: 'cs-type', exitTicket: 'et-type' };

describe("stackCreateLink (Brian's run 2, A5)", () => {
  test('a class starter goes to the Class Starter sheet with its prompt', () => {
    const link = stackCreateLink({
      kind: 'class-starter',
      content: 'Write about something you carry.',
      blockKey: 'dp',
      sourceContent: null,
      typeIds,
      conversationId: 'plan-1',
    });
    expect(link?.label).toBe('Create this class starter in Yawp!');
    expect(link?.href).toContain('/app/assignment-types/cs-type?');
    expect(link?.href).toContain('newPrompt=Write+about+something+you+carry.');
    expect(link?.href).toContain('fromLesson=plan-1');
    expect(link?.href).toContain('back=stack');
  });

  test('a Short Response prompt goes to Short Response, without any old id footer', () => {
    const link = stackCreateLink({
      kind: 'daily-pages',
      content: 'Explain your claim.\n\n_Daily Pages prompt sf-ev-03_',
      blockKey: 'dp:1',
      sourceContent: null,
      typeIds,
      conversationId: 'plan-1',
    });
    expect(link?.label).toBe('Create this Short Response prompt in Yawp!');
    expect(link?.href).toContain('/app/assignment-types/dp-type?');
    expect(decodeURIComponent(link!.href)).not.toContain('sf-ev-03');
  });

  test('an exit ticket is rebuilt from the reply it came from', () => {
    const link = stackCreateLink({
      kind: 'exit-ticket',
      content: 'What weighed nothing?',
      blockKey: 'ticket:1',
      sourceContent:
        '```yawp-exit-ticket\nmode: basic\n```\n\n```yawp-exit-ticket\nmode: specific\nfocus: explain-concept\ntopic: weight\nanswer: objective\n```',
      typeIds,
      conversationId: 'plan-1',
    });
    expect(link?.label).toBe('Create this exit ticket in Yawp!');
    expect(link?.href).toContain('/app/assignment-types/et-type');
    expect(decodeURIComponent(link!.href)).toContain('weight');
  });

  test('nothing for a handout, or when the school has no such assignment', () => {
    expect(
      stackCreateLink({
        kind: 'handout',
        content: 'Read.',
        blockKey: '0',
        sourceContent: null,
        typeIds,
        conversationId: 'plan-1',
      })
    ).toBeNull();
    expect(
      stackCreateLink({
        kind: 'class-starter',
        content: 'Write.',
        blockKey: 'dp',
        sourceContent: null,
        typeIds: { ...typeIds, classStarter: null },
        conversationId: 'plan-1',
      })
    ).toBeNull();
  });
});

describe("stackCreateLink — every writing step (Brian's run 3, item 4)", () => {
  const base = { blockKey: 'st:5', sourceContent: null, typeIds, conversationId: 'plan-1' };

  test('a closing with an exit ticket written in prose gets the exit ticket sheet', () => {
    const link = stackCreateLink({
      ...base,
      kind: 'step',
      title: 'Closing (3 min)',
      content: 'Exit ticket: one object, one sentence about why it matters.',
    });
    expect(link?.label).toBe('Create this exit ticket in Yawp!');
    expect(link?.href).toContain('/app/assignment-types/et-type?');
    expect(decodeURIComponent(link!.href.replace(/\+/g, ' '))).toContain(
      'one object, one sentence about why it matters'
    );
  });

  test('a quick write in a step goes to the Class Starter sheet', () => {
    const link = stackCreateLink({
      ...base,
      kind: 'step',
      title: 'Quick write (4 min)',
      content: 'Students write for four minutes: "What is the heaviest thing you carry?"',
    });
    expect(link?.label).toBe('Create this quick write in Yawp!');
    expect(decodeURIComponent(link!.href.replace(/\+/g, ' '))).toContain('newPrompt=What is the heaviest thing you carry?');
  });

  test('a step where nobody writes has no button', () => {
    expect(
      stackCreateLink({ ...base, kind: 'step', title: 'Hook (15 min)', content: 'Pairs share one object.' })
    ).toBeNull();
  });

  test('a Thesis Essay module goes to the thesis sheet', () => {
    const link = stackCreateLink({
      ...base,
      kind: 'step',
      stepType: 'thesis_essay',
      title: 'Finding a claim (15 min)',
      content: 'Students draft a working claim: what is this book really about?',
      typeIds: { ...typeIds, thesis: 'th-type' },
    });
    expect(link?.label).toBe('Create this Thesis Essay assignment in Yawp!');
    expect(link?.href).toContain('/app/assignment-types/th-type?');
  });

  test('the link says which piece it came from, so creating it can be remembered', () => {
    const link = stackCreateLink({
      ...base,
      kind: 'class-starter',
      content: 'Write.',
      materialId: 'mat-9',
    });
    expect(link?.href).toContain('fromPiece=m%3Amat-9');
  });

  test('once created: "✓ Assignment created", and where (Oct 24 handoff, task 1)', () => {
    const link = stackCreateLink({
      ...base,
      kind: 'class-starter',
      content: 'Write.',
      created: { href: '/app/assignment-types/cs-type', from: 'chat' },
    });
    expect(link).toEqual({
      label: 'Assignment created',
      href: '/app/assignment-types/cs-type',
      created: true,
      where: 'in the planner chat',
    });
    // Marked before the record existed: no "where".
    expect(stackCreateLink({ ...base, kind: 'class-starter', content: 'Write.', created: { href: '/x' } })?.where).toBeNull();
  });
});

describe("lessonBackHref (Brian's run 4, item 4)", () => {
  test('from the stack page: back to the run of show', () => {
    expect(lessonBackHref('plan-1', 'stack')).toBe('/app/lesson-planner/plan-1/packet');
  });
  test('from the chat: back to the chat', () => {
    expect(lessonBackHref('plan-1', null)).toBe('/app/lesson-planner?c=plan-1');
  });
});

describe("reflections and pre-writes can be made in Yawp! (Brian's run 5, item 6)", () => {
  const typeIds = { dailyPages: 'dp', classStarter: 'cs', exitTicket: 'et' };
  test('a pre-write or a written reflection offers a quick write', () => {
    for (const content of ['Pre-write: who should lead the boys, and why?', 'A written reflection: what changed in Ralph today?']) {
      const link = stackCreateLink({ kind: 'step', title: 'Wrap-up', content, blockKey: 'st', sourceContent: null, typeIds, conversationId: 'plan-1' });
      expect(link?.label).toBe('Create this quick write in Yawp!');
    }
  });
});

test("the writing moments from Brian's week offer a Yawp! quick write (run 5, round 2)", () => {
  const typeIds = { dailyPages: 'dp', classStarter: 'cs', exitTicket: 'et' };
  for (const content of [
    'Hook: a one-sentence written answer to "When do rules matter?"',
    'Class starter: 90 seconds of writing on the conch.',
    'Closing: students write one sentence in their notes about Ralph.',
  ]) {
    const link = stackCreateLink({ kind: 'step', title: 'Step', content, blockKey: 'st', sourceContent: null, typeIds, conversationId: 'plan-1' });
    expect(link?.label).toBe('Create this quick write in Yawp!');
  }
});

describe("lessonMadeHref (Kevin's note 6b)", () => {
  test('goes back to where the piece was made from, saying it was made', () => {
    expect(lessonMadeHref('plan-1', 'stack')).toBe('/app/lesson-planner/plan-1/packet?made=1');
    expect(lessonMadeHref('plan-1', null)).toBe('/app/lesson-planner?c=plan-1&made=1');
  });
});

describe("Kevin's lecture steps (Nov 6): a context step about writing gets no Create button", () => {
  const typeIds = { dailyPages: 'dp', classStarter: 'cs', exitTicket: 'et', thesis: 'th' };
  const link = (title: string, stepType: string, content: string) =>
    stackCreateLink({ kind: 'step', title, stepType, content, blockKey: 'st', sourceContent: null, typeIds, conversationId: 'c1' });

  test('tagged context, a step named for writing is the teacher talking', () => {
    expect(link('The shape of a critical essay', 'context', 'Walk through the form on the slide.')).toBeNull();
    expect(link('Pre-writing: what it is and why', 'context', 'Explain why we pre-write before we draft.')).toBeNull();
  });

  test('with a written prompt in it, a context step still gets the button', () => {
    expect(link('Pre-writing slides', 'context', 'Pre-write: what do you already think about the prompt?')?.label).toBe(
      'Create this quick write in Yawp!'
    );
  });
});

describe("the teacher's say on the type (Kevin, Nov 6): a smart default, and every other type one click away", () => {
  const all: WritingTypeIds = { dailyPages: 'dp', classStarter: 'cs', exitTicket: 'et', thesis: 'ts', prewriting: 'pw' };
  const step = (title: string, content: string, typeIds: WritingTypeIds = all) =>
    stackCreateLink({ kind: 'step', title, stepType: 'activity', content, blockKey: 'st', sourceContent: null, typeIds, conversationId: 'c1', materialId: 'm1' });

  test('a pre-write goes to Pre-Writing when the school has it, with the same prompt', () => {
    const link = step('Pre-write', 'Students pre-write for 15 minutes on the prompt from the slide.')!;
    expect(link.label).toBe('Create this pre-write in Yawp!');
    expect(link.href).toMatch(/^\/app\/assignment-types\/pw\?/);
    expect(link.href).toContain('fromPiece=m%3Am1');
    expect(link.href).toContain('back=stack');
    // The alternatives: every other prompt type, the same prompt, the same way back.
    expect(link.options!.map((option) => [option.type, option.name])).toEqual([
      ['class-starter', 'Class Starter'],
      ['daily-pages', 'Short Response'],
      ['thesis-statement', 'Thesis Statement'],
    ]);
    for (const option of link.options!) {
      expect(option.href).toContain('newPrompt=Students+pre-write+for+15+minutes');
      expect(option.href).toContain('back=stack');
      expect(option.href).toContain('fromPiece=m%3Am1');
    }
    expect(link.options!.find((option) => option.type === 'daily-pages')!.href).toMatch(/^\/app\/assignment-types\/dp\?/);
  });

  test('without a Pre-Writing type, a pre-write is a Class Starter as before, and Pre-Writing is not offered', () => {
    const link = step('Pre-write', 'Students pre-write for 15 minutes.', { ...all, prewriting: null })!;
    expect(link.label).toBe('Create this quick write in Yawp!');
    expect(link.href).toMatch(/^\/app\/assignment-types\/cs\?/);
    expect(link.options!.map((option) => option.type)).toEqual(['daily-pages', 'thesis-statement']);
  });

  test('a quick write defaults to Class Starter, with Pre-Writing among the alternatives', () => {
    const link = step('Quick write (5 min)', 'Quick write: one thing you noticed.')!;
    expect(link.href).toMatch(/^\/app\/assignment-types\/cs\?/);
    expect(link.options!.map((option) => option.type)).toEqual(['daily-pages', 'prewriting', 'thesis-statement']);
  });

  test('an exit ticket keeps its own sheet and offers the prompt types too', () => {
    const link = step('Closing', 'Exit ticket: what is your thesis, in one sentence?')!;
    expect(link.label).toBe('Create this exit ticket in Yawp!');
    expect(link.options!.map((option) => option.type)).toEqual(['class-starter', 'daily-pages', 'prewriting', 'thesis-statement']);
  });

  test('a school with one writing type gets no chooser', () => {
    const link = step('Quick write', 'Quick write: one thing.', { dailyPages: null, classStarter: 'cs', exitTicket: null, thesis: null, prewriting: null })!;
    expect(link.options).toBeUndefined();
  });

  test('an assignment already made offers nothing to re-create', () => {
    const link = stackCreateLink({ kind: 'step', title: 'Pre-write', stepType: 'activity', content: 'Students pre-write.', blockKey: 'st', sourceContent: null, typeIds: all, conversationId: 'c1', created: { href: '/app/assignment-types/pw' } })!;
    expect(link.created).toBe(true);
    expect(link.options).toBeUndefined();
  });
});


describe('builderExitToFromTypePage (Kevin, Dec 3: the prompt never reached the builder)', () => {
  test('drops the handed-off prompt so coming back does not open the builder again', () => {
    expect(builderExitToFromTypePage('/app/assignment-types/t1', '?newPrompt=Who+speaks%3F')).toBe(
      '/app/assignment-types/t1'
    );
  });

  test('a piece made from a lesson comes back saying so, with the way back kept', () => {
    const exitTo = builderExitToFromTypePage(
      '/app/assignment-types/t1',
      '?newPrompt=Who+speaks%3F&fromLesson=plan-1&back=stack&fromPiece=b%3Amsg-1%3Adp'
    );
    const url = new URL(exitTo, 'http://local');
    expect(url.pathname).toBe('/app/assignment-types/t1');
    expect(url.searchParams.get('newPrompt')).toBeNull();
    expect(url.searchParams.get('fromLesson')).toBe('plan-1');
    expect(url.searchParams.get('back')).toBe('stack');
    expect(url.searchParams.get('fromPiece')).toBe('b:msg-1:dp');
    expect(url.searchParams.get(LESSON_MADE_PARAM)).toBe('1');
  });

  test('without a lesson piece there is nothing to record', () => {
    const exitTo = builderExitToFromTypePage('/app/assignment-types/t1', '?newPrompt=x&fromLesson=plan-1');
    expect(new URL(exitTo, 'http://local').searchParams.get(LESSON_MADE_PARAM)).toBeNull();
  });
});

/**
 * A cold write (Kevin, Dec 9): an in-class essay students write on their own,
 * so the tutor starts off. The steps below are as the planner wrote them in a
 * pass on three cold-write requests.
 */
describe('a cold write starts with the tutor off', () => {
  const thesisTypes: WritingTypeIds = { ...typeIds, thesis: 'th-type', prewriting: 'pw-type' };
  const coldWriteStep = {
    kind: 'step',
    stepType: 'thesis_essay',
    title: 'Cold write (36 min)',
    content: [
      'Students write in Yawp! as a Thesis-Driven Essay.',
      '',
      "Write: At the end of Of Mice and Men, George shoots Lennie by the river. Was George's choice an act of mercy, a betrayal, or something else?",
      '',
      '1. Put a rough pacing guide on the board.',
    ].join('\n'),
    blockKey: 'st:1',
    sourceContent: null,
    typeIds: thesisTypes,
    conversationId: 'plan-1',
  };
  const tutorOf = (href: string) => new URL(href, 'http://local').searchParams.get('tutor');

  test('with the flag on, the link asks for the tutor off and says it is a cold write', () => {
    const link = stackCreateLink({ ...coldWriteStep, coldWrite: true })!;
    expect(link.label).toBe('Create this cold write in Yawp!');
    expect(link.href).toContain('/app/assignment-types/th-type?');
    expect(tutorOf(link.href)).toBe('off');
  });

  test('every other type the chooser offers keeps the tutor off too', () => {
    const link = stackCreateLink({ ...coldWriteStep, coldWrite: true })!;
    expect(link.options?.length).toBeGreaterThan(0);
    for (const option of link.options!) expect(tutorOf(option.href)).toBe('off');
  });

  test('a timed or in-class essay is a cold write by another name', () => {
    for (const title of ['Timed essay (40 min)', 'In-class essay (45 min)', 'On-demand essay (30 min)', 'Baseline essay (40 min)']) {
      const link = stackCreateLink({ ...coldWriteStep, title, coldWrite: true })!;
      expect(tutorOf(link.href)).toBe('off');
    }
  });

  test('a short cold write (a quick write) keeps the tutor off as well', () => {
    const link = stackCreateLink({
      ...coldWriteStep,
      stepType: 'activity',
      title: 'Cold write (15 min)',
      content: 'Write: What does George owe Lennie? One paragraph, on your own.',
      coldWrite: true,
    })!;
    expect(tutorOf(link.href)).toBe('off');
  });

  test('a step that only talks about the cold write is not one', () => {
    const prep = stackCreateLink({
      ...coldWriteStep,
      stepType: 'activity',
      title: "Prep for Friday's cold write (10 min)",
      content: 'Quick write: which scene would you write about, and why?',
      coldWrite: true,
    })!;
    expect(tutorOf(prep.href)).toBeNull();
    expect(prep.label).not.toContain('cold write');
  });

  test('with the flag off, nothing changes: the tutor is left to its default', () => {
    const link = stackCreateLink(coldWriteStep)!;
    expect(link.label).toBe('Create this Thesis Essay assignment in Yawp!');
    expect(tutorOf(link.href)).toBeNull();
    for (const option of link.options ?? []) expect(tutorOf(option.href)).toBeNull();
  });

  test('an essay that is not a cold write keeps the tutor on', () => {
    const link = stackCreateLink({ ...coldWriteStep, title: 'Drafting (30 min)', coldWrite: true })!;
    expect(tutorOf(link.href)).toBeNull();
  });
});

describe('a Thesis Essay step carries its Write: line as the prompt', () => {
  const step = (content: string) =>
    stackCreateLink({
      blockKey: 'st:5',
      sourceContent: null,
      conversationId: 'plan-1',
      kind: 'step',
      stepType: 'thesis_essay',
      title: 'Timed essay (40 min)',
      content,
      typeIds: { ...typeIds, thesis: 'th-type' },
    })!;
  const promptOf = (href: string) => new URL(href, 'http://local').searchParams.get('newPrompt');

  test('the question after "Write:", not the line about where students write', () => {
    const link = step(
      'This is a Thesis-Driven Essay in Yawp!, written alone from start to finish.\n\nWrite: Was Proctor’s choice worth what it cost? Take a position.\n\n1. Circulate.'
    );
    expect(promptOf(link.href)).toBe('Was Proctor’s choice worth what it cost? Take a position.');
  });

  test('without the "Write:" label itself, even when it is the first line', () => {
    const link = step('Write: Was Proctor’s choice worth what it cost?\n\n1. Circulate.');
    expect(promptOf(link.href)).toBe('Was Proctor’s choice worth what it cost?');
  });

  test('a bold label reads the same', () => {
    const link = step('Students draft.\n\n**Write:** Was Proctor’s choice worth what it cost?');
    expect(promptOf(link.href)).toBe('Was Proctor’s choice worth what it cost?');
  });

  test('without the Markdown around a title', () => {
    const link = step('Write: In F. Scott Fitzgerald’s *The Great Gatsby*, what does **longing** cost?');
    expect(promptOf(link.href)).toBe('In F. Scott Fitzgerald’s The Great Gatsby, what does longing cost?');
  });

  test('a step with no Write: line keeps its first line, as before', () => {
    const link = step('Students draft a working claim: what is this book really about?');
    expect(promptOf(link.href)).toBe('Students draft a working claim: what is this book really about?');
  });
});

describe('builderExitToFromTypePage and the tutor', () => {
  test('drops the tutor request with the prompt, so coming back opens nothing', () => {
    expect(builderExitToFromTypePage('/app/assignment-types/t1', '?newPrompt=Why%3F&tutor=off')).toBe(
      '/app/assignment-types/t1'
    );
  });
});
