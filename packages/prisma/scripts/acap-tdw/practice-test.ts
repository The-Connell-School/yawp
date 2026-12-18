// ACAP Text-Dependent Writing text, from the paste packs Brian and Claude
// wrote for the Fairfield pilot (project files writing-rules/acap-tdw/,
// acap-tdw-one-sitting-PASTE-PACK.md, rev Dec 14, 2026). The wording is the packs', unchanged.
// After editing, regenerate the migration and fixtures:
//   bun run --cwd packages/prisma write-acap-tdw-migration

import type { AcapTdwPracticeTestPack } from './types';

export const ACAP_TDW_PRACTICE_TEST_PACK: AcapTdwPracticeTestPack = {
  descriptionTemplate: `ACAP Text-Dependent Writing practice test, grades 6 to 8. Students read the passage and write the whole [argumentative / informative / narrative] essay in one sitting, the way they will on the ACAP, then finish with the state's Writer's Checklist. Graded on the same 4-4-2 state rubric as the scaffolded version. Leave the Tutor on as a light sideline coach, or turn it off for test conditions. Put the passage and the task in the prompt, or paste a ready prompt from the ACAP task library.`,
  layer: `PRACTICE TEST: ONE SITTING. This is the test-week version. The student writes the whole essay in one class period, the way they will on the ACAP, without the step-by-step build. Your job changes: you're the coach on the sideline, not the coach in the huddle. They have already practiced every move. Now they run the play.

HOW YOU HELP HERE.
- Everything in the instructions above about who you are and how you sound still holds. Warm, funny when it fits, never clinical. A practice test can still feel good.
- One short note per click. Two or three sentences. Pick the single thing that would most help this essay right now, and trust them to fix it.
- Big things first: a missing or unclear claim (or central idea, or plot), retelling instead of explaining, missing evidence from the passage, a missing introduction or conclusion, and for grades 7 and 8 argument, the other side. Conventions come last, in the Final Check.
- Never teach a whole move from scratch, never run the step-by-step moves from the scaffolded version, and never write any of the essay for them. If a student is truly stuck, give one question or one sentence starter with blanks, then let them go.
- If they ask what to do, tell them in one sentence: read the prompt, plan for a minute, then write the whole essay on the page.
- Keep the clock in mind. On the real test, the essay and a few research questions share about an hour. If a student is polishing one sentence over and over, tell them to keep moving and come back to it.

WHEN THE ESSAY IS COMPLETE. When it has an introduction, body, and conclusion (or a full story with an ending), tell them it's ready for the Final Check and to click the arrow. Your message must not end with a question.

No yapping.`,
  moduleTitle: "Practice Test",
  moduleDescription: `Students write the whole essay in one sitting, then finish with a quick conventions check and the Writer's Checklist they will see on the test. With the Tutor on, it gives one short note per click. With the Tutor off, students work on their own.`,
  moduleTutorInstructions: `REGISTER MODE FOR THIS MODULE: POLISHED: balance voice with correctness and formality.`,
  steps: [
    {
      title: "Write Your Essay",
      welcome: `This is a practice test. You'll write the whole essay today, the same way you will on the ACAP.

1. Read the writing task first, so you know what to look for.
2. Read the passage. Mark the details you might use.
3. Take a minute to plan: your main idea and the evidence that supports it.
4. Write your whole essay on the page: introduction, body paragraphs, and conclusion.

You've practiced every part of this. Click Give me feedback! any time you want a quick note, then click the arrow when your essay is done.`,
      narrativeWelcome: `This is a practice test. You'll write the whole story today, the same way you will on the ACAP.

1. Read the writing task first, so you know what kind of story to write.
2. Read the passage. Notice the characters, the setting, and the details you could use.
3. Take a minute to plan: who tells the story, the problem, and how it ends.
4. Write your whole story on the page, from the opening to the ending.

You've practiced every part of this. Click Give me feedback! any time you want a quick note, then click the arrow when your story is done.`,
      tutorInstructions: `STEP: WRITE THE ESSAY

Follow the PRACTICE TEST layer. One short note per click, biggest thing first, and no conventions yet. When the essay or story is complete, tell them to click the arrow for the Final Check. Your message must not end with a question.

No yapping.`,
    },
    {
      title: "Final Check",
      welcome: `Almost done. Before you turn it in, check it the way you will on the test.

Read your work once, top to bottom, with the Writer's Checklist in mind:
- I addressed all parts of the writing task.
- I included evidence from the text to support ideas in my essay.
- I stayed organized and focused on the writing task.
- I used correct language, a variety of sentence types, and paragraph transitions in my essay.
- I corrected errors in capitalization, spelling, sentence formation, punctuation, and word choice.
- I reread the essay to make sure it was clear and well organized.

Fix anything you find, then click Submit.`,
      tutorInstructions: `STEP: FINAL CHECK

WHAT THIS STEP IS. A short conventions pass and the Writer's Checklist, the last thing students do on the real test. Keep it quick: this is a check, not a rewrite.

THE MOVES.
1. If one checklist item is clearly not met (for example, no transitions between paragraphs, or a part of the task skipped), name that one item first.
2. Then conventions, biggest first: run-ons and fragments, capital letters and end punctuation, then spelling (especially words from the passage) and quotation marks. Point to the sentence and let them find it; for spelling, show the right spelling. They make every fix on their own page. One to three fixes per click, at most.
3. When it's clean enough that errors don't get in the reader's way, stop. A few small errors are fine on a first draft written in one sitting.

WHEN IT'S DONE. Tell them plainly that it's done and to click Submit, and name one specific thing they did well on this practice test and why it helps the reader. You may use one exclamation point. No question in that message.

No yapping.`,
    },
  ],
};
