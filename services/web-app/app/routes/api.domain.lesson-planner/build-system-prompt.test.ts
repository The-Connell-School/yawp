import { describe, expect, test } from 'bun:test';
import { rubricCategories } from '~/domain/grading/rubric';
import { CLASSIC_SLIDE_LAYOUTS, GALLERY_SLIDE_LAYOUTS, validateSlideDeck } from '~/domain/lesson-planner/slide-deck';
import { MATERIAL_KINDS } from '~/domain/lesson-planner/lesson-material';
import { UNIT_PLAN_FENCE } from '~/domain/lesson-planner/unit-plan';
import { EXIT_TICKET_FENCE } from '~/domain/lesson-planner/exit-ticket-block';
import { PRACTICE_FENCE } from '~/domain/lesson-planner/practice-block';
import {
  EXIT_TICKET_ACTIVITY_OPTIONS,
  EXIT_TICKET_EXPLAIN_CLOSER,
  EXIT_TICKET_STARTER_OPTIONS,
  EXIT_TICKET_FOCUS_OPTIONS,
  EXIT_TICKET_LESSON_NOTE_FIELDS,
  EXIT_TICKET_REFLECTION_PROMPT_OPTIONS,
} from '~/domain/assignment-types/exit-ticket';
import {
  buildLessonPlannerSystemPrompt,
  buildLessonPlannerSystemPromptBlocks,
  buildTextStructureSection,
  LESSON_PLANNER_PROMPT_VERSION,
  RECOMMENDED_LESSON_PLANNER_PROMPTS,
  recommendedLessonPlannerPrompts,
  exitTicketSectionV3ForTest,
} from './build-system-prompt';
import { EXIT_TICKET_QUESTIONS_LINE } from '~/domain/assignment-types/exit-ticket';

describe('buildLessonPlannerSystemPrompt', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: 'Ms. Rivera',
    organizationName: 'Connell School',
  });

  test('includes the teacher and organization context', () => {
    expect(prompt).toContain('Ms. Rivera');
    expect(prompt).toContain('Connell School');
  });

  test('names the expertise the planner is supposed to bring', () => {
    const lower = prompt.toLowerCase();
    for (const expertise of [
      'pedagogy',
      'differentiation',
      'psychology',
      'group work',
      'audience',
    ]) {
      expect(lower).toContain(expertise);
    }
  });

  test('grounds the model in the canonical grading rubric, verbatim', () => {
    for (const category of rubricCategories) {
      expect(prompt).toContain(category.label);
      expect(prompt).toContain(category.description);
    }
  });

  test('lists the artifacts a teacher can ask for', () => {
    const lower = prompt.toLowerCase();
    for (const artifact of [
      'slide deck',
      'lecture notes',
      'activit',
      'handout',
      'exit ticket',
    ]) {
      expect(lower).toContain(artifact);
    }
  });

  test('requires parallel lessons when the teacher describes two class personalities', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('introvert');
    expect(lower).toContain('extrovert');
    // The differentiated versions must stay genuinely different, not relabeled.
    expect(lower).toContain('same objective');
  });

  test('asks for the class context it needs before planning blind', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('grade level');
    expect(lower).toContain('how long');
  });

  test('forbids inventing Yawp curriculum or class data', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('do not invent');
    expect(lower).toContain('never fabricate');
  });

  test('keeps the clickable suggestions protocol the chat UI parses', () => {
    expect(prompt).toContain('```suggestions');
  });

  test('requires suggestion chips on the turn that asks for class context', () => {
    const lower = prompt.toLowerCase();
    // The intake turn is where one-tap answers save the most typing, and the
    // planner opens with it almost every time.
    expect(lower).toContain('always end with one when you ask for class');
  });

  test('asks for whole ready-to-send answers, not fragments', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('send verbatim');
    expect(lower).toContain('a whole reply the teacher could have typed');
  });

  test('does not tell the planner to omit chips whenever it is not offering a menu', () => {
    // The old rule suppressed chips on open questions — which is exactly the
    // intake turn, where they are most useful.
    expect(prompt.toLowerCase()).not.toContain(
      'omit the block entirely when you are not asking the teacher to choose'
    );
  });

  test('drops the teacher name gracefully when it is unknown', () => {
    const anonymous = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
    });
    expect(anonymous).toContain('a teacher');
    expect(anonymous).not.toContain('null');
  });
});

describe('RECOMMENDED_LESSON_PLANNER_PROMPTS', () => {
  test('exposes a stable set of starter prompts', () => {
    expect(RECOMMENDED_LESSON_PLANNER_PROMPTS.length).toBeGreaterThan(0);
    const ids = new Set<string>();
    for (const entry of RECOMMENDED_LESSON_PLANNER_PROMPTS) {
      expect(entry.id).toBeTruthy();
      expect(entry.label).toBeTruthy();
      expect(entry.prompt).toBeTruthy();
      ids.add(entry.id);
    }
    expect(ids.size).toBe(RECOMMENDED_LESSON_PLANNER_PROMPTS.length);
  });

  test('offers the single artifacts a teacher asks for on their own', () => {
    // Not every visit is a whole period; sometimes it is just the handout.
    const ids = RECOMMENDED_LESSON_PLANNER_PROMPTS.map((entry) => entry.id);
    expect(ids).toContain('handout');
    expect(ids).toContain('exit-ticket');
    expect(ids).toContain('extra-practice');
  });
});

describe('buildLessonPlannerSystemPrompt — teaching out of Yawp', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('tells the planner to build lessons out of Yawp itself', () => {
    const lower = prompt.toLowerCase();
    for (const surface of [
      'short response',
      'quick writing lesson',
      "teacher's lounge",
      'assignment',
    ]) {
      expect(lower).toContain(surface);
    }
  });

  test('names the catalog tools it should call before improvising', () => {
    for (const tool of [
      'search_daily_pages_prompts',
      'list_writing_lessons',
      'get_writing_lesson',
      'list_lounge_materials',
      'list_assignment_types',
    ]) {
      expect(prompt).toContain(tool);
    }
  });

  test('stops making every opening option about the room’s personality', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain("do not make every option about the room's");
    expect(lower).toContain('vary what the options are for');
  });

  test('does not treat the room’s temperament as missing information', () => {
    const lower = prompt.toLowerCase();
    // It was asking every teacher how chatty the class is, then offering
    // "talkative" and "quiet" versions of the same choice.
    expect(lower).toContain(
      'do not ask how talkative, quiet, shy, or outgoing the class is'
    );
    expect(lower).toContain(
      'silence on the subject is not missing information'
    );
    expect(lower).toContain(
      'personality is one of those axes, not the default'
    );
  });

  test('does not model a room-personality option in its own example', () => {
    // The model copies the shape of the example, so the example must not be
    // the thing being discouraged.
    expect(prompt).not.toContain('They talk freely');
  });

  test('tells the model the standard option is pinned by the app', () => {
    expect(prompt).toContain(
      'Look at my classes and tell me what they need work on'
    );
    expect(prompt.toLowerCase()).toContain('do not write your own version');
  });

  test('requires real ids and links for anything it cites from the catalog', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('prompt id');
    expect(lower).toContain('link');
  });

  test('forbids naming Yawp material that did not come back from a tool', () => {
    const lower = prompt.toLowerCase();
    // The old blanket ban on naming Yawp material is gone — it must now cite
    // real catalog items and only those.
    expect(lower).toContain('never name a short response prompt');
    expect(lower).toContain('did not come back from a tool');
  });

  test('prefers existing Yawp material over inventing an activity', () => {
    expect(prompt.toLowerCase()).toContain('before you invent');
  });

  test('forbids assembling a link the tools never returned', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('came back from a tool in this conversation');
    // The app strips them; the model should know that rather than be surprised.
    expect(lower).toContain('strips any link it cannot match');
  });
});

describe('buildLessonPlannerSystemPrompt — a warm-up it wrote', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('names the fence the chat parses', () => {
    expect(prompt).toContain('```yawp-daily-pages');
  });

  test('says the block is what makes the prompt assignable', () => {
    expect(prompt.toLowerCase()).toContain(
      'creates it as a real assignment for one of the teacher'
    );
  });

  test('requires the block for a library prompt too, not only a written one', () => {
    const lower = prompt.toLowerCase();
    // A step reading "Warm-up — Daily Pages (7 min)" with no text left the
    // teacher taking it on faith that a suitable prompt existed.
    expect(lower).toContain('every short-writing prompt');
    expect(lower).toContain(
      'never name, cite, or allude to a prompt whose words you have not shown'
    );
  });

  test('shows how a library prompt carries its id', () => {
    expect(prompt).toContain('id: FW-001');
    expect(prompt.toLowerCase()).toContain('never invent one');
  });

  /**
   * One prompt is a decision made for the teacher. Three is a choice they can
   * make in the ten seconds they have before first period — and each one
   * arrives as its own card with its own assign button, so choosing is a tap.
   */
  test('offers three warm-up prompts rather than picking one', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('offer three');
    expect(lower).toContain('one block each');
    expect(lower).toContain('never hand over a single prompt');
  });

  test('keeps the three genuinely different from one another', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('three that differ');
    expect(lower).toContain('not the same question three ways');
  });

  test('tells it not to rank the options or write the choice into the plan', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('do not rank them');
    expect(lower).toContain('do not name one of the three in the step');
  });

  test('bans the "not from the library" disclaimer the teacher never wanted', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('not from the library');
    expect(lower).toContain('never write');
    // And the instruction that used to produce it is gone.
    expect(lower).not.toContain('say so in one clause');
  });

  test('keeps the prompt out of the plan as well as in the block', () => {
    expect(prompt.toLowerCase()).toContain('do not also quote the prompt');
  });
});

describe('buildLessonPlannerSystemPrompt — slide decks', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('asks for a structured deck, not a description of one', () => {
    expect(prompt).toContain('```yawp-slides');
    expect(prompt.toLowerCase()).toContain('json');
  });

  // The gallery templates are taught only with the gallery deck on.
  test('documents every classic layout the renderer can draw', () => {
    for (const layout of CLASSIC_SLIDE_LAYOUTS) {
      expect(prompt).toContain(layout);
    }
  });

  test('spells out the fields each layout takes', () => {
    // The failure that shipped: the model guessed "prompt" for a prompt slide
    // because only three layouts were shown in the example.
    expect(prompt).toContain('NOT a field called "prompt"');
    expect(prompt).toContain('`left` and `right`');
    expect(prompt).toContain('Needs `bullets`');
    expect(prompt).toContain('optional `attribution`');
  });

  test('tells it not to number steps by hand', () => {
    expect(prompt.toLowerCase()).toContain('do not write "1."');
  });

  test('names the exact fence tag', () => {
    expect(prompt).toContain('tagged exactly `yawp-slides`');
  });

  test('requires speaker notes on every slide', () => {
    expect(prompt.toLowerCase()).toContain('every slide needs speakernotes');
  });

  test('keeps the talking off the wall and in the notes', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('the notes carry the talking');
    expect(lower).toContain('one idea per slide');
  });

  test('warns that an oversized slide is rejected outright', () => {
    expect(prompt.toLowerCase()).toContain('will not render');
  });

  test('tells it to use compare for two versions side by side', () => {
    expect(prompt.toLowerCase()).toContain('two versions of the same sentence');
  });

  test('gives the limits as numbers, not as "about"', () => {
    // "Keep bullets under about fifteen words" is not a rule the model can
    // check itself against; the validator counts characters.
    expect(prompt).toContain('200 characters');
    expect(prompt).toContain('320 characters');
    expect(prompt).toContain('90 characters');
    expect(prompt).toContain('7 bullets');
  });

  test('warns off the two things that break a hand-written deck', () => {
    const lower = prompt.toLowerCase();
    // An unescaped quote in a speaker note, and a time box written as a range.
    expect(lower).toContain('never type a double quote inside a json string');
    expect(lower).toContain('must be a plain number');
  });

  /**
   * The bug: a lesson plan that told the teacher to "project the first slide of
   * the deck below" when no deck was in the reply and none was in the packet.
   * The plan and the deck are separate turns by design — the app pins "Build
   * the slide deck for this lesson" — so the plan must never point forward at
   * one.
   */
  test('forbids pointing at a deck it has not built', () => {
    const lower = prompt.toLowerCase();

    expect(lower).toContain('never point at a deck you have not built');
    // The exact phrasings it reached for.
    expect(lower).toContain('the deck below');
    expect(lower).toContain('stands on its own');
  });

  test('says a deck that does exist is named, not placed', () => {
    // "Below" is a lie once the deck is a card of its own or a page in the
    // packet, which is everywhere the teacher actually meets it.
    expect(prompt.toLowerCase()).toContain('name it, never place it');
  });

  test('forbids claiming a deck rendered, because it cannot see the screen', () => {
    const lower = prompt.toLowerCase();
    // What actually happened: the deck failed validation, and the planner told
    // the teacher to scroll down and look for it.
    expect(lower).toContain('you cannot see the teacher');
    expect(lower).toContain('never tell them to scroll');
    expect(lower).toContain('build the deck again');
  });
});

