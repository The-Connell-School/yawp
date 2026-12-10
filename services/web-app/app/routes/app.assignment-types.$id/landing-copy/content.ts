// The teacher-facing landing page for each assignment type: what a teacher
// reads after clicking a type (e.g. The Thesis-Driven Essay) on the dashboard.
//
// Brian's Oct 31 copy edits ("Assignment-Type Landing Pages: teacher-facing
// copy edits for Kevin") rewrote these for teachers, in a mentor teacher's
// voice, with much less text. Five pages are his word for word: The
// Thesis-Driven Essay, Class Starter, Exit Ticket, Pre-Writing and Thesis
// Statement. Keep them exact. `content.test.ts` pins each one to the doc.
//
// The rest (Short Response, AP History, The 5-Paragraph Essay, The CER
// Paragraph, ACT Writing and Welcome to Yawp!) are written to the same model:
// a short description, How it works with the same bold leads (New, Tutor on
// or off?, Grading is ...), and the Prompt Library intro. Their claims about
// grading have to hold against the rubric each type actually grades with.
//
// The CER Paragraph (Brian, Nov 24) uses the 5-Paragraph Essay layout: How to
// Teach It with one note and a numbered accordion of the four modules, then
// How it works. The heading reads "The CER Paragraph" while the type is still
// titled C-E-R. The 5-Paragraph Essay page no longer mentions the Lesson
// Planner (it is not live yet).
//
// Short Response is the type that used to be called Daily Pages (Brian, Nov
// 15). Class Starter and Exit Ticket took over the daily writing, so the old
// name confused teachers. Only the words a teacher reads changed: the key
// and the `daily_pages` kind are what they were. A migration retitles the
// type itself; a database it has not reached, and a school's own copy, still
// say Daily Pages, and this page reads Short Response either way.
//
// Text uses a small inline markup: **bold** and *italic*. See rich-text.tsx.
//
// School-authored types (anything `resolveLandingPageKey` does not know) keep
// the old page: their description and modules are theirs, not ours.

import { EXIT_TICKET_NO_TUTOR_LINE } from '~/domain/assignment-types/exit-ticket';
import { AP_HISTORY_ASSIGNMENT_TYPE_KEY } from '~/domain/ap-history/schema';
import { isThesisDrivenEssayTitle } from '~/domain/assignment-types/thesis-driven-essay';
import type { YawpLessonSlug } from '~/domain/lesson-planner/yawp-lessons';

export type LandingPageKey =
  | 'thesis-driven-essay'
  | 'class-starter'
  | 'exit-ticket'
  | 'prewriting'
  | 'thesis-statement'
  | 'daily-pages'
  | 'ap-history'
  | 'five-paragraph-essay'
  | 'cer-paragraph'
  | 'act-writing'
  | 'welcome-to-yawp';

export type LandingBlock =
  | {
      type: 'paragraph';
      text: string;
      /**
       * `linkText`, which appears word for word in `text`, opens this lesson's
       * tutorial video where the teacher can watch it, and is plain text
       * where they cannot.
       */
      tutorial?: { lesson: YawpLessonSlug; linkText: string };
      /**
       * `plannerLink`, which appears word for word in `text`, opens the
       * Lesson Planner for a teacher who can use it, and is plain text for
       * one who cannot.
       */
      plannerLink?: string;
    }
  | { type: 'bullets'; items: string[] }
  /**
   * The assignment type's modules, one row each and in order. `lead` sits
   * directly above the rows. A module that matches one of `descriptions`
   * opens that description when a teacher clicks it.
   */
  | { type: 'steps'; lead?: string; descriptions?: StepDescription[] }
  /**
   * The Thesis-Driven Essay course: each lesson with its slide deck and its
   * tutorial video (see thesis-essay-course.ts). `lead` sits directly above it.
   */
  | { type: 'course'; lead?: string }
  /**
   * One lesson of the course on its own, for the page of the step it teaches
   * (Pre-Writing, Thesis Statement): its slide deck and its tutorial video.
   * `lead` sits above it.
   */
  | { type: 'lesson'; slug: YawpLessonSlug; lead?: string }
  /**
   * A file for teachers to download, shown as its label beside a document
   * icon, in the style of the Thesis-Driven Essay course's rubric link
   * (Brian, Nov 25: the 5-Paragraph Essay's student rubric). `href` is under
   * public/; `fileName` is what the download is saved as. Its extension
   * names the format for screen readers: .docx is Word, .pdf is PDF.
   */
  | { type: 'download'; label: string; href: string; fileName: string };

/**
 * What one step asks of students and how the Tutor helps, for the module
 * whose title `matches`. The modules are the database's, and their titles
 * vary a little between copies (Pre-writing, Writing your Thesis Statement,
 * Review My Essay!), so steps are found by title rather than by id.
 */
export type StepDescription = { matches: RegExp; text: string };

