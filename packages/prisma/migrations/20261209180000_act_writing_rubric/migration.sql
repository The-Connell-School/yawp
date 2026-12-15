SET lock_timeout = '5s';

-- kind
-- Brian (Dec 9, 2026): the ACT Writing Section had no kind and no rubric, so
-- the Grading Assistant fell back to the Thesis-Driven Essay rubric and a
-- percent. Give the production type the kind the app already treats as the
-- ACT type ('act_writing'); with no rubric of its own it now grades with the
-- ACT default in code (four domains, 1-6 each, 2-12 Writing score). Its
-- title, modules, card, and any rubric an admin saves later are untouched.
UPDATE "AssignmentType" AS at
SET
  "kind" = 'act_writing',
  "updatedAt" = NOW()
WHERE at."id" = 'cmpphw7w303lh01l15z0pr6nd'
  AND at."kind" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "AssignmentType" other
    WHERE other."kind" = 'act_writing'
      AND other."id" <> at."id"
  );

-- grade-tutor
-- The student "Grade my Essay!" Tutor reported the overall on 1-6. Report it
-- on 2-12, like the real ACT and like the Grading Assistant now does. Each
-- replace() changes nothing if the text was already edited in the admin.
UPDATE "AssignmentModuleInstruction"
SET
  "tutorInstructions" = replace(
    replace("tutorInstructions", $act$5. OVERALL: 1-6 (the rounded average of the four domain scores)

Round half-numbers up to the nearest whole. The overall is reported as 1-6, NOT as the 2-12 the actual ACT uses (since we're working in 1-6 throughout). The student is told this is calibrated to the ACT's 1-6 domain rubric.$act$, $act$5. OVERALL WRITING SCORE: 2-12, the scale the real ACT reports. Average the four domain scores, double the average, and round to the nearest whole number (round a half up). Example: 4, 4, 3, and 3 average 3.5, which doubles to 7.

Each domain is scored 1-6, the way one ACT reader scores it. On the real test two readers score each domain and their scores are added, which is why the ACT reports 2-12. Our overall lands on that same 2-12 scale, so students can compare it to a real score report.$act$),
    $act$Overall: [score]/6

(This is calibrated to the ACT's 1-6 domain scale. The actual ACT reports a 2-12 overall, which would be roughly double this.)$act$,
    $act$Overall Writing score: [score]/12

(Each domain is scored 1-6, the way one ACT reader scores it. The overall is on the same 2-12 scale as a real ACT Writing score.)$act$
  ),
  "prompt" = replace("prompt", $act$You'll get five scores:
Ideas and Analysis
Development and Support
Organization
Language Use and Conventions
Overall
$act$, $act$You'll get five scores:
Ideas and Analysis (1-6)
Development and Support (1-6)
Organization (1-6)
Language Use and Conventions (1-6)
Overall Writing score (2-12, the same scale as your real ACT score report)
$act$),
  "updatedAt" = NOW()
WHERE "id" = 'cmpq453dw001e01l6iyz58orb';

-- welcome-typo
UPDATE "AssignmentModuleInstruction"
SET
  "prompt" = replace("prompt", $act$thoughful, organized essay  instead$act$, $act$thoughtful, organized essay instead$act$),
  "updatedAt" = NOW()
WHERE "id" = 'cmpq4s0dy001h01l6ry8o5sgo';
