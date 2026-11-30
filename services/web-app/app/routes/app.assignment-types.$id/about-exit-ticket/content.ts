// The teacher-facing explanation of exit tickets: what the type is for, the
// two shapes it comes in, what telling us about the lesson buys, how a
// response is scored, and what separates a ticket worth reading from one that
// is not.
//
// Split out of the component for the same reason the Daily Pages copy is: the
// claims here about scoring have to be checkable against the bands the grader
// is actually given, and copy that describes the assistant and then drifts
// from what the assistant does is worse than no copy at all. See the parity
// test in `content.test.ts`.

export const ABOUT_HEADING = 'About exit tickets';

export const ABOUT_LEDE =
  'An exit ticket is the last five minutes of a lesson. It is not a quiz and not a journal — it is how you find out whether today actually landed, while there is still time to do something about it. Students write: there is nothing to pick from and no answer key, because the point is what they say in their own words.';

export const TWO_WAYS_HEADING = 'Two ways to write one';

export const TWO_WAYS_INTRO =
  'You never write the prompt yourself. Hit New → Assignment, answer the form, and the prompt students see is composed for you.';

export const TWO_WAYS: { mode: string; detail: string }[] = [
  {
    mode: 'Basic',
    detail:
      'One click. Every student gets the same standard question: what did you learn today, in your own words. Good when you want to hear what stuck without steering them toward it.',
  },
  {
    mode: 'Specific',
    detail:
      'You name what you are checking for, and the topic it applies to. Good when the lesson had one idea you need evidence of.',
  },
];

/** Precedes the focus list, which the page reads off the form's own options. */
export const FOCUS_INTRO =
  'A specific ticket asks you to choose what kind of understanding you want to see:';

export const DESIRED_RESPONSE_LEAD =
  'It also asks whether there is a desired response, and you have to answer.';

export const DESIRED_RESPONSE_DETAIL =
  'Some things you check for have a right answer and some do not, and nothing about a topic tells us which. Say there is one and a response that contradicts it is marked wrong, plainly. Say there is not and the response is judged on its reasoning and what it is anchored to, never on whether it landed where you would have — so a student is not told they are wrong for a defensible answer you did not expect. There is no default on the form because the wrong guess is not a neutral one.';

export const TELL_US_HEADING =
  'The more you tell us, the more targeted it gets';

export const TELL_US_INTRO =
  'When you make an exit ticket you can add notes about the lesson: the main points, what a response absolutely should mention, and the mix-up you expect. Students never see any of it. It is there so the responses can be read against what you actually taught.';

export const TELL_US_BLANK_IS_A_CHOICE =
  'Leaving it blank is a real choice, not a mistake. A vague exit ticket is open-ended, and open-ended tickets catch the thing you did not think to ask about — which is sometimes exactly what you need. But nothing can be measured against a target that was never named. Tell us what mattered and you will get back a much sharper read on who has it and who does not.';

export const TELL_US_BASIC_NO_NOTES_LEAD =
  'A basic ticket with no notes is the hardest one to read well.';

export const TELL_US_BASIC_NO_NOTES_DETAIL =
  'Nothing names the lesson, so responses can only be judged on whether the student explained something with substance — not on whether they got the thing you were actually teaching. That is a genuine tool: it is the most honest way to find out what students think the lesson was about, and it is worth using deliberately for exactly that. Just reach for it on purpose rather than by default. If you want to know whether a particular idea landed, add the notes or make the ticket specific.';

export const SCORING_HEADING = 'How they are scored';

export const SCORING_INTRO =
  'Every response is scored, on the one question of how much of the idea the student can explain. What you choose when you make the ticket is whether that score counts.';

export const SCORING_MODES: { label: string; detail: string }[] = [
  {
    label: 'Feedback and understanding only',
    detail:
      'Keeps it out of the gradebook — you still see the score and who understood it, and a student loses nothing by admitting what they missed.',
  },
  {
    label: 'For points',
    detail: 'Records the same score as a grade.',
  },
];

export const SCORING_SCALE_NOTE =
  'That is the whole scale, and it is the same text the grader is given. Two lines in it are deliberate rather than accidental: “idk” earns a zero instead of a low score, and a bare correct answer handed in without the reasoning the ticket asked for stays under half credit, because the answer was never the thing being checked.';

export const GOOD_TICKET_HEADING = 'What makes a good exit ticket';

export const WHAT_MAKES_A_GOOD_ONE: { title: string; detail: string }[] = [
  {
    title: 'Ask for one thing',
    detail:
      'An exit ticket that asks three questions gets three shallow answers. Pick the single idea the lesson turned on.',
  },
  {
    title: 'Ask them to explain, not to recall',
    detail:
      '“Define dramatic irony” tells you who remembered a sentence. “Explain why the porter scene is funnier if you know what is upstairs” tells you who understood.',
  },
  {
    title: 'Make honesty worth it',
    detail:
      'A student who writes “I thought I had this, but I cannot explain the second step” has given you the most useful ticket in the pile. Say out loud that this is what you want.',
  },
  {
    title: 'Read them before you plan tomorrow',
    detail:
      'The whole value is the timing. An exit ticket read on Friday is a record; read tonight, it changes Tuesday.',
  },
];

export const TUTOR_HEADING = 'Why the tutor starts off, and when to turn it on';

export const TUTOR_NOTE =
  'The tutor is switched off by default here. An exit ticket is asking what a student understands on their own, and a tutor in the document would answer the question for them. Every other assignment type starts with it on; this one does not.';

export const TUTOR_WHY_ON_LEAD =
  'There are lessons where you should turn it on.';