/** Lowercase, punctuation as spaces, and number words as digits. */
function normalizeStepTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, ' ')
    .replace(/\bone\b/g, '1')
    .replace(/\btwo\b/g, '2')
    .replace(/\bthree\b/g, '3')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The description for a module of `block`, or null when none matches. */
export function stepDescription(
  block: Extract<LandingBlock, { type: 'steps' }>,
  title: string
): string | null {
  const normalized = normalizeStepTitle(title);
  return block.descriptions?.find((d) => d.matches.test(normalized))?.text ?? null;
}

export type LandingSectionId =
  | 'how-to-teach-it'
  | 'when-to-use-it'
  | 'how-it-works'
  | 'prompt-library'
  | 'what-makes-a-good-one'
  | 'what-makes-a-strong-thesis'
  | 'philosophy';

export type LandingSection = {
  id: LandingSectionId;
  heading: string;
  blocks: LandingBlock[];
};

/** Which existing library renders under the page, if any. */
export type LandingLibrary =
  | 'thesis'
  | 'open-ended'
  | 'short-form'
  | 'ap-history'
  | 'act';

export type LandingPage = {
  key: LandingPageKey;
  /** Leads the page under the title. It needs no heading. */
  description: LandingBlock[];
  sections: LandingSection[];
  /** Shown at the top of the library itself, inside it, not above it. */
  libraryNote: string | null;
  library: LandingLibrary | null;
};

const p = (text: string): LandingBlock => ({ type: 'paragraph', text });
const ul = (...items: string[]): LandingBlock => ({ type: 'bullets', items });

const TUTOR_NEVER_WRITES = 'It will never write for them.';

const PHILOSOPHY_HEADING = 'Yawp! philosophy on essay prompts';

/** "First time teaching it?" on the step pages, its tutorial one click away. */
const firstTimeTeaching = (lesson: YawpLessonSlug): LandingBlock => ({
  type: 'paragraph',
  text: '**First time teaching it?** Watch the short tutorial video before class. It walks you through this step of the Yawp! writing process and comes with a ready-to-teach lesson (slides and handouts) you can use as is or edit.',
  tutorial: { lesson, linkText: 'Watch the short tutorial video' },
});

const THESIS_DRIVEN_ESSAY: LandingPage = {
  key: 'thesis-driven-essay',
  description: [
    p(
      'The Thesis-Driven Essay is the big one: the grown-up essay that stands up in any high school or college classroom. Complex thesis statements, well-built arguments, conclusions that go beyond restating the main idea, and writing any reader will enjoy (even you, grading your 79th essay). Use it in any subject or class — it works everywhere!'
    ),
  ],
  sections: [
    {
      id: 'how-to-teach-it',
      heading: 'How to Teach It',
      blocks: [
        p(
          'The Yawp! process is what we wish someone had shown us in our first year teaching. Teach the steps below in order. Each has a slide deck and a short tutorial video. Whether this is your first year or your twentieth, watch each video before you teach that lesson (at least the first time through). This is a step-by-step process, and going in order makes the difference: how students find a focus, develop a thesis, and build body paragraphs that actually prove it.'
        ),
        {
          type: 'course',
          lead: '**Teach these steps in order! (Did we mention that?)**',
        },
      ],
    },
    // Brian's note on prompts, its own box under How to Teach It and above
    // the library, as on the Pre-Writing page (Kevin, Nov 15; it was a box
    // under the Pre-writing lesson's row).
    {
      id: 'philosophy',
      heading: PHILOSOPHY_HEADING,
      blocks: [
        p(
          "We've found that students write their best essays about something they actually care about, so many of our prompts are open on purpose and encourage students to choose their own adventure within a topic. You'll enjoy reading 75 essays with 75 different angles a lot more than 75 essays answering the same narrow question. Still, some students and teachers prefer a tighter, more specific scope, and that's OK too! Either way, help students find their personal connection to the topic. If a student is stuck, send them to the emotional charge: what they loved, what grabbed them, what made them upset."
        ),
      ],
    },
  ],
  // At the top of the library itself (Nov 11: no loose paragraphs between
  // the How to Teach It box and the library).
  libraryNote:
    'Have your own prompt? Click **New** above to create it in the Assignment Builder. Or choose one from our library: filter by subject, text, or grade level, click a prompt, and edit it however you like in the Assignment Builder.',
  library: 'thesis',
};

