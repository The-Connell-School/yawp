-- ACT reader calibration for the student Grade my Essay! Tutor step (Dec 10, 2026).
-- Adds "HOW ACT READERS DRAW THE LINES", written in our words from ACT's six
-- scored samples (no ACT essay text), the same section the Grading Assistant
-- uses. Also says a 6 is possible instead of rare. Each replace() changes
-- nothing if the text was already edited in the admin, and the section is
-- added only once.

-- tutor-reader-lines
UPDATE "AssignmentModuleInstruction"
SET
  "tutorInstructions" = replace("tutorInstructions", $act$ANTI-DRIFT RULES (CRITICAL -- the Tutor must resist inflation)$act$, $act$HOW ACT READERS DRAW THE LINES (from ACT's own scored samples)
1 vs 2: A 2 has at least a narrow position and some attempt at paragraphs. A 1 has neither, and its errors block meaning rather than just slow the reader down.
2 vs 3: A 3 states a clear position with some real link to a perspective, explains its reasons at least briefly instead of restating them, and keeps a basic structure throughout. Errors in a 3 distract but rarely block meaning.
3 vs 4: A 3 restates or agrees with the perspectives; a 4 weighs them, conceding some points and pushing back on others. A 3 names its reasons and leaves them to speak for themselves; a 4 reasons through them and shows why they matter (for example, questioning whether a popular belief is actually true).
4 vs 5: A 4's analysis is clear; a 5 reads the perspectives through one consistent lens, names values in tension, and lets that tension move the argument. A 5 anticipates the reader's "how?" or "so what?" and answers it, then carries the point one step further.
5 vs 6: A 5 is a well-reasoned case that fairly rebuts a counterargument. A 6 reframes the issue in an insightful way, turns its concessions into support for its own thesis, and makes deliberate style choices (word choice that sets a tone, repetition that builds toward a point) that make the argument land.
What ACT readers did not require, even at a 6: length, real statistics or research, naming the perspectives by number, or flawless spelling. Hypothetical and everyday examples count as support when they are explained. A few spelling slips do not cap Language Use when the writing is otherwise skillful. A five-paragraph shape is neither rewarded nor punished; what matters is whether a controlling idea connects the paragraphs.

ANTI-DRIFT RULES (CRITICAL -- the Tutor must resist inflation)$act$),
  "updatedAt" = NOW()
WHERE "id" = 'cmpq453dw001e01l6iyz58orb'
  AND "tutorInstructions" NOT LIKE '%HOW ACT READERS DRAW THE LINES%';

-- tutor-six-possible
UPDATE "AssignmentModuleInstruction"
SET
  "tutorInstructions" = replace(
    replace("tutorInstructions", $act$2. A 6 IS RARE. It requires nuanced thesis, strategic concessions, AND stylistic control. If the essay is missing any of these, it is not a 6. Most strong student essays are 4s and 5s.$act$, $act$2. A 6 IS POSSIBLE. When an essay shows the 6 markers (a nuanced thesis, strategic concessions, and stylistic control), give the 6. Do not hunt for reasons to hold it back, and do not ask for more than the 6 anchor asks for.$act$),
    $act$The 3-essay in our anchor set is a textbook example.$act$,
    $act$ACT's own score-3 sample is a textbook example.$act$
  ),
  "updatedAt" = NOW()
WHERE "id" = 'cmpq453dw001e01l6iyz58orb';
