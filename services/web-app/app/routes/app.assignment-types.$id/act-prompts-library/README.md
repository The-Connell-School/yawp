# ACT Writing prompt library

`prompts.json` is the corpus for the ACT Writing Section page. Every prompt is
an original written in the ACT format: a short issue, three perspectives that
disagree in different ways, and the essay task (take a position and weigh it
against at least one other perspective). `actPromptText` in `data.ts` builds
the full text the Assignment Builder receives.

## Why originals

ACT publishes only a few prompts for free (the "Intelligent Machines" sample
and the one in each year's free practice test), and marks them "All rights
reserved." Rather than copy them into a paid product, the library links to
ACT's sample page (`ACT_OFFICIAL_SAMPLE_URL`), where teachers can read the
official prompt and scored essays at each level.

## Adding prompts

Add an entry with the next `ACT-NNN` id and run `data.test.ts`. It checks for
exactly three perspectives, sensible lengths, and no em dashes. Topics should
be ones a high school junior can argue from experience without outside
reading, as on the real test.