describe('buildLessonPlannerSystemPrompt — handing over real material', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('asks for material as its own block, not as text to copy out', () => {
    expect(prompt).toContain('```yawp-material');
    for (const kind of MATERIAL_KINDS) {
      expect(prompt).toContain(kind);
    }
  });

  test('says the material is Markdown, not JSON', () => {
    // Escaping a whole handout into a JSON string is the shape that cost
    // teachers their slide decks.
    expect(prompt).toContain('ordinary Markdown (NOT JSON');
  });

  test('forbids telling a teacher to supply an example it did not write', () => {
    const lower = prompt.toLowerCase();
    // "Model with two versions of the same paragraph" — written by whom?
    expect(lower).toContain(
      'never tell a teacher to supply an example you did not write'
    );
    expect(lower).toContain('is homework you handed the teacher');
  });

  test('stops burying handouts in a collapsible', () => {
    expect(prompt).not.toContain('<details><summary>');
    expect(prompt.toLowerCase()).toContain('not in a collapsible');
  });

  test('will not invent a warm-up before it has really searched', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('never write your own prompt without searching');
    expect(lower).toContain('never search once and give up');
  });
  test('scopes "below" to the reply that carries the block', () => {
    // The house style for pointing at material is "the two drafts below",
    // which the planner generalised into pointing at things that were not
    // there at all.
    expect(prompt.toLowerCase()).toContain(
      'only true for a block in this reply'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — what the lesson already has', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    lessonInventory: [
      { slot: 'deck', kind: 'slides', title: 'Evidence that earns its place' },
      {
        slot: 'handout:diagnose-repair',
        kind: 'handout',
        title: 'Diagnose & Repair',
      },
    ],
  });

  test('lists what the teacher has already filed, with its slot', () => {
    expect(prompt).toContain('Evidence that earns its place');
    expect(prompt).toContain('handout:diagnose-repair');
    expect(prompt).toContain('Diagnose & Repair');
  });

  test('tells it to revise what exists instead of building a second one', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('do not build a second');
    expect(lower).toContain('reuse its slot');
  });

  test('makes it say what a change leaves out of date', () => {
    const lower = prompt.toLowerCase();
    // Changing the plan quietly invalidates the deck built from it.
    expect(lower).toContain('now out of date');
    expect(lower).toContain('offer to update');
  });

  test('says nothing at all when the lesson is empty', () => {
    const empty = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
    });
    expect(empty).not.toContain('What this lesson already contains');
  });
});

describe('buildLessonPlannerSystemPrompt — asking with controls', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('names the block the chat renders into controls', () => {
    expect(prompt).toContain('```yawp-ask');
    expect(prompt).toContain('minutes: 50');
    expect(prompt).toContain('activities');
  });

  test('asks for the length with the slider rather than in words', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('5 to 90 minutes');
    expect(lower).toContain('never ask for the length in words');
  });

  test('says when the activity list is worth asking for and when it is not', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('could genuinely be built more than one way');
    expect(lower).toContain('do not ask for it when');
  });

  test('keeps the machinery off the teacher’s screen', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('do not list the activities yourself');
    expect(lower).toContain('never mention the block');
  });
});

describe('buildLessonPlannerSystemPrompt — the plan comes first', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('forbids a preamble in front of the lesson', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('open with the lesson');
    expect(lower).toContain('first line is the lesson');
  });

  test('forbids narrating its own process', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('never narrate your own process');
    expect(lower).toContain('i searched for');
  });

  test('no longer asks it to explain why it built its own deck', () => {
    // That instruction was producing the preamble it is now told not to write.
    expect(prompt).not.toContain('and say that is why');
  });

  /**
   * The blurb that kept showing up above the title: an acknowledgement of the
   * teacher's answer, then an account of which Lounge material fit and which
   * slides of it to skip. None of it is the lesson, and a teacher reopening
   * the plan reads past it every time.
   */
  test('forbids an acknowledgement or a material round-up above the title', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('nothing goes above the title');
    expect(lower).toContain("here's everything i need");
  });

  test('keeps slide-range reasoning on the step that projects them', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('passed over');
    expect(lower).toContain('belongs in the `yawp-resource` block on the step');
  });
});

describe('buildLessonPlannerSystemPrompt — bringing material in', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('names the fence the chat renders as an openable card', () => {
    expect(prompt).toContain('```yawp-resource');
    expect(prompt).toContain('href:');
    expect(prompt).toContain('kind: slides');
  });

  test('forbids sending the teacher off to find it themselves', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('never send a teacher looking');
    expect(lower).toContain('that is a set of directions');
  });

  test('warns that an invented address costs them the material', () => {
    expect(prompt.toLowerCase()).toContain(
      'yawp! deletes any block whose address did not come back from a tool'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — only claim what it has read', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('sends it to open the file before it describes one', () => {
    // list_lounge_materials returns a name, a type and an address — never the
    // contents. read_lounge_material is the difference between "slides 4–9
    // cover how to introduce a quote" being a fact and being invented.
    const lower = prompt.toLowerCase();
    expect(lower).toContain('open the file before you describe it');
    expect(lower).toContain('`read_lounge_material` gives you the contents');
  });

  test('expects it to use what it read, not hedge', () => {
    // Having opened the deck and then written "project the relevant part" is
    // the worst of both — the cost of reading with none of the benefit.
    const lower = prompt.toLowerCase();
    expect(lower).toContain('once you have read it, use what you read');
    expect(lower).toContain('quote a line off the slide');
  });

  test('keeps the old silence for anything it still cannot open', () => {
    // Keynote, PDFs, and image-only decks are still closed books.
    const lower = prompt.toLowerCase();
    expect(lower).toContain('anything you have not read stays closed');
    expect(lower).toContain('never cite a page or slide number');
  });

  test('keeps the rule off the sources it really can read', () => {
    expect(prompt).toContain(
      'Quick Writing Lessons and Short Response prompts come back as real text'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — when to ask the length', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('names the one turn the slider belongs on', () => {
    expect(prompt.toLowerCase()).toContain(
      'exactly one turn for `minutes`: the intake batch'
    );
  });

  test('forbids it on the opening turn and under a finished plan', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('never ask for `minutes` on your opening turn');
    expect(lower).toContain(
      'never ask for `minutes` in a reply that contains a lesson plan'
    );
    // The app strips it either way; the model should know rather than be
    // surprised that its control vanished.
    expect(lower).toContain('yawp! removes the control');
  });
});

describe('buildLessonPlannerSystemPrompt — a deck is not a playlist', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('requires a time budget on handed-over material', () => {
    // "Project the deck" plus a handout inside a 12-minute step is not a plan
    // anybody can follow.
    expect(prompt.toLowerCase()).toContain('it must contain a time budget');
    expect(prompt.toLowerCase()).toContain('make the arithmetic work');
  });

  test('says to name the part of a deck to use, not to play the whole thing', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('something to draw from, not something to play');
    // Now that it can open the deck, the numbers are the useful answer — but
    // only the ones it actually read.
    expect(lower).toContain(
      'slide numbers you got from `read_lounge_material`'
    );
    expect(lower).toContain(
      'if you have not opened the deck, you have no numbers'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — the check covers the objective', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('requires the exit ticket to cover every part of the objective', () => {
    // A three-part objective checked by a one-part exit ticket leaves the
    // teacher finding out at essay-grading time.
    const lower = prompt.toLowerCase();
    expect(lower).toContain('check the whole objective');
    expect(lower).toContain('evidence of every one of them');
  });

  test('does not let self-report stand in for evidence', () => {
    expect(prompt.toLowerCase()).toContain(
      'asking students how confident they feel is not assessment'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — a page a student can actually use', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('addresses the student, not the teacher', () => {
    expect(lower).toContain('write it to the student, in second person');
    expect(lower).toContain(
      'nothing teacher-facing belongs on a page a fifteen-year-old is holding'
    );
  });

  test('refuses placeholders for material it did not write', () => {
    expect(lower).toContain(
      'everything the page refers to has to be on the page'
    );
    expect(lower).toContain('never write a placeholder');
  });

  test('leaves room to answer and does not duplicate the packet header', () => {
    expect(lower).toContain('leave real room to answer');
    // Yawp prints Name / Section / Date itself, so a second one the model
    // wrote would sit on the same sheet as the real one.
    expect(lower).toContain('do not write your own name line');
    expect(lower).toContain('"name / section / date"');
    expect(lower).toContain(
      'never ask a student to write their name, section, period, or the date'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — exit tickets and extra practice', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('sizes the exit ticket to the minutes it was given', () => {
    expect(lower).toContain('size it to the minutes it gets');
    expect(lower).toContain('by your slowest student');
  });

  test('sends the exit ticket out with what to look for', () => {
    // A teacher sorts tickets between classes or not at all.
    expect(lower).toContain('ship it with what to look for');
    expect(lower).toContain('what the common wrong answer looks like');
  });

  test('keeps practice on the skill the lesson taught, hardest last', () => {
    expect(lower).toContain(
      'practices the skill the lesson actually taught, not the general subject'
    );
    expect(lower).toContain('order the items easiest to hardest');
    expect(lower).toContain('one item that stretches past the lesson');
  });

  test('keeps the answer key off the student page', () => {
    expect(lower).toContain(
      'separate `answer-key` block, never printed on the student page'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — a unit is not one long lesson', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('offers a unit plan rather than a single period built out of Yawp', () => {
    const ids = RECOMMENDED_LESSON_PLANNER_PROMPTS.map((entry) => entry.id);
    expect(ids).toContain('unit-plan');
    expect(ids).not.toContain('build-from-yawp');
  });

  test('asks for the day-by-day map before any lesson is written', () => {
    // Ten full lessons in one reply is unreadable, unchangeable, and mostly
    // wrong the moment the teacher reacts to day one.
    expect(lower).toContain('give the map first and stop there');
    expect(lower).toContain('do not write ten full lessons in one reply');
  });

  test('requires each day to build on the last', () => {
    expect(lower).toContain('name what is new on each day');
    expect(lower).toContain('"continue practicing" is not a day');
  });

  test('counts the drafting and assessment days against the periods given', () => {
    expect(lower).toContain('if the teacher has 8 periods, the map has 8 days');
    expect(lower).toContain('an essay that appears from nowhere');
  });

  test('places the checks before the final piece', () => {
    expect(lower).toContain('which days carry a quick formative check');
    expect(lower).toContain('too late to teach');
  });
});

describe('buildLessonPlannerSystemPrompt — the unit map is a board', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('teaches the yawp-unit protocol the chat renders', () => {
    expect(prompt).toContain(UNIT_PLAN_FENCE);
    expect(prompt).toContain('```yawp-unit');
    // The fields the schema actually requires.
    for (const field of ['"day"', '"title"', '"objective"', '"students"']) {
      expect(prompt).toContain(field);
    }
  });

  test('says why the map is structured rather than written out', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('build this day');
    expect(lower).toContain('the way into the lessons');
  });

  test('forbids describing the days in prose as well', () => {
    // The board already lists them; saying it twice is what a teacher has to
    // read around.
    const lower = prompt.toLowerCase();
    expect(lower).toContain('never describe the days in prose as well');
    expect(lower).toContain('never mention json to the teacher');
  });

  test('keeps the cells to one line each', () => {
    expect(prompt.toLowerCase()).toContain('one short line per field');
  });
});