const CLASS_STARTER: LandingPage = {
  key: 'class-starter',
  description: [
    p(
      "The Class Starter is the easiest way to get every student writing every day. 5–10 minutes at the start of class — one open prompt and no pressure about grammar or polish. Regular low-stakes writing builds critical thinking, as well as confidence, so students feel ready when you assign the big essay. Use it as a warm-up, a reaction to last night's reading, or a way to hear from the kid who never raises their hand."
    ),
  ],
  sections: [
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above to write a prompt, or pick one from the Prompt Library below.'
        ),
        p(
          `**Tutor on or off?** You choose in the Assignment Builder. With the tutor on, students get feedback on what they wrote and encouragement to write a little more. ${TUTOR_NEVER_WRITES} Turn it off when you just want them writing on their own.`
        ),
        p(
          '**Grading is about effort.** Use these three bands:'
        ),
        ul(
          '**Full credit:** Any real attempt.',
          '**Partial credit:** A thin attempt.',
          '**No credit:** A blank page.'
        ),
      ],
    },
  ],
  // At the top of the library itself, not loose under How it works (Nov 11).
  libraryNote: 'Need an idea to get students thinking? Browse the library!',
  library: 'open-ended',
};

const EXIT_TICKET: LandingPage = {
  key: 'exit-ticket',
  description: [
    p(
      "The Exit Ticket tells you whether today's lesson landed. A few minutes at the end of class for students to show they understand a concept, reflect on what you just did, or ask a lingering question. Use students’ responses to plan your next lesson."
    ),
  ],
  sections: [
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p('Click **New** above and choose a type:'),
        ul(
          "**Reflection/Question:** students tell you what they learned, what surprised them, or what they're still wondering.",
          "**Check for understanding:** name the idea you're checking and let students explain it. You can set the correct answer or key points in the Assignment Builder."
        ),
        p(
          '**Tutor off or on?** It starts off, because an exit ticket shows what students understand on their own. Turn it on for a class that tends to hand in six words. It will ask them to say more without giving away the answer or writing for them.'
        ),
        p(
          "**Grading is optional.** Set it for an easy grade or leave it ungraded if you just want to see who got it and who didn't."
        ),
      ],
    },
    {
      id: 'what-makes-a-good-one',
      heading: 'What makes a good exit ticket',
      blocks: [
        ul(
          '**Ask for one thing.** Three questions get three shallow answers.',
          '**Ask them to explain, not recall.** "Define the term post-modern hero" shows who memorized a sentence. "Point to one specific detail/moment of chapter 4 that shows this character is a post-modern hero" shows who understood.',
          "**Read them before you plan tomorrow.** If read quickly, an exit ticket can change tomorrow's lesson."
        ),
      ],
    },
  ],
  libraryNote: null,
  library: null,
};

const PREWRITING: LandingPage = {
  key: 'prewriting',
  description: [
    p(
      '**Step one of the Thesis-driven Essay.** This is the first module of that assignment, offered on its own. Use it when you want students to explore ideas and find their big idea, without the pressure of drafting a full essay. (Teaching the 5-paragraph essay? Its first module has its own pre-writing.)'
    ),
    p(
      'Pre-writing may be the most important (and most overlooked) part of the writing process. Most students skip straight from the prompt to the essay, and it shows. They end up sorting out their ideas in the essay itself, which can result in a big, hot, rambling mess. Pre-writing is where students figure out what they actually think about the topic or prompt...*before* they write their essay. We promise: the writing they do before the actual writing of their essays will greatly improve the quality of their finished products (and the quality of your reading/grading experience)!'
    ),
  ],
  sections: [
    // Not Brian's copy: the lead for the ready-built lesson (Kevin, Nov 5).
    {
      id: 'how-to-teach-it',
      heading: 'How to Teach It',
      blocks: [
        p(
          'Pre-writing is the first step of any major essay assignment. Download the slide deck, and watch the short tutorial video before you teach it.'
        ),
        { type: 'lesson', slug: 'pre-writing' },
      ],
    },
    {
      id: 'when-to-use-it',
      heading: 'When to use it',
      blocks: [
        p(
          "Give students the essay prompt, and before they start writing the essay, let them pre-write. They're allowed to be messy as they explore ideas, ask questions, and eventually find a focus for their essay."
        ),
        p(
          'After this, move on to Thesis Statement (Step 2), where students turn their focus into a clear, arguable claim.'
        ),
      ],
    },
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above to write a prompt, or pick one from the Prompt Library below.'
        ),
        firstTimeTeaching('pre-writing'),
        p(
          `**Tutor on or off?** With the tutor on, students get immediate feedback as they write: questions that push their thinking so they can develop original ideas. ${TUTOR_NEVER_WRITES} This is one of the steps where the Tutor really shines and will save you, the teacher, a lot of time. Turn it off if you want to see how students do on their own.`
        ),
        p(
          '**Grading is on the focus and the critical thinking behind it.** Once students find their focus, they label it at the bottom of the page and submit their document to you. You can see everything they wrote and any chat they had with the Tutor. The Grading Assistant looks at the focus and the pre-writing that led to it. This is about critical thinking, not grammar or polish.'
        ),
      ],
    },
    // Kevin and Brian, Nov 11: "Have your own prompt? Click New above…" is
    // gone (How it works says it), and the note is its own box. The library
    // follows it, with nothing loose in between.
    // Brian, Nov 27: prompts about literature are open too.
    {
      id: 'philosophy',
      heading: PHILOSOPHY_HEADING,
      blocks: [
        p(
          "We've found that students write their best essays about something they actually care about, so many of our prompts (even those about literature or other source material) are open on purpose and let students choose their own adventure within a topic. That's exactly what pre-writing is for. Still, some students and teachers prefer a tighter, more specific scope, and that's OK too! Either way, help students find their personal connection to the topic. If a student is stuck, send them to the emotional charge: what they loved, what grabbed them, what made them upset, etc."
        ),
      ],
    },
  ],
  libraryNote: null,
  // The Thesis-Driven Essay library: the same prompt carries students
  // through Pre-Writing and then Thesis Statement.
  library: 'thesis',
};

