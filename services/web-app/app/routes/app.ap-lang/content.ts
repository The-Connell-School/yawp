/** Copy for the AP Lang homepage (Dec 10, 2026). Oxford comma; no em dashes. */
export const AP_LANG_INTRO = [
  "Practice for all three AP English Language and Composition essays: Synthesis, Rhetorical Analysis, and Argument. Pick the essay and a prompt, and your students work through it one step at a time with the Tutor, the way 5s and 6s are built.",
  "At the end, students can see how their essay would score on the College Board's 6-point rubric, and the Grading Assistant scores it on the same rubric for you. One standard for every student.",
];

export const AP_LANG_ESSAYS: Record<string, { name: string; summary: string; material: string }> = {
  ap_lang_synthesis: {
    name: 'Synthesis',
    summary: 'Students read six sources on an issue, take a position, and support it with at least three of them.',
    material: 'Source packets: public-domain excerpts, charts, and images, read in a column beside the essay.',
  },
  ap_lang_rhetorical_analysis: {
    name: 'Rhetorical Analysis',
    summary: "Students read a speech or document and explain how the writer's choices work on the audience.",
    material: 'Full passages from Lincoln, Roosevelt, Kennedy, Stanton, and Washington, read in a column beside the essay.',
  },
  ap_lang_argument: {
    name: 'Argument',
    summary: 'Students take a position on an idea and support it with evidence from their own reading, studies, and experience.',
    material: 'Exam-style prompts. No sources.',
  },
};

export const AP_LANG_HOW_IT_WORKS = [
  {
    title: 'Choose the essay and a prompt',
    body: 'Each essay is its own assignment with its own Tutor. Pick a prompt from the library below, or write your own.',
  },
  {
    title: 'Students read first',
    body: 'Sources and passages open in a column beside the essay, with tabs, full screen, and highlighting. The Tutor reads the same texts.',
  },
  {
    title: 'They build the essay one step at a time',
    body: 'Thesis and line of reasoning, introduction, body paragraphs, and conclusion, with feedback on each step before moving on.',
  },
  {
    title: 'Score my Essay',
    body: 'The last step scores the whole essay the way an AP reader would: Thesis (0-1), Evidence and Commentary (0-4), and Sophistication (0-1), with the one move that would raise the score most.',
  },
];

export const AP_LANG_TIMED_NOTE =
  'Want exam conditions? Turn the Tutor off. On the exam, students have about 40 minutes for each essay, and the Synthesis essay comes with a 15-minute reading period.';