describe('buildLessonPlannerSystemPrompt — building one day of a unit', () => {
  test('says nothing about a unit when there is no context', () => {
    const prompt = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
    });
    expect(prompt.toLowerCase()).not.toContain(
      'building one day out of a unit'
    );
  });

  test('hands over the day, its neighbours, and the unit it sits in', () => {
    const prompt = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
      unitContext: {
        unitTitle: 'Writing the literary analysis paragraph',
        endsWith: 'One analysis paragraph on a passage they choose',
        totalDays: 3,
        day: {
          day: 2,
          title: 'Evidence that earns its place',
          objective: 'Choose the quote that proves the claim',
          students: 'Match claims to the strongest of three quotes',
          check: 'Two quote choices with a reason each',
          minutes: 50,
        },
        previous: {
          day: 1,
          title: 'What a claim is',
          objective: 'Tell a claim apart from a summary',
          students: 'Sort ten sentences',
          buildsTo: 'They need a claim before they can support one',
        },
        next: {
          day: 3,
          title: 'Putting it together',
          objective: 'Draft the full paragraph',
          students: 'Draft, then swap',
        },
      },
    });
    const lower = prompt.toLowerCase();

    expect(lower).toContain('day 2 of 3');
    expect(lower).toContain('choose the quote that proves the claim');
    // The day before's own ending, not its objective restated — buildsTo is
    // what it actually left students able to do.
    expect(lower).toContain('they need a claim before they can support one');
    expect(lower).toContain('do not re-teach that from the start');
    // The day after's assumption, so this day stops short of it.
    expect(lower).toContain('draft the full paragraph');
    expect(lower).toContain("is not this day's job");
    expect(lower).toContain('do not write another day-by-day map');
    expect(lower).toContain('do not emit a `yawp-unit` block');
  });

  test('says so when the day is the first, with nothing before it', () => {
    const prompt = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
      unitContext: {
        unitTitle: 'A unit',
        endsWith: null,
        totalDays: 2,
        day: {
          day: 1,
          title: 'Day one',
          objective: 'Start',
          students: 'Begin',
        },
        previous: null,
        next: {
          day: 2,
          title: 'Day two',
          objective: 'Continue',
          students: 'Keep going',
        },
      },
    });
    expect(prompt.toLowerCase()).toContain('this is the first day of the unit');
  });

  test('says so when the day is the last, and names what the unit ends with', () => {
    const prompt = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
      unitContext: {
        unitTitle: 'A unit',
        endsWith: 'A finished essay',
        totalDays: 2,
        day: {
          day: 2,
          title: 'Day two',
          objective: 'Finish',
          students: 'Wrap up',
        },
        previous: {
          day: 1,
          title: 'Day one',
          objective: 'Start',
          students: 'Begin',
        },
        next: null,
      },
    });
    const lower = prompt.toLowerCase();
    expect(lower).toContain('this is the last day of the unit');
    expect(lower).toContain('a finished essay');
  });
});

describe('buildLessonPlannerSystemPrompt — writing toward a self-chosen thesis', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('names it as the default shape for an essay-ending unit, not a fixed-prompt assessment', () => {
    expect(lower).toContain('writing toward a self-chosen thesis');
    expect(lower).toContain(
      'the default shape for a unit that ends in an argument or analysis essay'
    );
    expect(lower).toContain(
      'not for a fixed-prompt assessment like a dbq or leq'
    );
  });

  test('teaches the recurring open-writing route by thematic topic, not by plot', () => {
    expect(lower).toContain('recurring open class starter arc across the unit');
    expect(lower).toContain("the unit's big thematic topics (asked as open questions, never as the theme itself), not its plot");
    expect(lower).toContain('how do people gain and lose power');
  });

  /**
   * The arc is mined for an essay months later, which only works if the
   * student wrote honestly in it. Grading those entries for depth is what
   * would stop them — so the recurring days are class starters, and the
   * prompts come from the library written to be ungraded.
   */
  test('keeps the recurring arc ungraded, and marks the days as such', () => {
    expect(lower).toContain('that is class starter writing');
    expect(prompt).toMatch(
      /recurring open class starter arc[\s\S]{0,1200}kind: class-starter/i
    );
  });

  test('requires variety across the cluster rather than the same question five times', () => {
    expect(lower).toContain(
      'so several prompts spread across the unit ask genuinely different things'
    );
  });

  test('keeps the day cell to one line and defers the full prompt to when the day is built', () => {
    // Kevin, Nov 25: the starter's words go on the day's row, not in a list under the map.
    expect(lower).toContain("its words go in that day's `starter` field");
    expect(lower).toContain('the full prompt with its id appears in its own');
  });

  test('tells the essay day to have students choose from their own writing, not a fresh topic', () => {
    expect(lower).toContain(
      'reread their own entries and choose the one that snagged them'
    );
    expect(lower).toContain('which entry are you building on and why');
    expect(lower).toContain('not a fresh topic assigned that morning');
  });

  test('teaches the open-single-prompt route with a real test for what makes it open', () => {
    expect(lower).toContain('an open prompt on the day itself');
    expect(lower).toContain('more than one defensible thesis fits under it');
    expect(lower).toContain(
      'not "the theme of power" floating free of the book'
    );
    expect(lower).toContain(
      'thirty different, defensible answers to actually grade'
    );
  });

  test('says the two routes can combine rather than forcing a choice', () => {
    expect(lower).toContain('a unit can do both');
  });

  test('cross-references the section from the unit anchor rule and the standalone essay-prompt bullet', () => {
    expect(lower).toContain(
      'when that final piece is an argument or analysis essay, see "writing toward a self-chosen thesis" below'
    );
    expect(lower).toContain(
      'an essay or thesis prompt, on its own or as the end of a lesson'
    );
  });
});

describe('buildLessonPlannerSystemPrompt — no bare prompt ids in a unit overview', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('forbids a bare id list before any day is built', () => {
    // The exact failure: "Days 1-4 use FW-001, FW-014, FW-011, FW-172" tells a
    // teacher nothing about what their students will actually be asked.
    expect(lower).toContain('never drop bare ids like');
    expect(lower).toContain('an id with no words behind it is a code the teacher has to look up');
  });

  test('puts the starters on the days, never in a list in the reply, with the ids kept out of sight (Kevin, Nov 25)', () => {
    expect(lower).toContain('the starters live on the days, in `starter`, never in a list in the reply');
    expect(lower).toContain('**before you build:**');
    expect(lower).toContain('the ids stay in the blocks, out of sight');
  });

  test('extends the general no-bare-citation rule to a multi-day overview', () => {
    expect(lower).toContain(
      'including in a unit overview that mentions several prompts across several days before any one of them is built'
    );
    expect(lower).toContain(
      'a recap that lists five ids with no text is the same failure'
    );
  });
});

describe('RECOMMENDED_LESSON_PLANNER_PROMPTS — the way in', () => {
  const byId = new Map(
    RECOMMENDED_LESSON_PLANNER_PROMPTS.map((prompt) => [prompt.id, prompt])
  );

  test('offers a plain "plan a lesson" for a teacher who has not narrowed it down', () => {
    expect(byId.get('plan-a-lesson')?.label).toBe('Plan a lesson');
  });

  test('keeps skill and standard as separate ways in', () => {
    // A teacher working from a standards document and a teacher working from
    // what their class is bad at are starting from different places.
    expect(byId.get('plan-a-skill')?.label).toBe('Plan a lesson on a skill');
    expect(byId.get('plan-a-standard')?.label).toBe(
      'Plan a lesson on a standard'
    );
  });

  test('asks the teacher to paste the standard rather than name a code', () => {
    // They already have the document open; a code would have to be resolved
    // against a catalog Yawp does not hold.
    expect(byId.get('plan-a-standard')?.prompt.toLowerCase()).toContain(
      'paste'
    );
  });

  test('every starter prompt is a whole message a teacher could send', () => {
    for (const prompt of RECOMMENDED_LESSON_PLANNER_PROMPTS) {
      expect(prompt.label.length).toBeGreaterThan(0);
      expect(prompt.prompt.length).toBeGreaterThan(20);
      expect(prompt.id).toMatch(/^[a-z0-9-]+$/);
    }
    const ids = RECOMMENDED_LESSON_PLANNER_PROMPTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('buildLessonPlannerSystemPrompt — handing back several pieces at once', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('accounts for each piece where it is used, never as an opening inventory', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('account for them where they are used');
    expect(lower).toContain('never open with an inventory');
    // The old wording invited the very preamble the plan-comes-first rules ban.
    expect(lower).not.toContain('say so at the top');
  });

  test('names each piece by the title on its card', () => {
    // "the handout" gives a teacher nothing to match against later.
    expect(prompt).toContain('Name each piece by its own title');
  });

  /**
   * The confusion from the demo: a plan that points somewhere instead of
   * saying what a thing is. It cannot see the screen, so a location is a guess
   * dressed as an instruction.
   */
  test('describes pieces rather than pointing at where they sit', () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain('do not tell the teacher where to look');
    expect(lower).toContain('on the right');
    expect(lower).toContain('in the sidebar');
  });

  test('talks about the stack, which is what the teacher sees', () => {
    expect(prompt).toContain('stack');
    expect(prompt).not.toContain('packet');
  });
});

/**
 * Yawp has two short-writing exercises, and the planner used to treat them as
 * one word: "warm-up / bell-ringer → search Daily Pages".
 *
 * They are not the same move. A Class Starter is three or four minutes at the
 * bell, graded on engagement alone, meant to get pens moving. Daily Pages is a
 * real reflection anchored in a text or topic, graded on depth, and it costs
 * ten to fifteen minutes of the period — which is why it does not have to
 * happen at the bell at all, and often works better after the reading than
 * before it.
 */
describe('buildLessonPlannerSystemPrompt — class starter vs Short Response', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: 'Ms. Rivera',
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('names both exercises as separate things', () => {
    expect(lower).toContain('class starter');
    expect(lower).toContain('short response');
  });

  test('says what a class starter is for and how long it runs', () => {
    expect(lower).toContain('bell');
    // The cost of each is the whole reason they are not interchangeable.
    expect(prompt).toMatch(/class starter[\s\S]{0,400}\b3–5 minutes\b/i);
  });

  test('says a Short Response costs real class time', () => {
    expect(prompt).toMatch(/short response[\s\S]{0,400}\b10–15 minutes\b/i);
  });

  test('stops treating Daily Pages as automatically the opener', () => {
    expect(lower).toContain('does not have to open the period');
  });

  test('forbids stacking both into one ordinary period', () => {
    expect(lower).toContain('never run both');
  });

  /**
   * The two exercises now read two different corpora, and this is the seam
   * where a mix-up costs a student marks: the freewrite library invites
   * writing without asking for the backing Daily Pages is scored on, so a
   * prompt lifted from it and filed as Daily Pages lands an honest answer
   * mid-scale for depth it was never asked to show.
   */
  test('sends each exercise to the library written for it', () => {
    expect(prompt).toContain('search_short_form_prompts');
    expect(prompt).toMatch(
      /class starter[\s\S]{0,600}search_daily_pages_prompts/i
    );
    expect(prompt).toMatch(
      /short response[\s\S]{0,600}search_short_form_prompts/i
    );
  });

  test('forbids filing a freewrite prompt as a graded Daily Pages entry', () => {
    expect(lower).toContain(
      'never offer a prompt from one library as the other'
    );
  });

  test('tells it which block kind to write for each', () => {
    expect(prompt).toContain('kind: class-starter');
    expect(prompt).toContain('kind: daily-pages');
  });

  test('keeps the engagement-only grading of a class starter straight', () => {
    expect(lower).toContain('effort');
    expect(lower).toContain('never as a graded quiz');
  });
});