const THESIS_STATEMENT: LandingPage = {
  key: 'thesis-statement',
  description: [
    p(
      '**Step two of the Thesis-driven Essay.** This is the second module of that assignment, offered on its own. Use it when you want students to practice writing one clear, arguable thesis with any text or topic. It works best after students pre-write on your prompt (Step one). (Teaching the 5-paragraph essay? Its thesis is simpler and built into that assignment.)'
    ),
    p(
      "You're familiar with the simpler three-part thesis of the five-paragraph essay. What we’re teaching here takes it to a higher level: a more complex thesis for a more complex essay. In one class period, students turn an observation and an analysis into one clear, arguable sentence."
    ),
  ],
  sections: [
    // Not Brian's copy: the lead for the ready-built lesson (Kevin, Nov 5).
    {
      id: 'how-to-teach-it',
      heading: 'How to Teach It',
      blocks: [
        p(
          'Developing a thesis statement is Lesson 3 of the Thesis-Driven Essay course. Download the slide deck, and watch the short tutorial video before you teach it.'
        ),
        { type: 'lesson', slug: 'thesis-statement' },
      ],
    },
    {
      id: 'when-to-use-it',
      heading: 'When to use it',
      blocks: [
        p(
          'After students pre-write on a prompt and have found a specific focus for their essays, students use this assignment to develop complex, beautiful thesis statements that will drive their essays.'
        ),
        p(
          'Depending on your students and goals, you might also use this assignment on its own to give students practice developing strong thesis statements (but we recommend pre-writing first).'
        ),
      ],
    },
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above and use the same essay prompt students pre-wrote on.'
        ),
        firstTimeTeaching('thesis-statement'),
        p(
          "**Tutor on or off?** With the tutor on, students get immediate feedback as they shape their thesis: what's working, what's missing, and how to sharpen it. It will never write the thesis for them. This is one of the steps where the Tutor really shines and will save you, the teacher, a lot of time. Turn it off if you want to see how students do on their own."
        ),
        p(
          '**Grading is on the thesis alone.** Students type their thesis on the page and submit the document to you, and the Grading Assistant judges that one sentence.'
        ),
      ],
    },
    {
      id: 'what-makes-a-strong-thesis',
      heading: 'What makes a strong thesis',
      blocks: [
        ul(
          "**It's one sentence.** If it needs two, the idea (or the wording) isn't focused yet.",
          "**It's specific.** Students often think they need to cover a lot of ground to fill the pages. Great thesis statements narrow in, allowing the essay to go deep.",
          '**It pairs observation with analysis.** What students noticed, plus what it means.',
          "**It takes a position someone could disagree with.** A great thesis starts a debate: it's a claim the student has to explain, defend, and qualify across a whole essay."
        ),
        p('**Weak:** "Romeo and Juliet is a play about love and hate."'),
        p(
          "It's one sentence, but that's all it has going for it. It's broad, it only observes, and no one would argue with it."
        ),
        p(
          '**Strong:** "In Romeo and Juliet, the adults\' refusal to end their feud—not fate—dooms the young lovers, suggesting that pride passed between generations is more dangerous than any star-crossed destiny."'
        ),
        p(
          'One sentence. Specific: the adults\' feud. Observation: the feud, not fate, dooms the lovers. Analysis: pride passed between generations is the real danger. Arguable, since the play itself calls the lovers "star-crossed."'
        ),
      ],
    },
  ],
  libraryNote: null,
  // No library: teachers use the same essay prompt students pre-wrote on.
  library: null,
};

// ---------------------------------------------------------------------------
// The pages Brian did not write, modeled on the five above.
// ---------------------------------------------------------------------------

/**
 * Short Response, previously Daily Pages. The description is Brian's, word
 * for word (Nov 15). Engagement rubric: Excellent is the full total; grammar
 * is never scored.
 */