export const TUTOR_WHY_ON =
  'A blank box and four minutes gets you a sentence and a full stop from students who would have told you plenty if anybody had asked them one more question. That is not them having nothing to say — it is them not knowing that “say more” was an option. Turn the tutor on when the thing you are worried about is silence rather than help: a class that is new to writing for a check, a group that habitually hands in six words, or a ticket asking students to explain reasoning they can do out loud but have never had to put on a page.';

export const TUTOR_BEHAVIOUR_LEAD = 'What it does when it is on:';

export const TUTOR_BEHAVIOUR: string[] = [
  'Asks rather than answers. It will not give the explanation the ticket is checking for, and it will not write a sentence for a student to keep.',
  'Pulls for elaboration. “You said the light means hope — what in the chapter made you think so?” is the move, and it is the one most students never make on their own.',
  'Nudges toward the part they skipped. If a response names a thing without explaining it, the tutor asks about the explanation rather than accepting the name.',
  'Stops when the student is going. It is there to get them off the blank page, not to accompany every sentence.',
];

export const TUTOR_TRADE =
  'The honest trade: what comes back is what the student could reach when prompted, not what they could reach alone, and the score means that too. On a ticket where the point is to find out who has it unaided — a check before a test, a read on what actually landed today — leave it off. On a ticket where the point is to get thinking onto the page at all, the prompted answer is worth far more than the silence it replaces.';

/**
 * The same sections, worded for the quick builder: reflection or check first,
 * and grading that is optional for both but asks what it is graded on when it
 * is turned on. Only the parts that describe the form differ; the pedagogy,
 * the scale and the tutor copy are shared.
 */
/**
 * Teacher-facing copy when `exit-ticket-grading-v2` is on: the simplified
 * builder and Reflection / Check Grading Assistants (whole points, not bands).
 */
export const GRADING_V2_ABOUT_COPY = {
  twoWaysIntro:
    'Hit New → Assignment, pick Reflection or Check for understanding, and edit the Prompt box until it says exactly what students will see.',
  twoWays: [
    {
      mode: 'Reflection',
      detail:
        'What I learned, Most interesting, or Write your own. Graded reflections earn full credit for any honest answer (partial credit only when you set a minimum length).',
    },
    {
      mode: 'Check for understanding',
      detail:
        'Explain a concept, Understand a text or source, or Write your own. Say whether there is a single correct answer; grading follows the answer or notes you enter.',
    },
  ],
  reflectionIntro: 'A reflection starts from one of:',
  focusIntro: 'A check starts from one of:',
  desiredResponseLead:
    'A check asks whether there is a single correct answer.',
  desiredResponseDetail:
    'Yes means the Grading Assistant matches one answer (with the rules in Part B). No means it judges content and reasoning against your notes, or against the question when you leave notes blank.',
  scoringIntro:
    'Every response gets feedback from the Reflection or Check Grading Assistant. What you choose is whether that score counts in the gradebook.',
  scoringModes: [
    {
      label: 'Ungraded (the default)',
      detail:
        'Keeps it out of the gradebook. Students still get a comment, and you still see who engaged.',
    },
    {
      label: 'Graded',
      detail:
        'Scores are whole points out of the total you set (default 5). Reflections are all-or-nothing unless you set a minimum length. Checks with one correct answer use full, half (for hedges), or zero credit.',
    },
  ],
  scoringScaleIntro:
    'Scores are points, not the old four-band Understanding scale. Existing tickets graded before the flag flipped keep their stored scores; new grading uses the assistants below.',
  scoringScale: [
    {
      label: 'Reflection',
      text: 'Full credit for honest engagement (partial only by minimum length). Zero for blank, placeholders, or topic-name-only replies.',
    },
    {
      label: 'Check, single answer',
      text: 'Full for the correct answer, half for hedging between answers, zero for a miss.',
    },
    {
      label: 'Check, open',
      text: 'Any whole number from zero through the point total, based on accuracy and reasoning.',
    },
  ],
  lessonNotesNote:
    'The simplified builder does not collect lesson notes; grading uses the prompt and the correct-answer or strong-answer box you fill in.',
} as const;

export const QUICK_BUILDER_COPY = {
  twoWaysIntro:
    'You never write the prompt from scratch. Hit New → Assignment, pick a reflection or a check, and the prompt students see is composed for you.',
  twoWays: [
    {
      mode: 'Reflection',
      detail:
        'The quick default: nothing to fill in but a title. Students say how the lesson landed — what they learned, what they found most interesting, or what they are still wondering — or answer a question you write yourself. There is no answer to get wrong.',
    },
    {
      mode: 'Check for understanding',
      detail:
        'You name what you are checking for and the topic it applies to. Good when the lesson had one idea you need evidence of.',
    },
  ],
  reflectionIntro: 'A reflection asks one of:',
  focusIntro:
    'A check asks you to choose what kind of understanding you want to see:',
  desiredResponseLead:
    'It also asks whether there is a correct answer, and you have to answer.',
  basicNoNotesLead:
    'A default reflection with no notes is the hardest one to read well.',
  scoringIntro:
    'Every response is read and given feedback, on the one question of how much of the idea the student can explain. Grading is optional for both kinds; turning it on asks what the grade is judged against.',
  scoringModes: [
    {
      label: 'Ungraded (the default)',
      detail:
        'Keeps it out of the gradebook — you still see the score and who understood it, and a student loses nothing by admitting what they missed.',
    },
    {
      label: 'Graded',
      detail:
        'Asks how many points it is worth, then what it is judged on: a reflection for completion or for quality against the main points or a minimum length, a check against the correct answer — or, when there is no single right answer, against what you say to assess. Always read in bands, never steps.',
    },
  ],
} as const;