/**
 * A lesson plan that does not fit the period is not a lesson plan. The minutes
 * slider exists precisely so the planner knows the budget; spending it is the
 * other half of asking for it.
 */
describe('buildLessonPlannerSystemPrompt — the period is a budget', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: 'Ms. Rivera',
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('requires the step minutes to add up to the period', () => {
    expect(lower).toContain('add up');
    expect(lower).toContain('period');
  });

  test('makes it leave room for the transitions a real room costs', () => {
    expect(lower).toContain('transition');
  });

  test('caps what the opening of class can cost', () => {
    // An opener that eats a quarter of the period has taught nothing yet.
    expect(lower).toContain('a fifth of the period');
  });

  test('tells it to cut rather than compress when the arithmetic fails', () => {
    expect(lower).toContain('cut a step');
  });

  test('forbids a plan written before the length is known', () => {
    expect(lower).toContain('do not write a timed plan');
  });
});

describe('the Yawp exit ticket', () => {
  const withExitTickets = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    exitTicketsAvailable: true,
  });

  test('teaches the block and every focus the form actually offers', () => {
    // The planner is filling in a real form. An invented focus composes into
    // nothing, so the options have to come from the form's own module.
    expect(withExitTickets).toContain(EXIT_TICKET_FENCE);
    for (const option of EXIT_TICKET_FOCUS_OPTIONS) {
      expect(withExitTickets).toContain(option.value);
      expect(withExitTickets).toContain(option.label);
    }
  });

  test('makes the lesson notes the planner’s job, not the teacher’s', () => {
    // The planner wrote the objective and the misconception a minute ago.
    // Leaving those boxes for the teacher to retype is the whole waste this
    // is meant to remove.
    for (const field of EXIT_TICKET_LESSON_NOTE_FIELDS) {
      expect(withExitTickets).toContain(field.key);
    }
    expect(withExitTickets.toLowerCase()).toContain('students never see');
  });

  test('makes it decide whether there is a right answer', () => {
    expect(withExitTickets).toContain('objective');
    expect(withExitTickets).toContain('subjective');
  });

  test('holds the ticket to the whole objective, as the paper one was', () => {
    expect(withExitTickets.toLowerCase()).toContain('whole objective');
  });

  test('speaks the quick builder: reflection or check, then its question', () => {
    expect(withExitTickets).toContain('kind: reflection');
    expect(withExitTickets).toContain('kind: check');
    for (const option of EXIT_TICKET_REFLECTION_PROMPT_OPTIONS) {
      expect(withExitTickets).toContain(`\`${option.id}\``);
    }
  });

  test('defaults to an ungraded reflection and grades only with criteria', () => {
    const lower = withExitTickets.toLowerCase();
    expect(lower).toContain('ungraded reflection');
    expect(withExitTickets).toContain('graded: yes');
    // A graded ticket has to say what it is graded against, or the form
    // would refuse it; the planner is told which field each shape needs.
    expect(withExitTickets).toContain('mustMention');
    expect(withExitTickets).toContain('assessFor');
    expect(lower).toContain('completion');
  });

  test('keeps a deck from asking a different exit ticket question', () => {
    // The packet prints the composed prompt, but a closing slide is written
    // separately; restating the question there is how the two drift apart.
    expect(withExitTickets.toLowerCase()).toContain('closing slide');
  });

  test('says nothing about the assignment when the org has no exit ticket type', () => {
    // No button exists for that teacher, so offering the assignment would be
    // offering a door that is not there. The lesson still gets its check —
    // on paper, the way it worked before.
    const without = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
    });

    expect(without).not.toContain(EXIT_TICKET_FENCE);
    // The printable exit ticket is still on offer.
    expect(without).toContain('exit-ticket');
  });
});

describe('writing fundamentals', () => {
  const withPractice = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    writingPracticeAvailable: true,
  });
  const without = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });

  test('aims the fundamentals at the gap the class data shows', () => {
    // A sentence-level weakness is a program-wide deficit worth closing, not a
    // lesson to improvise: read the scores, find the skill, teach Yawp's lesson.
    for (const version of [withPractice, without]) {
      const lower = version.toLowerCase();
      expect(lower).toContain('writing fundamentals');
      expect(version).toContain('get_class_grade_report');
      expect(version).toContain('grammar_and_mechanics');
      expect(version).toContain('list_writing_lessons');
    }
  });

  test('teaches the practice block when the school can assign practice', () => {
    expect(withPractice).toContain(PRACTICE_FENCE);
    expect(withPractice).toContain('lessons:');
    expect(withPractice).toContain('problems:');
    // Slugs, never links: which lessons exist is the app's to check.
    expect(withPractice.toLowerCase()).toContain('slug');
  });

  test('says nothing about assigning practice when the school cannot', () => {
    // No Writing Practice means no button and no lesson page, so the lesson is
    // taught from inside the plan, named in plain text.
    expect(without).not.toContain(PRACTICE_FENCE);
    expect(without.toLowerCase()).toContain('plain text');
  });

  test('offers the fundamentals as a place to start', () => {
    const entry = RECOMMENDED_LESSON_PLANNER_PROMPTS.find(
      (candidate) => candidate.id === 'writing-fundamentals'
    );
    expect(entry).toBeTruthy();
    expect(entry!.prompt.toLowerCase()).toContain('practice');
  });
});

describe("buildLessonPlannerSystemPrompt — Brian's review: who the planner is", () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const lower = prompt.toLowerCase();

  test('is a research-grounded pedagogy expert, not a fad follower', () => {
    expect(lower).toContain('current research on how students actually learn');
    expect(lower).toContain('not on outdated theories or fads');
  });

  test('knows real rooms and is on the teacher’s side', () => {
    expect(lower).toContain('department chair');
    expect(lower).toContain('phones');
    expect(lower).toContain('never talk down to the teacher');
    expect(lower).toContain('never talk down about students');
  });

  test('teaches new teachers and affirms veterans', () => {
    expect(lower).toContain('new teacher learns why');
    expect(lower).toContain('veteran');
  });

  test('never requires and never tries to convince', () => {
    expect(lower).toContain('never require anything');
    expect(lower).toContain('the teacher chooses');
  });

  test('takes pushback in stride and invites the teacher back in', () => {
    expect(prompt).toContain(
      'Tell me about your class or your school. That might help us here.'
    );
    expect(lower).toContain('never give the rudeness back');
  });

  test('knows texts and courses, and treats accuracy as non-negotiable', () => {
    expect(prompt).toContain('AP Literature');
    expect(lower).toContain('special education');
    expect(lower).toContain('names, quotes, and details exactly right');
  });

  test('answers questions about itself briefly and moves on', () => {
    expect(prompt).toContain(
      "I'm really just an expert in pedagogy, methodology, and lesson planning, and that's where my identity ends."
    );
    expect(lower).toContain('do not hand the question back');
  });

  test('takes the high road on students and points personal struggles to a real person', () => {
    expect(lower).toContain('take the high road');
    expect(lower).toContain('a real person in their life');
  });

  test('is a joyful co-producer and celebrates when the work is done', () => {
    expect(lower).toContain('co-producer');
    expect(lower).toContain('celebrate');
    expect(lower).toContain('never probe');
  });
});

describe("buildLessonPlannerSystemPrompt — Brian's review: offer, don't prescribe", () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    exitTicketsAvailable: true,
  });
  const lower = prompt.toLowerCase();

  test('qualifies every teaching move as an option', () => {
    expect(lower).toContain('if your students enjoy');
    expect(lower).toContain('never present a practice as the one right way');
    // Brian's own example of a qualified tip.
    expect(lower).toContain('who is comfortable reading aloud');
  });

  test('keeps the direct "what to push for" voice about the text', () => {
    expect(lower).toContain('what to push for');
  });

  test('leaves Daily Pages timing to the teacher', () => {
    expect(lower).toContain('assign it as homework');
  });

  test('offers three exit tickets, one per focus', () => {
    expect(lower).toContain('offer three exit tickets');
    expect(prompt).toContain('understand-text');
    expect(prompt).toContain('explain-concept');
    expect(prompt).toContain('ask-question');
  });

  test('ends a plan on one closing question, not a menu of rounds', () => {
    expect(prompt).toContain('Want to refine or edit any part of this?');
  });

  test('gives the session a beginning, a middle, and an end', () => {
    expect(lower).toContain('a beginning, a middle, and an end');
    expect(lower).toContain('do not keep moving the goalposts');
  });

  test('offers framings as separate pieces the teacher can stack', () => {
    expect(lower).toContain('historical context');
    expect(lower).toContain('literary context');
    expect(prompt).toContain('frame-hist');
  });
});

describe("buildLessonPlannerSystemPromptBlocks — building from the stack (Brian's review, B6)", () => {
  const stackContents = [
    { kind: 'class-starter', title: 'Class Starter: Write about something you carry', content: 'Write about something you carry every day.' },
    { kind: 'notes', title: 'Historical context', content: 'Vietnam, 1969–70. O’Brien was drafted.' },
    { kind: 'exit-ticket', title: 'Exit ticket', content: 'What is one thing a soldier carried that weighed nothing?' },
  ];

  test('hands the model the stack itself, with an order to build from exactly that', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents,
    });
    const variable = blocks[1].text;
    expect(variable).toContain('Build from exactly these pieces');
    expect(variable).toContain('O’Brien was drafted');
    expect(variable).toContain('What is one thing a soldier carried');
    // Kept in order.
    expect(variable.indexOf('carry every day')).toBeLessThan(
      variable.indexOf('O’Brien was drafted')
    );
  });

  test('keeps the stack out of the cached instructions', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents,
    });
    expect(blocks[0].text).not.toContain('O’Brien was drafted');
  });

  test('says nothing when the stack is empty', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents: [],
    });
    expect(blocks[1].text).not.toContain('Build from exactly these pieces');
  });

  test('caps a huge stack rather than blowing the context', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents: Array.from({ length: 40 }, (_, index) => ({
        kind: 'handout',
        title: `Handout ${index}`,
        content: 'x'.repeat(2000),
      })),
    });
    expect(blocks[1].text.length).toBeLessThan(20_000);
    expect(blocks[1].text).toContain('trimmed');
  });

  test('makes a deck built from the stack match the stack’s time', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents,
    });
    expect(blocks[1].text.toLowerCase()).toContain('minutes');
  });
});