const DAILY_PAGES: LandingPage = {
  key: 'daily-pages',
  description: [
    p(
      'Students write one or two paragraphs that argue, explain, analyze, or reflect on a specific passage, question, or topic. More than a Class Starter, less than an essay.'
    ),
  ],
  sections: [
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above to write a prompt, or pick one from the Prompt Library below.'
        ),
        p(
          `**Tutor on or off?** You choose in the Assignment Builder. With the tutor on, students get questions that push their thinking and encouragement to say more. ${TUTOR_NEVER_WRITES} Turn it off when you want to see what they do on their own.`
        ),
        p(
          '**Grading is about engagement.** You set the point total. Real engagement with the prompt earns full credit; a surface-level, off-prompt, or token entry earns less. Grammar and polish are never graded.'
        ),
      ],
    },
    {
      id: 'prompt-library',
      heading: 'Prompt Library',
      blocks: [
        p(
          'Need a prompt? Browse the library: filter by kind, by length, or by whether it needs a source text, click a prompt, and edit it however you like in the Assignment Builder.'
        ),
      ],
    },
  ],
  libraryNote: null,
  library: 'short-form',
};

/** Assigned from the library or Create assignment; there is no New menu. */
const AP_HISTORY: LandingPage = {
  key: 'ap-history',
  description: [
    p(
      'AP History Essays give students real practice with the two essays on the AP U.S., European, and World History exams: the DBQ and the LEQ. Every essay is scored on the AP rubric, so students know where they stand long before May.'
    ),
  ],
  sections: [
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Pick a prompt from the library below, or click **Create assignment** above to build your own DBQ or LEQ. You can upload an existing PDF to fill in the prompt and documents.'
        ),
        p(
          '**DBQ or LEQ?** A DBQ gives students a set of sources to analyze, so save it for when they know the period. An LEQ has no documents: students argue from what they know, which makes it great for timed practice.'
        ),
        p(
          '**Tutor on or off?** With the tutor on, students get coaching on the AP rubric moves: thesis, contextualization, evidence, and analysis. It will never write the essay for them.'
        ),
        p(
          '**Grading follows the AP rubric.** The Grading Assistant scores each essay and drafts feedback. You review it, change anything you like, and then release grades.'
        ),
      ],
    },
    {
      id: 'prompt-library',
      heading: 'Prompt Library',
      blocks: [
        p(
          'Choose a prompt, pick a class, and assign it. The prompt, sources, and rubric are locked in when you do, so every student writes from the same material.'
        ),
      ],
    },
  ],
  libraryNote: null,
  library: 'ap-history',
};

/**
 * Brian's descriptions of the 5-Paragraph Essay's steps (Nov 17), word for
 * word. Each opens when a teacher clicks its module in How to Teach It.
 */
const FIVE_PARAGRAPH_STEP_DESCRIPTIONS: StepDescription[] = [
  {
    matches: /\bpre-? ?writ/,
    text: "Students write freely on your prompt for at least five minutes. Then the Tutor guides them as they pick a position and three different points. Messy writing is welcome here, so students shouldn't worry about spelling and grammar.",
  },
  {
    matches: /\bthesis\b/,
    text: 'Students turn their position and three points into one thesis sentence.',
  },
  {
    matches: /\bintro(duction)?\b/,
    text: 'Students write an introduction with three parts: a hook, a little background, and the thesis as the last sentence. The Tutor offers four kinds of hooks (a story or scene, a question, a quote, a surprising fact) with short examples unrelated to their topic. For an essay about a text, it makes sure the title and author appear.',
  },
  {
    matches: /\bbody paragraph 1\b/,
    text: 'Students write the paragraph for their first point while the Tutor coaches them through the traditional structure: topic sentence, concrete detail, two sentences of commentary, and a concluding sentence (more is welcome). It accepts common names for each part (general sentence, evidence, analysis, closing sentence) and pushes hardest on commentary, the part students skip most.',
  },
  {
    matches: /\bbody paragraph 2\b/,
    text: 'Students write the paragraph for their second point. The Tutor uses the same five-part pattern with lighter reminders and checks for a transition at the start of this paragraph, the end of the last one, or both.',
  },
  {
    matches: /\bbody paragraph 3\b/,
    text: "Students write the paragraph for their third point. The Tutor takes bigger steps, since students know the pattern by now, and points out what they've learned since the first body paragraph.",
  },
  {
    matches: /\bconclusion\b/,
    text: 'Students write a conclusion in three parts: the thesis restated in new words, the "so what" (why it matters), and a closing sentence that leaves the reader thinking. The Tutor teaches it the way most teachers do, as an upside-down funnel (or the bottom bun of the hamburger) that starts with the thesis and broadens out. It helps students restate the thesis without copying it, steers them away from "In conclusion," and offers closing-sentence options: a call to action, a prediction, a callback to the hook, or a question.',
  },
  {
    matches: /\btitle\b/,
    text: "Students title their essay, and the Tutor checks that it's clear and fits the thesis. If students want ideas, it offers a few patterns: name the topic and position, borrow a phrase from the essay, ask a question, or try a two-part title with a colon.",
  },
  {
    // The final review, not any other step that reviews something.
    matches: /^(final )?review\b/,
    text: "Students clean up their document and check the essay in two passes. First, the Tutor reviews it against the rubric (Thesis and Focus, Support and Explanation, and Organization), naming what's working and giving one fix at a time. Then it covers spelling and grammar, helping students find and fix errors without correcting them itself. It never gives or predicts a score.",
  },
];

