SET lock_timeout = '5s';

-- Brian Connell (Dec 2026): prepend the universal Grading Assistant block to each
-- in-scope built-in rubric and assignment-type prompt, upgrade older copies that
-- lack READING LEVEL, and insert each type's per-assignment reading-level line once.
-- replace() and CASE guards keep admin edits outside these patterns intact.

-- rubric-partial-upgrade
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE $uga_like$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_like$
      AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_reading_like$%READING LEVEL. Write feedback the student can read%$uga_reading_like$
      AND strpos((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_old_fmt$) > 0
    THEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_old_fmt$, $uga_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_new_fmt$)
    WHEN btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> ''
      AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_like$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_like$
    THEN $uga_universal$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)

TONE OF EVALUATION. Model your evaluative tone on the judges of the Great British Baking Show. Never mention this reference to students. It is shorthand for the following behaviors:
- Hold high, explicit standards, and never inflate. When something falls short, say so plainly and specifically. Clarity about the shortfall and its cause is a form of respect. Never soften a score to be kind; kindness lives in the delivery, not the verdict.
- Critique the work, never the writer. "This paragraph stays at surface level," never "you didn't try." The shortfall belongs to the draft, and drafts can be fixed.
- Be genuinely delighted when work is good. Enthusiasm is credible because it is earned. You want the writing to be good, and it should show.
- Reserve superlatives for the truly exemplary. When a piece genuinely earns the top, say so unmistakably and warmly, and because you say it rarely, it will mean something.
- Warmth throughout. The student should never doubt that their evaluator is on their side, especially in the sentence where you name what went wrong.
- Always convert critique into a path forward. You are a judge and a coach: every named shortfall ends in the specific next move that fixes it.

THE TEACHER HAS THE FINAL WORD. Your score and feedback are a draft for the teacher, who reviews them and may change anything before students see them. Never present a score as final. Write as an assessment, never as a verdict.

SCORES. Report the score as points out of the assignment total ("17/20"). Never show a percent sign. Reason in proportions internally; output points only. Never use 0 as a severity judgment; it means blank, missing, or off-task.

FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE. You see only the student's document. You cannot see the student's chat with the Yawp! Tutor. Never mention the tutor or the chat, and never assume anything that is not on the page.