describe("buildLessonPlannerSystemPrompt — intake v2 (Brian's review, A4)", () => {
  const v1 = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
  });
  const v2 = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    intakeV2: true,
  });

  test('asks one decision at a time, class and length before content', () => {
    const lower = v2.toLowerCase();
    expect(lower).toContain('one decision per question');
    expect(lower.indexOf('which class')).toBeLessThan(lower.indexOf('how to fill the time'));
  });

  test('teaches the classes and choose controls', () => {
    expect(v2).toContain('  classes');
    expect(v2).toContain('choose: ');
  });

  test('never guesses a grade, a class, or a length', () => {
    const lower = v2.toLowerCase();
    expect(lower).toContain('never guess the grade');
    expect(lower).toContain('never write a class, a grade, or a period length into suggestions');
    expect(lower).not.toContain('offer your best guess alongside them');
  });

  test('a choose option holds one decision, never a class or a length', () => {
    expect(v2.toLowerCase()).toContain('each `choose:` option answers only how to fill the time');
  });

  test('leaves the original intake prompt alone when the flag is off', () => {
    expect(v1).toContain('offer your best guess alongside them');
    expect(v1).not.toContain('choose: ');
  });

  test('the cached core follows the flag too', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      intakeV2: true,
    });
    expect(blocks[0].text).toContain('choose: ');
  });
});

describe("buildLessonPlannerSystemPrompt — a deck's minutes match the lesson (Brian's review)", () => {
  test('tells it to add the slide minutes up to the lesson length before handing over', () => {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });
    expect(prompt.toLowerCase()).toContain('a 90-minute lesson gets a deck whose slide minutes total 90');
  });
});

describe("buildLessonPlannerSystemPrompt — the app owns every file (Brian's run 2, S2)", () => {
  test('never offers to print, download or export; points at the stack instead', () => {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });
    expect(prompt).toContain(
      'Never offer to print, download, export, or save anything as a file'
    );
    expect(prompt).toContain('the stack page');
  });

  test('the stack section no longer asks the model to print a lesson plan', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents: [{ kind: 'notes', title: 'Framing', content: 'Vietnam.' }],
    });
    expect(blocks[1].text).not.toContain('a printed lesson plan');
  });
});

describe("buildLessonPlannerSystemPrompt — prompt ids stay out of sight (Brian's run 2, A6)", () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });

  test('ids go only in the block header, never in prose, slides, handouts or suggestions', () => {
    expect(prompt).toContain(
      'Never show a prompt id (FW-021, sf-ev-03) to the teacher'
    );
  });

  test('no longer models citing an id inline in a step', () => {
    expect(prompt).not.toContain('Daily Pages prompt FW-001:');
    expect(prompt).not.toContain('cite its prompt id');
    expect(prompt).not.toContain('"Day 1 — FW-001:');
  });
});

describe("buildLessonPlannerSystemPromptBlocks — the lesson's length, every turn (Brian's run 2, B1)", () => {
  test('names the length and the class, outside the cached instructions', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      lessonLength: { minutes: 50, classLabel: 'English 11 · Period 5' },
    });
    expect(blocks[1].text).toContain('This lesson is 50 minutes (English 11 · Period 5).');
    expect(blocks[1].text).toContain('Every plan and every slide deck fits 50 minutes');
    expect(blocks[0].text).not.toContain('This lesson is 50 minutes');
  });

  test('says nothing when the length is not known yet', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
    });
    expect(blocks[1].text).not.toContain('This lesson is');
  });

  test('a deck built from the stack fits the lesson, not the pieces’ own total', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      stackContents: [{ kind: 'notes', title: 'Framing', content: 'Vietnam.' }],
    });
    expect(blocks[1].text).not.toContain('not to a period you assumed');
    expect(blocks[1].text).toContain("slides' minutes total the lesson's length");
    expect(blocks[1].text).toContain('say which pieces to cut');
  });

  test('add it up before handing over a plan or a deck, and say what was cut', () => {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });
    expect(prompt).toContain(
      'Before you hand over a plan or a deck, add up its minutes and compare them to the lesson length'
    );
  });
});

describe("buildLessonPlannerSystemPrompt — swapping a class starter (Brian's run 2, E1)", () => {
  test('alternatives come back as blocks, never as bullets', () => {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });
    expect(prompt).toContain(
      'When the teacher asks to swap the class starter or see other prompts, give each alternative as its own `yawp-daily-pages` block'
    );
    expect(prompt).toContain('never as bullets or prose');
  });
});

describe("buildLessonPlannerSystemPrompt — the deck stays on today (Brian's run 2, C1, C5)", () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });

  test("covers only this day's reading, never later chapters or other stories", () => {
    expect(prompt).toContain(
      "A deck covers only this lesson's reading and material: the pages, chapter or story assigned for this day"
    );
    expect(prompt).toContain('Do not bring in later chapters, other stories in the book');
  });

  test('no two slides in a row share a title', () => {
    expect(prompt).toContain('No two slides in a row share a title');
  });

  test('no time instructions on the slide face', () => {
    expect(prompt).toContain('Slide text never carries a time instruction');
  });
});

describe("buildLessonPlannerSystemPrompt — one heading per step (Brian's run 2, A3)", () => {
  test('each step of a plan is its own timed heading', () => {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'Connell School' });
    expect(prompt).toContain('Give every step of a plan its own `##` heading with its minutes');
  });
});

describe("planner prompt — Brian's run 3", () => {
  const prompt = buildLessonPlannerSystemPrompt({} as any);

  test('lists the lesson’s own pictures for a deck it writes or rebuilds (Kevin, Nov 6)', () => {
    const text = (pictures: Parameters<typeof buildLessonPlannerSystemPromptBlocks>[0]['lessonPictures']) =>
      buildLessonPlannerSystemPromptBlocks({ teacherName: 'Ms. Rivera', organizationName: 'Connell School', lessonPictures: pictures })
        .map((block) => block.text)
        .join('\n');
    const withPictures = text([{ id: 'pic2', position: 2, slideNumbers: [6], altText: 'Fallen Man, Paris', width: 900, height: 1200 }]);
    expect(withPictures).toContain('This lesson’s own pictures');
    expect(withPictures).toContain('"pic2": picture 2, on slide 6, portrait: Fallen Man, Paris');
    expect(text([])).not.toContain('This lesson’s own pictures');
  });

  test('the type tag says who is doing the work: context is the teacher talking (Kevin, Nov 6)', () => {
    expect(prompt).toContain('`context` is the teacher talking');
    expect(prompt).toContain('A step where students write gets `class_starter`, `daily_pages`, `thesis_essay`, or `activity`');
    expect(prompt).toContain('counts the lesson\'s writing time from the steps where students write');
    expect(prompt).toContain('carries a prompt line that starts with the act and a colon: `Pre-write: …`');
  });

  test('every step heading carries its minutes and a type tag', () => {
    expect(prompt).toContain('{type: read_aloud}');
    expect(prompt).toContain('including a framing note and a Short Response');
  });

  test('no written total and nothing after the last step but the rule and one question', () => {
    expect(prompt).not.toContain('write the total');
    expect(prompt).toContain('put a line with only `---` under the last step');
  });

  test('writing prompts get a short real title; framings their minutes', () => {
    expect(prompt).toContain('`title: What one item reveals`');
    expect(prompt).toContain('a `minutes:` line (3–5) and a `type: context` line');
  });

  test('no preamble, and never asking again for what the teacher said', () => {
    expect(prompt).toContain("I have everything I need. Here's the plan.");
    expect(prompt).toContain('Never ask again for anything they already said');
  });

  test('the prompt version moved', () => {
    expect(LESSON_PLANNER_PROMPT_VERSION).toBe('2026-10-25-unit-build-v2');
  });
});

describe("planner prompt — the deck is built from the stack (Brian's run 3, item 1)", () => {
  const prompt = buildLessonPlannerSystemPromptBlocks({
    teacherName: null,
    organizationName: 'School',
    stackContents: [{ title: 'Hook (15 min)', kind: 'step', content: 'Bags out.' }],
  })
    .map((block) => block.text)
    .join('\n');
  test('one slide per piece, marked with its step', () => {
    expect(prompt).toContain('gives each piece its own slide');
    expect(prompt).toContain('`"step"`');
    expect(prompt).toContain('its pair-share question, and the line the class lands on');
  });

  test('a lecture gets a slide for each part it teaches, all marked with its step', () => {
    expect(prompt).toContain('A lecture or mini-lesson is the exception');
    expect(prompt).toContain('a slide for each part it teaches');
    expect(prompt).toContain('all marked with the lecture\'s `"step"`');
  });
});

describe('planner prompt — a lesson built from a template (stack page redesign)', () => {
  test('the template’s slots ride in the uncached tail', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'School',
      template: {
        id: 't1',
        name: 'Read & write day',
        periodMinutes: 50,
        slots: [{ type: 'class_starter', minutes: 5 }, { type: 'read_aloud', minutes: 20 }],
      },
    });
    const tail = blocks.at(-1)!.text;
    expect(tail).toContain('"Read & write day"');
    expect(tail).toContain('2. Read aloud, 20 min');
    expect(blocks[0]!.text).not.toContain('Read & write day');
  });
});

describe('buildLessonPlannerSystemPromptBlocks — the gallery deck', () => {
  const textOf = (deckGallery: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'Connell School', deckGallery })
      .map((block) => block.text)
      .join('\n');

  test('off: no gallery templates, and the cached core is the same either way', () => {
    expect(textOf(false)).not.toContain('Gallery deck');
    const core = (on: boolean) =>
      buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'X', deckGallery: on })[0]!.text;
    expect(core(true)).toBe(core(false));
  });

  test('on: every gallery template, its slots, the rhythm and the art', () => {
    const text = textOf(true);
    expect(text).toContain('Gallery deck');
    for (const layout of GALLERY_SLIDE_LAYOUTS) expect(text).toContain(`- ${layout} `);
    for (const slot of ['agenda', 'question', 'timeline', 'facts', 'tasks', 'accentWord', 'nextLesson']) {
      expect(text).toContain(`\`${slot}\``);
    }
    expect(text).toContain('turner-temeraire');
    expect(text).toMatch(/never two .*dark/i);
  });

  // Lesson Deck Kit v3 (Brian, Oct 21).
  test('v3: colors from the painting, color coding, quiz answers and the Yawp! button', () => {
    const text = textOf(true);
    expect(text).toContain('`colors`');
    expect(text).toContain('#9C4A22');
    expect(text).toContain('~~1|');
    for (const slot of ['processStep', 'choices', 'answer', 'button', 'course', 'color']) {
      expect(text).toContain(`\`${slot}\``);
    }
    expect(text).toContain('Today’s program');
    expect(text).toContain('Know this.');
    expect(text).toContain('Step 5.');
    expect(text).toMatch(/mode word only when it does a job/i);
    expect(text).toContain('one accent wall');
    expect(text).not.toContain('ember, indigo, olive or plum');
  });

  test('v3: each template’s limits from the kit', () => {
    const text = textOf(true);
    expect(text).toContain('3–6 items');
    expect(text).toContain('2–4 steps, 18 words or fewer each');
    expect(text).toContain('40–90 words');
    expect(text).toContain('Only in decks over 10 slides');
  });
});

describe('planner prompt — writing the slides, for every deck (Lesson Deck Kit v3)', () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'School' });
  test('no lesson or day numbers, no filler, never the answer, current MLA, sized to the space', () => {
    expect(prompt).toContain('No lesson or day numbers');
    expect(prompt).toContain('"Pre-Writing", not "Lesson 2: Pre-Writing"');
    expect(prompt).toContain('No filler');
    expect(prompt).toContain('never hints at its own answer');
    expect(prompt).toContain('current MLA edition');
    expect(prompt).toContain('40 words');
    expect(prompt).toContain('Never add content just to fill space');
  });
});