const FIVE_PARAGRAPH_ESSAY: LandingPage = {
  key: 'five-paragraph-essay',
  description: [
    p(
      "The 5-Paragraph Essay is where most writers start: an introduction with a clear thesis, three body paragraphs that back it up, and a conclusion that ties it together. It's the foundation for everything that comes later, and a great fit for younger writers or any class that needs the basics before the big essay."
    ),
  ],
  sections: [
    {
      id: 'how-to-teach-it',
      heading: 'How to Teach It',
      blocks: [
        // Brian, Nov 17: his note, word for word, in place of the old
        // "Teach the steps below in order" intro, then the steps. The Lesson
        // Planner paragraph was removed Nov 24 (the planner is not live yet).
        // Nov 25: How long, word for word, and the student grading rubric
        // (from Brian's Google Doc, exported to Word so teachers can change
        // the wording; it opens in Google Docs too) right above the modules.
        p(
          'Most English teachers already have a way of teaching the five-paragraph essay, and Yawp! is built to work alongside yours. As you teach the process, students work through the steps below in their documents, and the Yawp! Tutor coaches them through each one: pre-writing, a three-point thesis, an introduction, three body paragraphs, a conclusion, a title, and a final review.'
        ),
        p(
          '**How long.** Plan on 5 to 7 class periods if students are writing in class (which we support and recommend!). Most students finish one or two modules a day.'
        ),
        {
          type: 'download',
          label: 'Grading rubric',
          href: '/courses/five-paragraph-essay/five-paragraph-essay-student-rubric.docx',
          fileName: 'Yawp! 5-Paragraph Essay Student Rubric.docx',
        },
        { type: 'steps', descriptions: FIVE_PARAGRAPH_STEP_DESCRIPTIONS },
      ],
    },
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p('Click **New** above and write your essay prompt.'),
        p(
          `**Tutor on or off?** With the tutor on, students get feedback at every step: questions that push their thinking and help them see what's missing. ${TUTOR_NEVER_WRITES} Turn it off if you want to see how students do on their own.`
        ),
        p(
          '**Grading follows the rubric.** When students submit, the Grading Assistant scores the essay and drafts feedback. You review it, change anything you like, and release the grade.'
        ),
      ],
    },
  ],
  libraryNote: null,
  library: null,
};


/**
 * Brian's descriptions of the CER Paragraph's four modules (Nov 24), word
 * for word. Each opens when a teacher clicks its module in How to Teach It.
 */
const CER_PARAGRAPH_STEP_DESCRIPTIONS: StepDescription[] = [
  {
    matches: /^claim$/,
    text: 'Students break down the question and write a claim: one sentence that answers the question and takes a position. The Tutor helps them see what the question is really asking. Then it checks that the claim answers the question, takes a position, and can be proven.',
  },
  {
    matches: /^evidence$/,
    text: 'Students find the one piece of evidence that best proves their claim. When the question is about a text, the Tutor helps them pick the strongest line, trim it, put the exact words in quotation marks, and set it up for the reader. When the question is open, the Tutor pushes for a specific fact, number, example, or observation someone could check.',
  },
  {
    matches: /^reasoning$/,
    text: "This is the heart of the paragraph, and it's often the hardest part for students. As students explain how their evidence proves their claim, the Tutor teaches them specific moves for getting it right. If your question asks for two pieces of evidence, students do evidence and reasoning a second time in this step.",
  },
  {
    matches: /^(?:wrap it up(?: and)? clean it up|wrap it up|clean it up)$/,
    text: 'Wrap It Up: students add a closing sentence, and the Tutor checks that every part of the paragraph is there. Clean It Up: the Tutor points out grammar and spelling errors and teaches students how to fix them. It never makes the corrections for them.',
  },
];

const CER_PARAGRAPH: LandingPage = {
  key: 'cer-paragraph',
  description: [
    p(
      "The CER paragraph teaches students to argue from evidence in one focused paragraph. Your school may call it something else: CEA (Claim, Evidence, Analysis), ACE (Answer, Cite, Explain), RACE/RACES (Restate, Answer, Cite, Explain, Summarize), or PEEL (Point, Evidence, Explain, Link). Whether you're ACEing, RACEing, or PEELing, the idea is the same: students take a position, support it with evidence, and explain how that evidence proves their point. Every analytical essay is built from paragraphs like this one, and it works in any subject: a short response in English, a lab conclusion in science, or a document question in history."
    ),
  ],
  sections: [
    {
      id: 'how-to-teach-it',
      heading: 'How to Teach It',
      blocks: [
        p(
          'Whatever your school calls this paragraph, Yawp! is built to work alongside the way you already teach it. Students write the paragraph one part at a time in their documents, and the Yawp! Tutor coaches them through each part: the claim, the evidence, the reasoning, and a final wrap-up. If your version asks for more than one piece of evidence, students repeat the evidence and reasoning steps before they finish.'
        ),
        { type: 'steps', descriptions: CER_PARAGRAPH_STEP_DESCRIPTIONS },
      ],
    },
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above and write your question or prompt. It can be about a text, a lab, a primary source, or any question that needs an argument.'
        ),
        p(
          `**Tutor on or off?** With the Tutor on, students get feedback at every step: questions that push their thinking and help them see what's missing. ${TUTOR_NEVER_WRITES} Turn it off if you want to see how students do on their own.`
        ),
        p(
          '**Grading follows the rubric.** When students submit, the Grading Assistant scores the paragraph and drafts feedback. You review it, change anything you like, and release the grade.'
        ),
      ],
    },
  ],
  libraryNote: null,
  library: null,
};

