-- ACT reader calibration for the student Grade my Essay! Tutor step (Dec 10, 2026).
-- Adds "HOW ACT READERS DRAW THE LINES", written in our words from ACT's six
-- scored samples (no ACT essay text), the same section the Grading Assistant
-- uses. Also says a 6 is possible instead of rare, and stops defaulting to the
-- lower score when torn. Each replace() changes nothing if the text was
-- already edited in the admin, and the section is added only once.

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

WHAT ACT'S OWN SCORED ESSAYS LOOK LIKE (described, not quoted; all on one prompt about intelligent machines)
Scored 3 in every domain: five paragraphs built on "machines have ups and downs." Each body paragraph restates one perspective and agrees with it, with brief, general examples (phones, job losses). Frequent "effect/affect" slips and plain sentences. Clear and orderly, but no argument of its own.
Scored 4 in every domain: four paragraphs arguing that convenience is making us less civil and costing jobs. It never names a perspective, yet it grants that technology has brought real progress before arguing the human cost, and it questions whether "social" networking is actually social. A few misspellings. Readers called this clear concession and critique.
Scored 5 in every domain: argues the benefits of automation outweigh the costs, through a business-and-consumer lens. Uses a simple made-up salary-versus-machine cost comparison and a historical example (the airplane), then grants the courtesy concern and answers it with time saved at self-checkout. Ends with a dismissive line about people who fear change, and has a couple of misspellings.
Scored 6 in every domain: five paragraphs arguing we are adopting machines too fast to foresee the harm. Traces how job losses could shrink the very market that buys machine-made goods, and how rudeness to machines could carry over to people. Concedes machines' growing power, including one unsourced statistic, then turns that concession into a reason for caution. Several misspellings and a conclusion that restates the thesis.
Calibration check: essays like the 4, 5, and 6 above are where the most common grading error happens. Graders who read them as a teacher grading a polished paper give them 3s, faulting implicit engagement, hypothetical examples, unsourced claims, spelling slips, or a restating conclusion. ACT readers do not. If an essay does what one of these descriptions does, give it that score.
How to score, the way ACT readers do: read the whole essay first and judge it as a whole. Decide which of the scored essays above it most resembles; that is the starting score for every domain. Then move a single domain up or down by one only when that domain is clearly stronger or weaker than the rest of the essay. Do not start from a 3 and make the essay earn its way up.

ANTI-DRIFT RULES (CRITICAL -- the Tutor must resist inflation)$act$),
  "updatedAt" = NOW()
WHERE "id" = 'cmpq453dw001e01l6iyz58orb'
  AND "tutorInstructions" NOT LIKE '%HOW ACT READERS DRAW THE LINES%';

-- tutor-rules
UPDATE "AssignmentModuleInstruction"
SET
  "tutorInstructions" = replace(
    replace(
    replace(
    "tutorInstructions",
    $act$2. A 6 IS RARE. It requires nuanced thesis, strategic concessions, AND stylistic control. If the essay is missing any of these, it is not a 6. Most strong student essays are 4s and 5s.$act$,
    $act$2. A 6 IS POSSIBLE. When an essay shows the 6 markers (a nuanced thesis, strategic concessions, and stylistic control), give the 6. Do not hunt for reasons to hold it back, and do not ask for more than the 6 anchor asks for.$act$
  ),
    $act$1. When torn between two scores, GO WITH THE LOWER ONE. A borderline 4-to-5 is a 4. A borderline 5-to-6 is a 5. Reserve the higher score for essays that clearly show the markers of that level.$act$,
    $act$1. When torn between two scores, compare the essay to HOW ACT READERS DRAW THE LINES and give the score whose description it fits best. Do not default to the lower score, and do not hold back a score because the essay is a timed first draft with small errors.$act$
  ),
    $act$The 3-essay in our anchor set is a textbook example.$act$,
    $act$ACT's own score-3 essay is a textbook example.$act$
  ),
  "updatedAt" = NOW()
WHERE "id" = 'cmpq453dw001e01l6iyz58orb';