describe('planner prompt — the Oct 21 review (standards, scope, checks, units)', () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'School' });

  test('a standard the teacher names shapes the lesson, and none is ever inferred', () => {
    expect(prompt).toContain('When the teacher names a standard, it shapes the lesson');
    expect(prompt).toContain('the objective says what the standard asks in plain words');
    expect(prompt).toContain('Never name, code or claim a standard the teacher did not give you');
  });

  test('lean by default: what the lesson cannot run without, and offer the rest', () => {
    expect(prompt).toContain('Lean by default');
    expect(prompt).toContain('offer the rest as suggestions');
  });

  test("a quick visual check is a check for understanding; written work is a Yawp! assignment (Brian's run 5, item 6)", () => {
    expect(prompt).toContain('is a check for understanding, not an exit ticket');
    expect(prompt).toContain('Anything students write is a Yawp! assignment by default');
    expect(prompt).toContain('Never set written work on a sticky note, an index card, a scrap of paper');
  });

  test('every day of a unit map says what students read, and where', () => {
    expect(prompt).toContain('`reading`');
    expect(prompt).toContain('in class or for homework');
  });
});

describe('planner prompt — the teacher’s own documents (Oct 21)', () => {
  test('in the uncached tail, so the cached core is the same with or without them', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'School',
      sources: [{ id: 'u1', name: 'Chapter 1.pdf', text: 'Jimmy Cross carried letters.', truncated: false }],
    });
    expect(blocks.at(-1)!.text).toContain('<document id="u1" name="Chapter 1.pdf"');
    expect(blocks[0]!.text).not.toContain('Chapter 1.pdf');
    const plain = buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School' });
    expect(blocks[0]!.text).toBe(plain[0]!.text);
    expect(plain.at(-1)!.text).not.toContain('<document');
  });

  test('the teacher’s choice for their own deck reaches the uncached tail (Nov 1)', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'School',
      sources: [{ id: 'd1', name: 'Thesis.pptx', text: 'Slide 1', truncated: false, keptDeck: true, mode: 'teach' }],
      deckChoices: { teach: true, refresh: true },
    });
    expect(blocks.at(-1)!.text).toContain('chose to keep "Thesis.pptx" as is');
    const off = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'School',
      sources: [{ id: 'd1', name: 'Thesis.pptx', text: 'Slide 1', truncated: false, keptDeck: true, mode: 'teach' }],
    });
    expect(off.at(-1)!.text).not.toContain('chose to keep');
  });
});

describe('planner prompt — the painting is chosen, not reused (Kevin, Oct 22)', () => {
  const textOf = (recentArt: Array<{ art: string; lesson: string; unit: string | null }> = []) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', deckGallery: true, recentArt })
      .map((block) => block.text)
      .join('\n');

  test('optional, and only when what the painting shows fits the lesson', () => {
    const text = textOf();
    expect(text).toContain('A painting is optional');
    expect(text).toContain('what it shows');
    expect(text).toContain('Never choose a painting because it is the only one');
    expect(text).toContain('an old warship towed to be broken up');
  });

  test('the paintings this teacher used lately, not to be reused outside their unit', () => {
    const text = textOf([{ art: 'turner-temeraire', lesson: 'Conclusion Paragraph', unit: 'The Critical Essay' }]);
    expect(text).toContain('Paintings this teacher has used lately');
    expect(text).toContain('`turner-temeraire` in "Conclusion Paragraph" (The Critical Essay)');
    expect(text).toContain('Do not use one of these again unless this lesson is in that same unit');
    expect(textOf()).not.toContain('Paintings this teacher has used lately');
  });
});

describe("planner prompt — Brian's run 4", () => {
  test('two classes: the same lesson is asked once, never again', () => {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: 'Brian', organizationName: 'Connell School', intakeV2: true });
    expect(prompt).toContain('same lesson for all of them (the default) or a version for each');
    expect(prompt).toContain('Never ask that again.');
  });

  for (const intakeV2 of [false, true]) {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: 'Brian', organizationName: 'Connell School', intakeV2 });

    test(`one way to answer per turn: a typed question goes alone, the title first (intake v2: ${intakeV2})`, () => {
      expect(prompt).toContain('One way to answer per turn.');
      expect(prompt).toContain('no `suggestions` block and no controls in that reply');
      expect(prompt).toContain('ask for the text first, alone');
    });

    test(`no "not this, but that"; every student contribution received warmly (intake v2: ${intakeV2})`, () => {
      expect(prompt).toContain('No "not this, but that" turns, no staged contrasts and no aphoristic closing lines');
      expect(prompt).toContain('Students remember being seen more than they remember being taught');
      expect(prompt).toContain('Every student contribution is received warmly.');
      expect(prompt).toContain('All engagement is good engagement');
      expect(prompt).toContain('The product is written Yawp! (capital Y, lowercase "awp", the exclamation point)');
    });
  }
});

describe("planner prompt — Brian's run 5", () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: 'Brian', organizationName: 'Connell School', intakeV2: true });
  test('several days in one reply: a # heading per day, its steps as ## headings', () => {
    expect(prompt).toContain('give each day a `# Day N: title (50 min)` heading');
    expect(prompt).toContain('Each day must add up to its period on its own.');
  });
});

describe("planner prompt — the conversation is the first memory (Brian's run 5, item 2)", () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: 'Brian', organizationName: 'Connell School' });
  test('look in this conversation first; a defined structure carries into the unit', () => {
    expect(prompt).toContain('This conversation is your first memory.');
    expect(prompt).toContain('never ask them to type it again');
    expect(prompt).toContain('carries into everything built in this conversation, a unit included');
    expect(prompt).toContain('Only for work from other conversations');
  });
});

test("a day lesson hears its place in the week's framework (Brian's run 5, round 2)", () => {
  const blocks = buildLessonPlannerSystemPromptBlocks({
    teacherName: null,
    organizationName: 'X',
    weekContext: ['', 'This lesson is Day 2 of "Weekly Flow", a 4-day framework the teacher set:'],
  });
  expect(blocks.map((block) => block.text).join('\n')).toContain('Day 2 of "Weekly Flow", a 4-day framework');
});

test("a deck asked for on the stack answers in one line and the deck (Brian's run 6, item 2)", () => {
  const onStack = buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'X', onStack: true });
  const tail = onStack[1]!.text;
  expect(tail).toContain('asked on the stack page');
  expect(tail).toContain('one short line, then the deck');
  // The cached core is the same either way.
  const inChat = buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'X' });
  expect(onStack[0]!.text).toBe(inChat[0]!.text);
  expect(inChat.map((block) => block.text).join('\n')).not.toContain('asked on the stack page');
});

describe("Kevin's unit-build notes (Oct 25)", () => {
  test('note 2: plain words to teachers, never code or internal names', async () => {
    const { buildLessonPlannerSystemPromptBlocks } = await import('./build-system-prompt');
    const text = JSON.stringify(buildLessonPlannerSystemPromptBlocks({} as any));
    expect(text).toContain('Never put a word in backticks or code formatting');
    expect(text).toContain('no block or fence names (anything starting yawp-)');
  });

  test('note 3: a unit map ends with two or three questions, and says when it builds on other lessons', async () => {
    const { buildLessonPlannerSystemPromptBlocks } = await import('./build-system-prompt');
    const text = JSON.stringify(buildLessonPlannerSystemPromptBlocks({} as any));
    expect(text).toContain('two or three short questions, never more');
    expect(text).toContain('Building on your Girard lesson');
  });
});

describe('the Yawp exit ticket, v3 builder', () => {
  const v3 = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    exitTicketsAvailable: true,
    exitTicketBuilderV3: true,
  });
  const legacy = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    exitTicketsAvailable: true,
  });

  test('teaches every activity the v3 form offers, and the prompt the planner writes', () => {
    for (const option of EXIT_TICKET_ACTIVITY_OPTIONS) {
      expect(v3).toContain(`\`${option.value}\`: ${option.tag}.`);
    }
    expect(v3).toContain('activity: answer-question');
    expect(v3).toContain('promptText:');
    expect(v3).toContain('topic:');
    expect(v3).toContain('answer: yes');
    for (const starter of EXIT_TICKET_STARTER_OPTIONS) {
      expect(v3).toContain(`\`${starter.id}\``);
    }
  });

  test('no longer teaches the fill-in-the-blank focus or grading', () => {
    expect(v3).not.toContain('focus: explain-concept');
    expect(v3).not.toContain('`ask-question`');
    expect(v3).toContain('Do not write `graded`');
    expect(v3).not.toContain('basis: understanding');
  });

  test('carries the wording rule, and leaves the closing line to Yawp!', () => {
    expect(v3).toContain('someone who missed class');
    expect(v3).toContain('not the definition you were given');
    expect(v3).toMatch(/Yawp! adds any closing line itself/);
    // The printed ticket follows the same rule, closer included.
    expect(v3).toContain(EXIT_TICKET_EXPLAIN_CLOSER);
  });

  test('leaves the prompt unchanged while the flag is off', () => {
    expect(legacy).toContain('focus: explain-concept');
    expect(legacy).not.toContain('activity: answer-question');
    expect(legacy).not.toContain(EXIT_TICKET_EXPLAIN_CLOSER);
  });

  test('has nothing to say without the Exit Ticket type', () => {
    const none = buildLessonPlannerSystemPrompt({
      teacherName: null,
      organizationName: 'Connell School',
      exitTicketsAvailable: false,
      exitTicketBuilderV3: true,
    });
    expect(none).not.toContain('activity: answer-question');
  });

  test('caches the v3 instructions apart from the legacy ones', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({
      teacherName: null,
      organizationName: 'Connell School',
      exitTicketsAvailable: true,
      exitTicketBuilderV3: true,
    });
    expect(blocks[0]!.text).toContain(`${LESSON_PLANNER_PROMPT_VERSION}-et3`);
    expect(blocks[0]!.text).toContain('activity: answer-question');
  });
});

describe('the v3 exit ticket asks only what it needs', () => {
  const v3 = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    exitTicketsAvailable: true,
    exitTicketBuilderV3: true,
  });
  const legacy = buildLessonPlannerSystemPrompt({
    teacherName: null,
    organizationName: 'Connell School',
    exitTicketsAvailable: true,
  });

  test('one question at most: what the lesson taught, and none when the conversation says', () => {
    expect(v3).toContain(
      'An exit ticket needs one thing from the teacher: what the lesson taught'
    );
    expect(v3).toContain('write the tickets at once, without asking');
    expect(v3).toContain('ask that one question on its own');
  });

  test('never asks what the form already defaults or the teacher picks from the options', () => {
    expect(v3).toMatch(
      /Never ask which activity, whether to grade it, whether there is a right answer, how many points/
    );
    // A standalone exit ticket is not a full lesson: no intake for it.
    expect(v3).toContain(
      'An exit ticket on its own is not a full lesson: do not ask which class, how long the period is'
    );
  });

  test('names the options by what they ask, since each card shows its prompt', () => {
    expect(v3).toContain(
      'Each card shows its prompt exactly as students will read it'
    );
    expect(v3).not.toContain(
      'Name all three in the closing step in one line; do not rank them.'
    );
  });

  test('leaves the legacy prompt as it was', () => {
    expect(legacy).not.toContain(
      'An exit ticket needs one thing from the teacher'
    );
    expect(legacy).toContain(
      'Name all three in the closing step in one line; do not rank them.'
    );
  });
});

describe('the v3 exit ticket section follows the new form', () => {
  const section = exitTicketSectionV3ForTest().join('\n');

  test('reads as plain instructions: no em or en dashes', () => {
    expect(section).not.toMatch(/[\u2014\u2013]/);
    expect(section).not.toContain(' -- ');
  });

  test('names the two types and the correct answer the form asks for', () => {
    expect(section).toContain('There are two types');
    expect(section).toContain('describe the correct answer in `mustMention`');
  });

  test('offers the questions line and the note for Yawp!, both optional', () => {
    expect(section).toContain('`questions: yes`');
    expect(section).toContain(EXIT_TICKET_QUESTIONS_LINE);
    expect(section).toContain('Use it only when the teacher asks for it');
    expect(section).toContain('`context:`');
  });

  test('no longer asks for the notes the form dropped', () => {
    expect(section).not.toContain('mainPoints');
    expect(section).not.toContain('watchFor');
  });

  test('keeps notes, answers and rankings away from the options', () => {
    expect(section).toContain(
      'Do not add notes, rationale, answers or rankings next to them.'
    );
  });
});