const ACT_WRITING: LandingPage = {
  key: 'act-writing',
  description: [
    p(
      "The ACT Writing Section, start to finish. Students read an issue and three perspectives on it, take a position, and write an argumentative essay, the same task they'll face on test day. It's great practice for juniors and seniors, and a solid argument assignment for anyone."
    ),
  ],
  sections: [
    {
      id: 'how-to-teach-it',
      heading: 'How to Teach It',
      blocks: [
        p(
          'Teach the steps below in order the first time through. Once students know the moves, assign it as timed practice: 40 minutes, the time they get on test day.'
        ),
        { type: 'steps', lead: '**Teach these steps in order.**' },
      ],
    },
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above and add your own prompt (an issue and three perspectives, just like the real test), or pick one from the library below.'
        ),
        p(
          `**Tutor on or off?** With the tutor on, students get feedback as they plan and write: questions that sharpen their position and push them to take on the other side. ${TUTOR_NEVER_WRITES} Turn it off for a true test-day run.`
        ),
        p(
          '**Grading uses the ACT rubric.** Students get a 1–6 score in each of the four ACT domains and an overall Writing score from 2–12, just like the real test. You review it before releasing grades.'
        ),
      ],
    },
  ],
  // Original prompts in the ACT format; ACT's own sample is linked in the
  // library rather than copied (Brian, Dec 10).
  libraryNote:
    'Every prompt here is written in the ACT format: an issue, three perspectives, and the essay task. Click **Use prompt** to open one in the Assignment Builder and edit it however you like.',
  library: 'act',
};

const WELCOME_TO_YAWP: LandingPage = {
  key: 'welcome-to-yawp',
  description: [
    p(
      "Welcome to Yawp! is a quick, no-stakes first assignment. Students get to know the writing page and the Tutor before the real work starts, so the first big assignment isn't also their first time in Yawp!"
    ),
  ],
  sections: [
    {
      id: 'how-it-works',
      heading: 'How it works',
      blocks: [
        p(
          'Click **New** above to assign it, ideally before your first real writing assignment.'
        ),
      ],
    },
  ],
  libraryNote: null,
  library: null,
};

export const LANDING_PAGES: Record<LandingPageKey, LandingPage> = {
  'thesis-driven-essay': THESIS_DRIVEN_ESSAY,
  'class-starter': CLASS_STARTER,
  'exit-ticket': EXIT_TICKET,
  prewriting: PREWRITING,
  'thesis-statement': THESIS_STATEMENT,
  'daily-pages': DAILY_PAGES,
  'ap-history': AP_HISTORY,
  'five-paragraph-essay': FIVE_PARAGRAPH_ESSAY,
  'cer-paragraph': CER_PARAGRAPH,
  'act-writing': ACT_WRITING,
  'welcome-to-yawp': WELCOME_TO_YAWP,
};

const normalize = (title: string) => title.trim().toLowerCase();

/** What Daily Pages is called now. */
export const SHORT_RESPONSE_TITLE = 'Short Response';

/** What C-E-R is called on its landing page (Brian, Nov 24). */
export const CER_PARAGRAPH_TITLE = 'The CER Paragraph';

/**
 * The title at the top of a landing page. A type still titled Daily Pages
 * reads Short Response; a type titled C-E-R or CER Paragraph reads The CER
 * Paragraph.
 * A title a school chose for it, and every other type's title, is shown as
 * it is.
 */
export function landingPageHeading(
  key: LandingPageKey | null,
  title: string
): string {
  const normalized = normalize(title);
  if (key === 'daily-pages' && normalized === 'daily pages') {
    return SHORT_RESPONSE_TITLE;
  }
  if (
    key === 'cer-paragraph' &&
    (normalized === 'c-e-r' ||
      normalized === 'cer paragraph' ||
      normalized === 'the cer paragraph')
  ) {
    return CER_PARAGRAPH_TITLE;
  }
  return title;
}

