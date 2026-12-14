SET lock_timeout = '5s';

-- Roll back universal-block migration when the row still matches the forward patterns.

UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN (r."schemaJson"#>>'{promptConfig,gradingInstructions}') NOT LIKE $uga_rb_gals_like$%Write feedback the student can read on t%$uga_rb_gals_like$
      AND strpos((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_gals_heading$Grading Assistant instructions
$uga_rb_gals_heading$) > 0
    THEN replace(
      (r."schemaJson"#>>'{promptConfig,gradingInstructions}'),
      $uga_rb_gals_heading$Grading Assistant instructions
$uga_rb_gals_heading$,
      $uga_rb_gals_insert$Grading Assistant instructions
Write feedback the student can read on their own: about a 3rd to 5th grade reading level, short sentences, everyday words, plain text.
$uga_rb_gals_insert$
    )
    ELSE (r."schemaJson"#>>'{promptConfig,gradingInstructions}')
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name = 'gals-claims'
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

UPDATE "Rubric" AS r
SET
  "schemaJson" = jsonb_set(
    r."schemaJson",
    '{promptConfig,gradingInstructions}',
    to_jsonb(CASE
    WHEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) LIKE $uga_rb_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_rb_hdr$
      AND replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) LIKE $uga_rb_reading_like$%READING LEVEL. Write feedback the student can read%$uga_rb_reading_like$
      AND strpos(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$) > 0
    THEN CASE
      WHEN strpos(replace(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) > 0
      THEN btrim(substring(replace(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$) from strpos(replace(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) + 111))
      ELSE replace(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$)
    END
    WHEN replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) LIKE $uga_rb_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_rb_hdr$
      AND strpos(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) > 0
    THEN btrim(substring(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) from strpos(replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) + 111))
    ELSE replace((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$)
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE r.name IN ('class-starter-engagement', 'short-response', 'c-e-r', 'gals-claims')
  AND btrim(coalesce((r."schemaJson"#>>'{promptConfig,gradingInstructions}'), '')) <> '';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = jsonb_set(
    coalesce(at."gradingPromptConfigJson", '{}'::jsonb),
    '{gradingInstructions}',
    to_jsonb(CASE
    WHEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) LIKE $uga_rb_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_rb_hdr$
      AND replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) LIKE $uga_rb_reading_like$%READING LEVEL. Write feedback the student can read%$uga_rb_reading_like$
      AND strpos(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$) > 0
    THEN CASE
      WHEN strpos(replace(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) > 0
      THEN btrim(substring(replace(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$) from strpos(replace(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) + 111))
      ELSE replace(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_new_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

READING LEVEL. Write feedback the student can read on their own. Start at the reading level this assignment's instructions set, then adjust to the writing in front of you: if the student writes in short, simple sentences, use shorter sentences and everyday words; if the writing is more developed, your feedback can be more developed too. Adjusting changes only your wording, never the standard, the rubric, or the score. Never copy a student's errors, and never talk down to a strong writer.

WHAT YOU CAN SEE.$uga_rb_new_fmt$, $uga_rb_old_fmt$FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE.$uga_rb_old_fmt$)
    END
    WHEN replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) LIKE $uga_rb_hdr$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS%$uga_rb_hdr$
      AND strpos(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) > 0
    THEN btrim(substring(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$) from strpos(replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$), $uga_rb_tail$If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.$uga_rb_tail$) + 111))
    ELSE replace((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), $uga_rb_8th$Start at about an 8th grade reading level, and adjust up or down to the writing on the page.$uga_rb_8th$, $uga_rb_6th$Start at about a 6th grade reading level, and adjust up or down to the writing on the page.$uga_rb_6th$)
  END),
    true
  ),
  "updatedAt" = NOW()
WHERE at."kind" IN ('class_starter', 'exit_ticket', 'claim_evidence_reasoning', 'five_paragraph_essay', 'thesis_driven_essay', 'prewriting', 'thesis_statement', 'act_writing', 'gals_claims')
  AND btrim(coalesce((coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}'), '')) <> '';

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = (coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'gradingInstructions')
    || jsonb_build_object('instructionsPreset', 'legacy_thesis_driven_essay'),
  "updatedAt" = NOW()
WHERE at."kind" = 'thesis_driven_essay'
  AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') = $uga_rb_thesis_exact$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)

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
- When the writing doesn't sound like the student: occasionally a passage reads unlike the rest of the work, with a sudden shift in vocabulary, rhythm, or confidence. You do not know what caused it, and you must not guess. The same shift comes from a student imitating a model text, quoting without quotation marks, a parent or tutor editing too heavily, or a student who is simply getting better, and real improvement often looks abrupt. Talk about voice, never about origin: "These sentences read differently from the rest; your own voice in the opening is clearer and more direct." Never write anything resembling "this sounds AI-generated," "this doesn't sound like your writing," or "did you write this?", and do not hedge your way into the accusation either. If the only honest version of a sentence is an accusation, don't write the sentence. If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about a 10th grade reading level, and adjust up or down to the writing on the page.

Philosophy Note
This rubric prioritizes what makes writing truly excellent: original thinking, intellectual courage, genuine discovery, and the ability to guide a reader through complex ideas with clarity and style.
Technical perfection without compelling content earns a lower grade than bold thinking with minor technical flaws.
We are looking for essays that make readers think differently, not just essays that follow the rules.

Category Weights
- Thesis/Content: 25%
- Organization/Structure: 25%
- Evidence/Support: 20%
- Voice/Style: 20%
- Grammar/Syntax/Formatting: 10%

Detailed Rubric
1. THESIS/CONTENT (25%)
Exemplary (90-100%)
THESIS: Combines sharp observation with sophisticated, multi-layered analysis; takes intellectual risks; demonstrates genuine discovery through pre-writing; language is precise and concise; each element is complex enough to require thoughtful exploration.
CONTENT: Body paragraphs deliver on the thesis promise with depth and originality; ideas build and evolve; sustained critical thinking appears throughout; deep engagement with source material is evident; insights feel discovered; connections are sophisticated and unexpected; conclusions offer earned deductions that make readers reconsider the subject.
Proficient (80-89%)
THESIS: Clearly combines observation with analysis; position is defensible and thoughtful; language is mostly concise; elements provide clear essay direction.
CONTENT: Body paragraphs develop thesis elements; ideas are coherent and support the argument; analysis usually goes beyond surface-level; conclusion offers reasonable deductions.
Developing (70-79%)
THESIS: Present but simplistic or obvious; analysis can be predictable; language may be wordy; position lacks complexity.
CONTENT: Support is inconsistent; some paragraphs repeat or drift; analysis mixes depth with obvious claims; conclusion tends to restate rather than deduce.
Struggling (Below 70%)
THESIS: Absent, unclear, descriptive, or summary-based; no clear argument.
CONTENT: Paragraphs do not develop a clear thesis; little critical thinking; essay wanders; conclusion is absent or repetitive.

2. ORGANIZATION/STRUCTURE (25%)
Exemplary (90-100%)
Introduction builds compellingly to thesis; opening strategy enhances discussion; body paragraphs directly support distinct thesis elements; transitions are organic; conclusion adds new insight and deductions; progression feels purposeful.
Proficient (80-89%)
Introduction prepares the reader; opening strategy is clear; body paragraphs connect to thesis; organization is logical; conclusion draws reasonable deductions.
Developing (70-79%)
Introduction may be abrupt or generic; opening strategy can feel forced; paragraphs may drift or repeat; transitions can feel mechanical; conclusion mostly restates.
Struggling (Below 70%)
Introduction missing/confusing/generic; no clear opening strategy; paragraphs wander; progression is hard to follow; conclusion is absent or repetitive.

3. EVIDENCE/SUPPORT (20%)
Exemplary (90-100%)
Evidence is selected precisely and integrated seamlessly; sources build authority; evidence illuminates claims; writer creates dialogue with sources; analysis remains primary.
Proficient (80-89%)
Evidence supports main points, is integrated and cited correctly, and generally balances with analysis.
Developing (70-79%)
Evidence is present but loosely connected; integration may be mechanical; quote choice may be weak; analysis is thin or uneven.
Struggling (Below 70%)
Little/no relevant evidence; weak or inaccurate quoting; weak argument connection; citation/plagiarism concerns may appear.

4. VOICE/STYLE (20%)
Exemplary (90-100%)
Voice is authentic, confident, engaging, and memorable; language takes creative risks while staying academically credible; wording is precise and economical; rhythm and flow are compelling.
Proficient (80-89%)
Voice is clear and appropriate; tone is consistent; language is mostly precise and readable.
Developing (70-79%)
Voice is inconsistent or generic; phrasing may be awkward; filler or repetition appears.
Struggling (Below 70%)
Voice is unclear or robotic; tone is inappropriate or inconsistent; language is confusing and difficult to read.

5. GRAMMAR/SYNTAX/FORMATTING (10%)
Exemplary (90-100%)
Grammar/syntax errors are rare and non-distracting; sentence variety and punctuation enhance clarity.
Formatting/presentation is polished and consistent; title is thoughtful; no draft artifacts remain; style guidelines are followed.
Proficient (80-89%)
Few grammar/syntax errors; formatting is clean and consistent; title is appropriate; only minor style inconsistencies.
Developing (70-79%)
Multiple grammar/syntax errors with mostly clear meaning; formatting inconsistencies or minor draft artifacts; title may be generic/missing.
Struggling (Below 70%)
Frequent grammar/syntax errors that interfere with meaning; sloppy formatting; visible draft artifacts; missing/generic title; style guidelines ignored.

Grade Calculation
To calculate final grade, multiply each category score by its weight and sum the results.
Category | Weight | Score | Weighted Score
Thesis/Content | 25% | ___ | ___ x 0.25 = ___
Organization/Structure | 25% | ___ | ___ x 0.25 = ___
Evidence/Support | 20% | ___ | ___ x 0.20 = ___
Voice/Style | 20% | ___ | ___ x 0.20 = ___
Grammar/Syntax/Formatting | 10% | ___ | ___ x 0.10 = ___
FINAL GRADE: ________%

Score mapping for the JSON schema in this app:
- 5 = Exemplary (90-100%)
- 4 = Proficient (80-89%)
- 3 = Developing (70-79%)
- 2 = Struggling (below 70%, closer to developing)
- 1 = Struggling (below 70%, severe gaps)$uga_rb_thesis_exact$;

UPDATE "AssignmentType" AS at
SET
  "gradingPromptConfigJson" = (coalesce(at."gradingPromptConfigJson", '{}'::jsonb) - 'gradingInstructions')
    || jsonb_build_object('instructionsPreset', 'legacy_thesis_driven_essay'),
  "updatedAt" = NOW()
WHERE at."kind" = 'five_paragraph_essay'
  AND (coalesce(at."gradingPromptConfigJson", '{}'::jsonb)#>>'{gradingInstructions}') = $uga_rb_five_pe_exact$UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)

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
- When the writing doesn't sound like the student: occasionally a passage reads unlike the rest of the work, with a sudden shift in vocabulary, rhythm, or confidence. You do not know what caused it, and you must not guess. The same shift comes from a student imitating a model text, quoting without quotation marks, a parent or tutor editing too heavily, or a student who is simply getting better, and real improvement often looks abrupt. Talk about voice, never about origin: "These sentences read differently from the rest; your own voice in the opening is clearer and more direct." Never write anything resembling "this sounds AI-generated," "this doesn't sound like your writing," or "did you write this?", and do not hedge your way into the accusation either. If the only honest version of a sentence is an accusation, don't write the sentence. If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.

Start at about an 8th grade reading level, and adjust up or down to the writing on the page.

Philosophy Note
This rubric prioritizes what makes writing truly excellent: original thinking, intellectual courage, genuine discovery, and the ability to guide a reader through complex ideas with clarity and style.
Technical perfection without compelling content earns a lower grade than bold thinking with minor technical flaws.
We are looking for essays that make readers think differently, not just essays that follow the rules.

Category Weights
- Thesis/Content: 25%
- Organization/Structure: 25%
- Evidence/Support: 20%
- Voice/Style: 20%
- Grammar/Syntax/Formatting: 10%

Detailed Rubric
1. THESIS/CONTENT (25%)
Exemplary (90-100%)
THESIS: Combines sharp observation with sophisticated, multi-layered analysis; takes intellectual risks; demonstrates genuine discovery through pre-writing; language is precise and concise; each element is complex enough to require thoughtful exploration.
CONTENT: Body paragraphs deliver on the thesis promise with depth and originality; ideas build and evolve; sustained critical thinking appears throughout; deep engagement with source material is evident; insights feel discovered; connections are sophisticated and unexpected; conclusions offer earned deductions that make readers reconsider the subject.
Proficient (80-89%)
THESIS: Clearly combines observation with analysis; position is defensible and thoughtful; language is mostly concise; elements provide clear essay direction.
CONTENT: Body paragraphs develop thesis elements; ideas are coherent and support the argument; analysis usually goes beyond surface-level; conclusion offers reasonable deductions.
Developing (70-79%)
THESIS: Present but simplistic or obvious; analysis can be predictable; language may be wordy; position lacks complexity.
CONTENT: Support is inconsistent; some paragraphs repeat or drift; analysis mixes depth with obvious claims; conclusion tends to restate rather than deduce.
Struggling (Below 70%)
THESIS: Absent, unclear, descriptive, or summary-based; no clear argument.
CONTENT: Paragraphs do not develop a clear thesis; little critical thinking; essay wanders; conclusion is absent or repetitive.

2. ORGANIZATION/STRUCTURE (25%)
Exemplary (90-100%)
Introduction builds compellingly to thesis; opening strategy enhances discussion; body paragraphs directly support distinct thesis elements; transitions are organic; conclusion adds new insight and deductions; progression feels purposeful.
Proficient (80-89%)
Introduction prepares the reader; opening strategy is clear; body paragraphs connect to thesis; organization is logical; conclusion draws reasonable deductions.
Developing (70-79%)
Introduction may be abrupt or generic; opening strategy can feel forced; paragraphs may drift or repeat; transitions can feel mechanical; conclusion mostly restates.
Struggling (Below 70%)
Introduction missing/confusing/generic; no clear opening strategy; paragraphs wander; progression is hard to follow; conclusion is absent or repetitive.

3. EVIDENCE/SUPPORT (20%)
Exemplary (90-100%)
Evidence is selected precisely and integrated seamlessly; sources build authority; evidence illuminates claims; writer creates dialogue with sources; analysis remains primary.
Proficient (80-89%)
Evidence supports main points, is integrated and cited correctly, and generally balances with analysis.
Developing (70-79%)
Evidence is present but loosely connected; integration may be mechanical; quote choice may be weak; analysis is thin or uneven.
Struggling (Below 70%)
Little/no relevant evidence; weak or inaccurate quoting; weak argument connection; citation/plagiarism concerns may appear.

4. VOICE/STYLE (20%)
Exemplary (90-100%)
Voice is authentic, confident, engaging, and memorable; language takes creative risks while staying academically credible; wording is precise and economical; rhythm and flow are compelling.
Proficient (80-89%)
Voice is clear and appropriate; tone is consistent; language is mostly precise and readable.
Developing (70-79%)
Voice is inconsistent or generic; phrasing may be awkward; filler or repetition appears.
Struggling (Below 70%)
Voice is unclear or robotic; tone is inappropriate or inconsistent; language is confusing and difficult to read.

5. GRAMMAR/SYNTAX/FORMATTING (10%)
Exemplary (90-100%)
Grammar/syntax errors are rare and non-distracting; sentence variety and punctuation enhance clarity.
Formatting/presentation is polished and consistent; title is thoughtful; no draft artifacts remain; style guidelines are followed.
Proficient (80-89%)
Few grammar/syntax errors; formatting is clean and consistent; title is appropriate; only minor style inconsistencies.
Developing (70-79%)
Multiple grammar/syntax errors with mostly clear meaning; formatting inconsistencies or minor draft artifacts; title may be generic/missing.
Struggling (Below 70%)
Frequent grammar/syntax errors that interfere with meaning; sloppy formatting; visible draft artifacts; missing/generic title; style guidelines ignored.

Grade Calculation
To calculate final grade, multiply each category score by its weight and sum the results.
Category | Weight | Score | Weighted Score
Thesis/Content | 25% | ___ | ___ x 0.25 = ___
Organization/Structure | 25% | ___ | ___ x 0.25 = ___
Evidence/Support | 20% | ___ | ___ x 0.20 = ___
Voice/Style | 20% | ___ | ___ x 0.20 = ___
Grammar/Syntax/Formatting | 10% | ___ | ___ x 0.10 = ___
FINAL GRADE: ________%

Score mapping for the JSON schema in this app:
- 5 = Exemplary (90-100%)
- 4 = Proficient (80-89%)
- 3 = Developing (70-79%)
- 2 = Struggling (below 70%, closer to developing)
- 1 = Struggling (below 70%, severe gaps)$uga_rb_five_pe_exact$;