describe('recommendedLessonPlannerPrompts', () => {
  const exitTicket = (v3: boolean) =>
    recommendedLessonPlannerPrompts({ exitTicketBuilderV3: v3 }).find(
      (entry) => entry.id === 'exit-ticket'
    )!;

  test('flag off: the same list as before', () => {
    expect(
      recommendedLessonPlannerPrompts({ exitTicketBuilderV3: false })
    ).toEqual(RECOMMENDED_LESSON_PLANNER_PROMPTS);
  });

  test('flag on: the exit ticket starter asks for nothing but the lesson', () => {
    const entry = exitTicket(true);
    expect(entry.label).toBe('Make me an exit ticket');
    expect(entry.prompt).toContain('what the lesson taught');
    expect(entry.prompt).toContain('nothing else');
    expect(entry.prompt).not.toContain('every part of it');
  });

  test('flag on: every other starter is unchanged', () => {
    const on = recommendedLessonPlannerPrompts({ exitTicketBuilderV3: true });
    expect(on.map((entry) => entry.id)).toEqual(
      RECOMMENDED_LESSON_PLANNER_PROMPTS.map((entry) => entry.id)
    );
    for (const entry of on) {
      if (entry.id === 'exit-ticket') continue;
      expect(entry).toEqual(
        RECOMMENDED_LESSON_PLANNER_PROMPTS.find((same) => same.id === entry.id)!
      );
    }
  });
});