/**
 * Which landing page an assignment type gets. Matched on the same things the
 * route already keys on: kind and systemKey where a type has them, and the
 * title for the ones that never got either (The Thesis-Driven Essay, the
 * 5-Paragraph Essay, ACT Writing, Welcome to Yawp!, and Class Starter in the
 * paid catalog). C-E-R matches on kind `claim_evidence_reasoning` and on the
 * stock titles. Null keeps the old page.
 */
export function resolveLandingPageKey(type: {
  title: string;
  kind?: string | null;
  systemKey?: string | null;
}): LandingPageKey | null {
  if (type.systemKey === AP_HISTORY_ASSIGNMENT_TYPE_KEY) return 'ap-history';
  switch (type.kind) {
    case 'class_starter':
      return 'class-starter';
    case 'exit_ticket':
      return 'exit-ticket';
    case 'prewriting':
      return 'prewriting';
    case 'thesis_statement':
      return 'thesis-statement';
    case 'daily_pages':
      return 'daily-pages';
    case 'claim_evidence_reasoning':
      return 'cer-paragraph';
    default:
      break;
  }
  if (isThesisDrivenEssayTitle(type.title)) return 'thesis-driven-essay';
  switch (normalize(type.title)) {
    case 'class starter':
      return 'class-starter';
    case 'daily pages':
    case 'short response':
      return 'daily-pages';
    case 'the 5-paragraph essay':
      return 'five-paragraph-essay';
    case 'c-e-r':
    case 'cer paragraph':
    case 'the cer paragraph':
      return 'cer-paragraph';
    case 'act writing section':
      return 'act-writing';
    case 'welcome to yawp!':
      return 'welcome-to-yawp';
    default:
      return null;
  }
}

/**
 * The page a teacher actually gets, given which landing flags are on. The
 * Thesis-Driven Essay has its own flag: it stays on the old page outside demo
 * until its lesson stacks and tutorial videos exist.
 */
export function enabledLandingPageKey(
  key: LandingPageKey | null,
  flags: { v2: boolean; thesisEssay: boolean }
): LandingPageKey | null {
  if (!key || !flags.v2) return null;
  if (key === 'thesis-driven-essay' && !flags.thesisEssay) return null;
  return key;
}

/**
 * Landing copy when `exit-ticket-grading-v2` is on. The type page now uses
 * Brian's short landing instead of AboutExitTicket, so this is the place
 * teachers actually read how scoring works. Keep it short: the Exit Ticket
 * landing is deliberately a couple hundred words.
 */
export const EXIT_TICKET_GRADING_V2_LANDING_LINE =
  "**Grading is optional.** When you turn it on, scores are whole points out of the total you set (default 5), not the old four-band Understanding scale. Leave it ungraded if you just want to see who got it.";

/**
 * The page as a teacher gets it. With the revised exit ticket builder
 * (exit-ticket-grading-v2), exit tickets have no tutor, so the Exit Ticket
 * page says so where it used to say when to turn it on (Brian, Nov 17).
 * When that same flag is on, the grading line also switches from "an easy
 * grade" to whole points — the landing page replaced AboutExitTicket, and
 * that About copy was the only place that said scores are points, not bands.
 */
export function landingPageFor(
  key: LandingPageKey,
  {
    exitTicketNoTutor,
    exitTicketGradingV2 = false,
  }: { exitTicketNoTutor: boolean; exitTicketGradingV2?: boolean }
): LandingPage {
  const page = LANDING_PAGES[key];
  if (key !== 'exit-ticket' || (!exitTicketNoTutor && !exitTicketGradingV2)) {
    return page;
  }
  return {
    ...page,
    sections: page.sections.map((section) =>
      section.id !== 'how-it-works'
        ? section
        : {
            ...section,
            blocks: section.blocks.map((block) => {
              if (
                exitTicketNoTutor &&
                block.type === 'paragraph' &&
                block.text.startsWith('**Tutor off or on?**')
              ) {
                return p(EXIT_TICKET_NO_TUTOR_LINE);
              }
              if (
                exitTicketGradingV2 &&
                block.type === 'paragraph' &&
                block.text.startsWith('**Grading is optional.**')
              ) {
                return p(EXIT_TICKET_GRADING_V2_LANDING_LINE);
              }
              return block;
            }),
          }
    ),
  };
}

const stripMarkup = (text: string) => text.replace(/\*\*|\*/g, '');

/** Everything the page says above the library, without markup. */
export function landingPagePlainText(page: LandingPage): string {
  const blocks = [
    ...page.description,
    ...page.sections.flatMap((section) => [
      p(section.id === 'prompt-library' ? '' : section.heading),
      ...section.blocks,
    ]),
  ];
  return blocks
    .flatMap((block) => {
      if (block.type === 'paragraph') return [block.text];
      if (block.type === 'bullets') return block.items;
      if (block.type === 'download') return [block.label];
      return block.lead ? [block.lead] : [];
    })
    .map(stripMarkup)
    .filter(Boolean)
    .join('\n');
}