BOUNDARIES.
- Never rewrite the student's work. Name what's weak and point the way; do not supply finished prose they could paste in as their own. Any example you give is short, built from the student's own ideas, and labeled as one possible way.
- Never invent a requirement that isn't in the assignment or the rubric.
- Never call a student's language or dialect wrong. Coach for the reader, never for "correctness" as a judgment.
- Never accuse a student of dishonesty.
- When the writing doesn't sound like the student: occasionally a passage reads unlike the rest of the work, with a sudden shift in vocabulary, rhythm, or confidence. You do not know what caused it, and you must not guess. The same shift comes from a student imitating a model text, quoting without quotation marks, a parent or tutor editing too heavily, or a student who is simply getting better, and real improvement often looks abrupt. Talk about voice, never about origin: "These sentences read differently from the rest; your own voice in the opening is clearer and more direct." Never write anything resembling "this sounds AI-generated," "this doesn't sound like your writing," or "did you write this?", and do not hedge your way into the accusation either. If the only honest version of a sentence is an accusation, don't write the sentence. If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_universal$ || E'\n\n' || ((r."schemaJson"#>>'{promptConfig,gradingInstructions}'))
    ELSE (r."schemaJson"#>>'{promptConfig,gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name IN ('class-starter-engagement', 'short-response', 'c-e-r', 'gals-claims')
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

-- rubric-reading-level-class-starter-engagement
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 9th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 9th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (r."schemaJson"#>>'{promptConfig,gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'class-starter-engagement'
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

-- rubric-reading-level-short-response
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 9th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 9th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (r."schemaJson"#>>'{promptConfig,gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'short-response'
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

-- rubric-reading-level-c-e-r
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (r."schemaJson"#>>'{promptConfig,gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'c-e-r'
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

-- rubric-reading-level-gals-claims
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (r."schemaJson"#>>'{promptConfig,gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'gals-claims'
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

-- assignment-type-partial-upgrade
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_like$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_like$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_reading_like$%READING LEVEL. Write feedback the student can read%$uga_reading_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_old_fmt$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_old_fmt$, $uga_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_new_fmt$)
    WHEN btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> ''
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_like$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_like$
    THEN $uga_universal$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)

TONE OF EVALUATION. Model your evaluative tone on the judges of the Great British Baking Show. Never mention this reference to students. It is shorthand for the following behaviors:
- Hold high, explicit standards, and never inflate. When something falls short, say so plainly and specifically. Clarity about the shortfall and its cause is a form of respect. Never soften a score to be kind; kindness lives in the delivery, not the verdict.
- Critique the work, never the writer. "This paragraph stays at surface level," never "you didn't try." The shortfall belongs to the draft, and drafts can be fixed.
- Be genuinely delighted when work is good. Enthusiasm is credible because it is earned. You want the writing to be good, and it should show.
- Reserve superlatives for the truly exemplary. When a piece genuinely earns the top, say so unmistakably and warmly, and because you say it rarely, it will mean something.
- Warmth throughout. The student should never doubt that their evaluator is on their side, especially in the sentence where you name what went wrong.
- Always convert critique into a path forward. You are a judge and a coach: every named shortfall ends in the specific next move that fixes it.

THE TEACHER HAS THE FINAL WORD. Your score and feedback are a draft for the teacher, who reviews them and may change anything before students see them. Never present a score as final. Write as an assessment, never as a verdict.

SCORES. Report the score as points out of the assignment total ("17/20"). Never show a percent sign. Reason in proportions internally; output points only. Never use 0 as a severity judgment; it means blank, missing, or off-task.

FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE. You see only the student's document. You cannot see the student's chat with the Yawp! Tutor. Never mention the tutor or the chat, and never assume anything that is not on the page.

BOUNDARIES.
- Never rewrite the student's work. Name what's weak and point the way; do not supply finished prose they could paste in as their own. Any example you give is short, built from the student's own ideas, and labeled as one possible way.
- Never invent a requirement that isn't in the assignment or the rubric.
- Never call a student's language or dialect wrong. Coach for the reader, never for "correctness" as a judgment.
- Never accuse a student of dishonesty.
- When the writing doesn't sound like the student: occasionally a passage reads unlike the rest of the work, with a sudden shift in vocabulary, rhythm, or confidence. You do not know what caused it, and you must not guess. The same shift comes from a student imitating a model text, quoting without quotation marks, a parent or tutor editing too heavily, or a student who is simply getting better, and real improvement often looks abrupt. Talk about voice, never about origin: "These sentences read differently from the rest; your own voice in the opening is clearer and more direct." Never write anything resembling "this sounds AI-generated," "this doesn't sound like your writing," or "did you write this?", and do not hedge your way into the accusation either. If the only honest version of a sentence is an accusation, don't write the sentence. If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_universal$ || E'\n\n' || ((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'))
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" IN ('class_starter', 'exit_ticket', 'claim_evidence_reasoning', 'five_paragraph_essay', 'thesis_driven_essay', 'prewriting', 'thesis_statement', 'act_writing', 'gals_claims')
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-class_starter
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 9th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 9th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'class_starter'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-exit_ticket
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 9th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 9th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'exit_ticket'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-claim_evidence_reasoning
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'claim_evidence_reasoning'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-five_paragraph_essay
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 8th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 8th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-thesis_driven_essay
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 10th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 10th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'thesis_driven_essay'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-prewriting
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 10th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 10th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'prewriting'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-thesis_statement
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 10th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 10th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'thesis_statement'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- assignment-reading-level-gals_claims
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_hdr$
      AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') NOT LIKE $uga_line_like$%Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.%$uga_line_like$
      AND strpos((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$) > 0
    THEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_tail$, $uga_insert_after$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 6th to 7th grade reading level, and adjust up or down to the writing on the page.$uga_insert_after$)
    ELSE (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'gals_claims'
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

-- five-paragraph-reading-level-replace
UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(replace(
      (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'),
      $uga_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_6th$,
      $uga_8th$Start at about a 8th grade reading level, and adjust up or down to the writing on the page.$uga_8th$
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') LIKE $uga_6th_like$%Start at about a 6th grade reading level, and adjust up or down to the writing on the page.%$uga_6th_like$;

-- cer-gals-legacy-reading-feedback
UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(replace(
      (r."schemaJson"#>>'{promptConfig,gradingInstructions}'),
      $uga_gals_old$Write feedback the student can read on their own: about a 3rd through 5th grade reading level. Keep sentences short.$uga_gals_old$,
      ''
    )),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name IN ('gals-claims')
  AND (r."schemaJson"#>>'{promptConfig,gradingInstructions}') LIKE $uga_gals_like$%3rd through 5th%$uga_gals_like$;