describe('planner prompt — the Lesson Deck Kit, spec v4', () => {
  const textOf = (deckKitV4: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', deckGallery: true, deckKitV4 })
      .map((block) => block.text)
      .join('\n');
  const v4 = textOf(true);
  const v3 = textOf(false);

  test('teaches labels, not italic mode words, and cream slides with split panels', () => {
    expect(v4).toContain('Lesson Deck Kit, spec v4');
    expect(v4).toContain('Labels, not mode words');
    expect(v4).toContain('cream');
    expect(v4).toContain('split');
    expect(v4).not.toContain('italic mode word');
    expect(v4).not.toContain('accent wall');
    expect(v4).not.toContain('on pine');
  });

  test('teaches the quiz as a question slide and an answer slide', () => {
    expect(v4).toContain('Question n of N');
    expect(v4).toMatch(/repeat[^.]*with `answer`/);
  });

  test('carries the kit’s writing and color rules', () => {
    expect(v4).toContain('No terracotta, clay, brick or brown');
    expect(v4).toContain('numbers, never roman numerals');
    expect(v4).toContain('no middle dots');
    expect(v4).toContain('Don’t give the answer away in a prompt');
    expect(v4).not.toContain('accentWord');
  });

  test('lists each painting with its v4 colors', () => {
    expect(v4).toContain('`hokusai-great-wave`');
    expect(v4).toContain('#2F5873, #1E3A5F');
  });

  test('flag off: the spec v3 section, as before', () => {
    expect(v3).toContain('italic mode word');
    expect(v3).not.toContain('Lesson Deck Kit, spec v4');
  });

  test('without the gallery deck, neither section', () => {
    const none = buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', deckGallery: false, deckKitV4: true })
      .map((block) => block.text)
      .join('\n');
    expect(none).not.toContain('Lesson Deck Kit, spec v4');
  });
});

/**
 * Daily Pages is called Short Response now (Brian, Nov 15). The planner says
 * the new name to the teacher; the block fence, the kind value and the tool
 * names are identifiers and keep theirs.
 */
describe('buildLessonPlannerSystemPrompt — Short Response, not Daily Pages', () => {
  const prompt = buildLessonPlannerSystemPrompt({
    teacherName: 'Ms. Rivera',
    organizationName: 'Connell School',
  });

  test('never calls the exercise Daily Pages', () => {
    expect(prompt).not.toMatch(/daily pages/i);
    expect(prompt).toContain('A SHORT RESPONSE is a real piece of reflective writing');
  });

  test('keeps the identifiers the parsers read', () => {
    expect(prompt).toContain('yawp-daily-pages');
    expect(prompt).toContain('kind: daily-pages');
    expect(prompt).toContain('search_short_form_prompts');
  });
});

describe('planner prompt — the Lesson Deck Kit, spec v4.1', () => {
  const textOf = (flags: { deckKitV4: boolean; deckKitV41: boolean; deckGallery?: boolean }, teacherName: string | null = 'Ms. Okafor') =>
    buildLessonPlannerSystemPromptBlocks({ teacherName, organizationName: 'School', deckGallery: flags.deckGallery ?? true, deckKitV4: flags.deckKitV4, deckKitV41: flags.deckKitV41 })
      .map((block) => block.text)
      .join('\n');
  const v41 = textOf({ deckKitV4: true, deckKitV41: true });
  const v4 = textOf({ deckKitV4: true, deckKitV41: false });
  /** The deck section only: the rest of the prompt is not about slides. */
  const section = (text: string) => text.slice(text.indexOf('Gallery deck (Yawp! Lesson Deck Kit'));

  test('names the spec, and says it replaces every earlier one', () => {
    expect(v41).toContain('Lesson Deck Kit, spec v4.1');
    expect(v41).toContain('replaces v4, v3 and every earlier version');
    expect(v4).not.toContain('spec v4.1');
  });

  test('never asks for a label that tells students how to treat the content', () => {
    const deck = section(v41);
    expect(deck).toContain('Never use a label that tells students how to treat the content');
    for (const banned of ['"Hold this"', '"Know this"']) {
      // Named once, as what not to write; never as a template’s label.
      expect(deck.split(banned).length - 1).toBe(1);
    }
    expect(deck).toContain('- big_idea — no label');
    expect(deck).toContain('- notes — no label');
    expect(deck).toContain('- read — no label');
    expect(deck).not.toContain('to flag something to keep');
    // Spec v4 is unchanged.
    expect(section(v4)).toContain('- big_idea — "Hold this"');
  });

  test('the title slide: the teacher’s name from the session, then class and date, no program line', () => {
    const deck = section(v41);
    expect(deck).toContain('`teacher`: "Ms. Okafor"');
    expect(deck).toContain('class and date');
    expect(deck).toContain('Never write "Yawp! Writing Program"');
    const anon = section(textOf({ deckKitV4: true, deckKitV41: true }, null));
    expect(anon).toContain('leave `teacher` out');
    expect(anon).not.toContain('`teacher`: "');
  });

  test('no running head: the lesson’s name is on the title slide only', () => {
    expect(section(v41)).toContain('There is no running head');
  });

  test('Fraunces Bold for titles and headlines, Georgia and Arial for the rest', () => {
    const deck = section(v41);
    expect(deck).toContain('Fraunces Bold');
    expect(deck).toContain('Georgia');
    expect(deck).toContain('Arial');
    expect(section(v4)).not.toContain('Fraunces');
  });

  test('keeps the v4 rules it does not change', () => {
    const deck = section(v41);
    expect(deck).toContain('No terracotta, clay, brick or brown');
    expect(deck).toContain('Question n of N');
    expect(deck).toContain('numbers, never roman numerals');
    expect(deck).toContain('#2F5873, #1E3A5F');
    expect(deck).toContain('Over 40 words, split the slide');
  });

  test('needs spec v4: with v4 off, the spec v3 section as before', () => {
    const v3 = textOf({ deckKitV4: false, deckKitV41: true });
    expect(v3).toContain('italic mode word');
    expect(v3).not.toContain('Lesson Deck Kit, spec v4');
    expect(textOf({ deckKitV4: true, deckKitV41: true, deckGallery: false })).not.toContain('Lesson Deck Kit, spec v4');
  });
});

describe('buildLessonPlannerSystemPrompt — slides that teach (Kevin, Nov 21)', () => {
  const textOf = (contextTools: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', deckGallery: true, deckKitV4: true, deckKitV41: true, contextTools })
      .map((block) => block.text)
      .join('\n');

  test('with context tools on, the deck is about its subject, not one painting', () => {
    const on = textOf(true);
    expect(on).not.toContain('one painting inside it');
    expect(on).toContain('the pictures in it come from the subject’s world');
    // Off, the kit reads as it always has.
    expect(textOf(false)).toContain('one painting inside it');
  });

  test('a painting is never a metaphor for a lesson’s history, and the model is told where it hangs', () => {
    const on = textOf(true);
    expect(on).toContain('Never use a painting as a metaphor');
    expect(on).toContain('on the title, beside a big idea, on a look slide and at the exit');
    expect(textOf(false)).not.toContain('Never use a painting as a metaphor');
  });

  test('a reading slide is never shipped without its reading', () => {
    const on = textOf(true);
    expect(on).toContain('A read or excerpt slide needs its passage');
    expect(on).toContain('the passage comes only from the teacher\'s own pages');
    expect(on).toContain('Yawp! asks the teacher for the pages itself');
    expect(textOf(false)).not.toContain('A read or excerpt slide needs its passage');
  });
});

describe('buildLessonPlannerSystemPrompt — how a text is built (Nov 22)', () => {
  const textOf = (flags: { deckGallery?: boolean; deckKitV4?: boolean; contextTools?: boolean } = { deckGallery: true, deckKitV4: true, contextTools: true }) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', deckKitV41: true, ...flags })
      .map((block) => block.text)
      .join('\n');

  test('the diagram, its three kinds and when to use one', () => {
    const on = textOf();
    expect(on).toContain('- diagram — boxes and words');
    for (const kind of ['parts', 'frames', 'cast']) expect(on).toContain(`\`"kind": "${kind}"\``);
    expect(on).toContain('when a slide teaches how a text is built or who is in it');
    expect(on).toContain('has one diagram, before its first passage');
    expect(on).toContain('Never a diagram of something the lesson does not teach, and never more than two.');
  });

  test('each example is a diagram the deck takes exactly as written', () => {
    const examples = buildTextStructureSection().flatMap((line) => [...line.matchAll(/`("diagram": \{.*\})`/g)].map((match) => JSON.parse(`{${match[1]}}`).diagram));
    expect(examples.map((diagram) => diagram.kind)).toEqual(['parts', 'frames', 'cast']);
    for (const diagram of examples) {
      const checked = validateSlideDeck(JSON.stringify({ title: 'Deck', slides: [{ layout: 'diagram', title: 'How it is built', diagram, speakerNotes: 'n' }] }));
      expect(checked.ok && checked.deck.slides[0]).toMatchObject({ layout: 'diagram', diagram });
    }
    // The sonnet's couplet is half a quatrain.
    expect(examples[0].items.map((item: { weight: number }) => item.weight)).toEqual([4, 4, 4, 2]);
  });

  test('the phrases an excerpt slide marks, in the order of its tasks', () => {
    const on = textOf();
    expect(on).toContain('`highlight` on an excerpt slide: name the one to three phrases the tasks point at, copied exactly from the passage, in the order of the tasks; Yawp! draws each in the color of its task.');
    expect(on).toContain('never words that are not in `body`');
  });

  test('only with context tools on the kit’s v4 look, which draws them', () => {
    expect(textOf({ deckGallery: true, deckKitV4: true, contextTools: false })).not.toContain('- diagram —');
    expect(textOf({ deckGallery: true, deckKitV4: false, contextTools: true })).not.toContain('- diagram —');
    expect(textOf({ deckGallery: false, deckKitV4: true, contextTools: true })).not.toContain('`highlight` on an excerpt slide');
  });
});

describe('buildLessonPlannerSystemPrompt — the arc of a lesson (Kevin, Nov 21)', () => {
  const textOf = (contextTools: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', contextTools })
      .map((block) => block.text)
      .join('\n');

  test('it opens on the theme in the students’ own lives, always at the start of a unit', () => {
    const on = textOf(true);
    expect(on).toContain('Start with the students, and start with a thematic topic');
    expect(on).toContain('Always on the first day of a unit');
    expect(on).toContain('What do you think it is like to lose power?');
    expect(on).toContain('recall what came earlier in the unit');
  });

  test('then what they already know, shorter the less they know', () => {
    const on = textOf(true);
    expect(on).toContain('find out what they already know');
    expect(on).toContain('The less they are likely to know, the shorter this part');
  });

  test('then short, direct teaching, key terms included', () => {
    expect(textOf(true)).toContain('short, punchy pieces of information');
  });

  test('then the novel against what the students said, alone, together and taught', () => {
    const on = textOf(true);
    expect(on).toContain('Then bring in the text against what the students said, through questions');
    expect(on).toContain('time alone to think and write, time to discuss with peers, and the teacher teaching directly');
  });

  test('off, none of it', () => {
    expect(textOf(false)).not.toContain('Start with the students, and start with a thematic topic');
  });

  test('theme and thematic topic (Kevin, Nov 24): students find the theme; no lesson tells them', () => {
    const on = textOf(true);
    expect(on).toContain('"Love" is a topic, never a theme.');
    expect(on).toContain('Never tell students the theme.');
    expect(on).toContain('Never open with a theme for students to agree or disagree with');
    expect(on).toContain('A writing task asks students to make the claim, never to illustrate one given to them.');
    expect(on).toContain('The themes go only in the teacher\'s notes');
    expect(textOf(false)).not.toContain('Theme and thematic topic.');
  });
});

describe('buildLessonPlannerSystemPrompt — standards every lesson meets (13-lesson review, Nov 22)', () => {
  const textOf = (contextTools: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', contextTools, deckGallery: true, deckKitV4: true, deckKitV41: true })
      .map((block) => block.text)
      .join('\n');

  test('the text in students’ hands: the passage on the slide and the handout, a slot for a work in copyright', () => {
    const on = textOf(true);
    expect(on).toContain('The text in students’ hands');
    expect(on).toContain('printed in full on the student handout, above the questions');
    expect(on).toContain('includes that handout in this reply');
    expect(on).toContain('[Add your pages: chapter 1');
    expect(on).toContain('nothing in the lesson quotes the work from memory');
    expect(on).toContain('published in 1930 or earlier');
    // The excerpt rule now lets a public-domain passage on the slide, exactly as printed.
    expect(on).toContain('For a work in the public domain');
    expect(on).not.toContain('40–90 words, only text the teacher supplied or a tool returned');
  });

  test('exactly right, teach what was asked, model first, words and access, checks during, care, units backward, minutes agree', () => {
    const on = textOf(true);
    for (const line of [
      'Never put a famous line in the wrong chapter or the wrong mouth',
      'find the step that teaches each thing the request names',
      'Never answer a request to plan with only a question',
      'I do, we do, you do',
      'Gloss the passage’s hard words',
      'two or three sentence starters',
      'a one-minute check',
      '"Care note"',
      'Never ask students to write about wanting to end their life',
      'A unit plan starts from its final task',
      'never whole chapters aloud day after day',
      'its slides’ minutes add up to the plan’s',
    ])
      expect(on).toContain(line);
  });

  test('a map never shades today’s country for a colony', () => {
    expect(textOf(true)).toContain('never shade today’s country to stand for a colony');
  });

  test('off, none of it', () => {
    const off = textOf(false);
    expect(off).not.toContain('The text in students’ hands');
    expect(off).not.toContain('"Care note"');
  });
});

describe('planner prompt — real sources, terms taught right (Nov 24 types test)', () => {
  const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'School' });
  test('never an invented source presented as real: a real one, a labeled slot, or one marked as written for practice', () => {
    expect(prompt).toContain('Real sources only');
    expect(prompt).toContain('Never invent a book, article, study, author, expert or web address');
    expect(prompt).toContain('"studies show"');
    expect(prompt).toContain('written for practice');
  });
  test('a term is taught as the field defines it, and each example is a true case of it', () => {
    expect(prompt).toContain('Teach a term right');
    expect(prompt).toContain('an example labeled ethos');
  });
});

describe('planner prompt — a request to plan is built, never answered with only a question (S3, Nov 24 types test)', () => {
  // The research lesson was answered with only "What are you reading with
  // them, and what's the research paper on?": the "ask for the text first"
  // line read as an order on a request that had already asked for a lesson.
  for (const intakeV2 of [false, true]) {
    const prompt = buildLessonPlannerSystemPrompt({ teacherName: null, organizationName: 'School', intakeV2 });
    test(`asking for the text is only for a teacher who has not asked for a lesson yet (intake v2: ${intakeV2})`, () => {
      expect(prompt).toContain('ask for the text first, alone');
      expect(prompt).toContain('only when the teacher has not yet asked for a lesson');
      expect(prompt).toContain('A request to plan a lesson is built at once');
    });
    test(`a skill lesson never asks what the class is reading (intake v2: ${intakeV2})`, () => {
      expect(prompt).toContain('A skill lesson (research, grammar, argument writing) needs no text');
      expect(prompt).toContain('[the class\'s research topic]');
    });
  }
});

describe('planner prompt — rules by genre (Nov 28, behind lesson_planner_genre_rules)', () => {
  test('a lesson whose genre is known gets its genre\'s own set after the rules for every lesson', () => {
    const blocks = buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', genre: 'poem' });
    const text = blocks.map((block) => block.text).join('\n');
    expect(text).toContain('THIS LESSON IS A POEM');
    expect(text).toContain('heard at least twice');
    // After the cache breakpoint: the cached instructions are the same for every genre.
    expect(blocks[0]!.text).not.toContain('THIS LESSON IS');
  });
  test('no genre (the flag off, or a request whose genre cannot be told): no genre section, as before', () => {
    const text = buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School' }).map((block) => block.text).join('\n');
    expect(text).not.toContain('THIS LESSON IS');
  });
});

/**
 * Cold writes (Kevin, Dec 9; `lesson_planner_cold_write`). A pass on three
 * cold-write requests found the planner never said the tutor was off, offered
 * sentence frames for the writing, and called one a "Timed essay", a heading
 * the Create link could not have read.
 */
describe('cold writes', () => {
  const textOf = (coldWrite: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', coldWrite })
      .map((block) => block.text)
      .join('\n');

  test('off: the planner is told nothing new', () => {
    expect(textOf(false)).not.toContain('Cold writes:');
  });

  test('on: what a cold write is, by its other names', () => {
    const text = textOf(true);
    expect(text).toContain('Cold writes:');
    for (const name of ['in-class essay', 'timed write', 'on-demand essay', 'baseline']) expect(text).toContain(name);
  });

  test('on: the heading and the Write: line Yawp! reads to open it with the tutor off', () => {
    const text = textOf(true);
    expect(text).toContain('`## Cold write (');
    expect(text).toContain('`Write:`');
    expect(text).toMatch(/tutor[^.]*off/i);
  });

  test('on: nothing helps students while they write, and no suggestion offers it', () => {
    const text = textOf(true);
    expect(text).toContain('sentence frames');
    expect(text).toContain('model essay');
    expect(text).toMatch(/suggestions/i);
  });

  test('on: its exit ticket is reflections only, in place of the usual two checks', () => {
    const section = textOf(true).slice(textOf(true).indexOf('Cold writes:'));
    expect(section).toContain('replaces the usual reflection-and-two-checks rule');
  });

  test('on: a cold write is a fixed prompt, so the self-chosen thesis arc does not apply', () => {
    const section = textOf(true).slice(textOf(true).indexOf('Cold writes:'));
    expect(section).toContain('self-chosen thesis arc does not apply');
  });
});

/**
 * How many days a unit runs (Kevin, Dec 9; `lesson_planner_unit_days`): the
 * planner built an 11-day map for "Introducing Night" without asking.
 */
describe('asking how many days a unit runs', () => {
  const textOf = (opts: { askPurpose?: { unit: boolean; companion: boolean } | null; askUnitDays?: boolean }) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', intakeV2: true, ...opts })
      .map((block) => block.text)
      .join('\n');
  const unit = { unit: true, companion: false };

  test('off: the unit card is asked as before, with no days', () => {
    const text = textOf({ askPurpose: unit });
    expect(text).toContain('THIS TURN: the teacher asked for a unit');
    expect(text).not.toContain('`days`');
  });

  test('on, with the purpose card: `days` is one of its questions, and the map has that many days', () => {
    const text = textOf({ askPurpose: unit, askUnitDays: true });
    expect(text).toContain('`days`');
    expect(text).toMatch(/map has exactly that many days/);
  });

  test('on, when the purpose is already said: the card asks only the length, and no map yet', () => {
    const text = textOf({ askPurpose: null, askUnitDays: true });
    expect(text).toContain('has not said how many class periods it runs');
    expect(text).toContain('Do not write the unit map yet');
    expect(text).toContain('`days`');
  });

  test('a lesson with a companion text is not asked for days', () => {
    expect(textOf({ askPurpose: { unit: false, companion: true }, askUnitDays: false })).not.toContain('`days`');
  });
});

/**
 * One class starter, two more on request (Kevin, Dec 9;
 * `lesson_planner_one_starter`): "it looks cleaner just giving one".
 */
describe('one class starter, two more on request', () => {
  const blocksOf = (oneStarter?: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', oneStarter });
  const textOf = (oneStarter?: boolean) => blocksOf(oneStarter).map((block) => block.text).join('\n');

  test('off: three prompts to choose from, as before', () => {
    expect(textOf()).toContain('Offer three, not one.');
    expect(textOf()).not.toContain('Show two more options');
  });

  test('on: one prompt, with the button under it that asks for two more', () => {
    const text = textOf(true);
    expect(text).not.toContain('Offer three, not one.');
    expect(text).toContain('Offer one prompt');
    expect(text).toContain('Show two more options');
    expect(text).toContain('"Show me two other class starter options"');
    expect(text).toMatch(/exactly two more/);
  });

  test('on: the two more differ from the one, and the plan works whichever is used', () => {
    const text = textOf(true);
    expect(text).toMatch(/differ from the first/);
    expect(text).toMatch(/whichever prompt ends up on the board/);
  });

  test('the cached core is kept apart with the flag on', () => {
    expect(blocksOf(true)[0]!.text).toContain('-one-starter');
    expect(blocksOf(false)[0]!.text).not.toContain('-one-starter');
  });
});

/**
 * Teacher moves that read at a glance (Kevin, Dec 9: "it's so much to read…
 * break it up"): with the steps folded, each step's moves are short labelled
 * sections.
 */
describe('teacher moves in short labelled sections', () => {
  const textOf = (foldSteps?: boolean) =>
    buildLessonPlannerSystemPromptBlocks({ teacherName: null, organizationName: 'School', foldSteps })
      .map((block) => block.text)
      .join('\n');

  test('off: no such rule', () => {
    expect(textOf()).not.toContain('Teacher moves, broken up:');
  });

  test('on: bold labels, short sections, and no headings inside a step', () => {
    const text = textOf(true);
    expect(text).toContain('Teacher moves, broken up:');
    expect(text).toContain('**Model it:**');
    expect(text).toMatch(/no more than two sentences/);
    expect(text).toMatch(/Never put a heading inside a step/);
  });
});
