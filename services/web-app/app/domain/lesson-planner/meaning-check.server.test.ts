import { describe, expect, it } from 'bun:test';
import { MEANING_CHECK_SYSTEM, isLiterature, meaningProblems } from './meaning-check.server';

// The Macbeth day-1 deck of the Nov 24 types test (R28, R29: fail).
const MACBETH = `## Read Act 1, Scene 1 together (12 min)
Read the scene twice.

\`\`\`yawp-slides
{"slides":[{"layout":"big_idea","title":"The witches do not make Macbeth do anything. The question is whether they name what is already in him."},{"layout":"cast","title":"Who is in Act 1","people":[{"name":"Macbeth","note":"Wants recognition — and more"}]}]}
\`\`\``;

const answer = (errors: unknown[]) => JSON.stringify({ errors });

describe('meaningProblems (R28, R29: never tell students what the work means)', () => {
  it('turns each student-facing claim about meaning into a problem for the repair pass', async () => {
    const ask = async () =>
      answer([
        {
          wrong: 'The witches do not make Macbeth do anything. The question is whether they name what is already in him.',
          right: 'Do the witches make Macbeth do anything, or do they name what is already in him?',
          confidence: 'high',
          why: 'A big-idea slide tells students what the play means before they have read it.',
        },
        { wrong: 'Wants recognition — and more', right: 'Thane of Glamis; a general', confidence: 'high', why: 'The cast slide tells students what Macbeth wants.' },
      ]);
    const problems = await meaningProblems(MACBETH, ask);
    expect(problems).toHaveLength(2);
    expect(problems[0]!.words).toContain('The witches do not make Macbeth do anything');
    expect(problems[0]!.right).toContain('?');
    expect(problems[0]!.what).toContain('tells students what the play means');
    expect(problems[0]!.what).toContain("teacher's notes");
    expect(problems[1]!.words).toBe('Wants recognition — and more');
  });

  it('drops what the reader itself is unsure of, says is fine, or cannot be found in the lesson', async () => {
    const ask = async () =>
      answer([
        { wrong: 'Wants recognition — and more', right: 'x', confidence: 'low', why: 'Maybe.' },
        { wrong: 'Read the scene twice.', right: 'x', confidence: 'high', why: 'This is not an error, so ignore it.' },
        { wrong: 'A sentence that is not in the lesson at all.', right: 'x', confidence: 'high', why: 'Tells the theme.' },
      ]);
    expect(await meaningProblems(MACBETH, ask)).toEqual([]);
  });

  it('gives the lesson back unchecked when the reader fails or answers nonsense', async () => {
    expect(await meaningProblems(MACBETH, async () => { throw new Error('timeout'); })).toEqual([]);
    expect(await meaningProblems(MACBETH, async () => 'not json')).toEqual([]);
  });

  it('asks only about the words students see, and says what counts as telling', () => {
    for (const words of ['students see', 'theme', 'wants', 'stands for', 'speaker notes', 'teacher', 'a question', '"wrong"', '"right"']) {
      expect(MEANING_CHECK_SYSTEM).toContain(words);
    }
  });
});

describe('isLiterature: the lessons the meaning check reads', () => {
  it('reads a novel, play, poem or short story lesson; not a skill lesson, a speech, a seminar or a unit map', () => {
    expect(isLiterature(['Build day 1 of a Macbeth unit for 12th grade, 50 minutes: introduce the play and read Act 1, Scene 1 together.'])).toBe(true);
    expect(isLiterature(["Teach a 50-minute close reading of Percy Bysshe Shelley's 'Ozymandias' for 10th grade."])).toBe(true);
    expect(isLiterature(['Teach a 50-minute lesson for 9th grade on using semicolons correctly in their own writing.'])).toBe(false);
    expect(isLiterature(["Teach a 50-minute rhetorical analysis lesson for 11th grade on Lincoln's Gettysburg Address."])).toBe(false);
    expect(isLiterature(['Help me plan tomorrow'])).toBe(false);
  });
});

describe('meaningProblems after the fiction run (Nov 28): fewer false alarms, and none left for the teacher', () => {
  const lesson = `Write: "By the end of the story, Mathilde has paid ten years of her life for a single night. What does Maupassant seem to be saying about desire?" The narrator is cool, precise, and a little merciless. Who is in it: Lennie — Large, powerful, childlike. The witches name what is already in him.`;
  const ask = async () =>
    answer([
      { wrong: 'What does Maupassant seem to be saying about desire?', right: 'x', confidence: 'high', why: 'Tells the theme.' },
      { wrong: 'Mathilde has paid ten years of her life for a single night.', right: 'x', confidence: 'medium', why: 'A plot fact.' },
      { wrong: 'Large, powerful, childlike', right: 'Lennie Small; George\'s friend', confidence: 'high', why: 'The cast slide says what Lennie is like.' },
      { wrong: 'Large, powerful, childlike', right: 'Lennie Small', confidence: 'high', why: 'Same line again.' },
      { wrong: 'The witches name what is already in him.', right: 'Do the witches name what is already in him?', confidence: 'high', why: 'Tells students what the play means.' },
    ]);

  it('keeps only sure finds that are not questions or "seems", each once', async () => {
    const problems = await meaningProblems(lesson, ask);
    expect(problems.map((p) => p.words)).toEqual(['Large, powerful, childlike', 'The witches name what is already in him.']);
  });

  it('leaves no note for the teacher: an unfixed false alarm in "Check before class" does more harm than good', async () => {
    const problems = await meaningProblems(lesson, ask);
    for (const problem of problems) expect(problem.note).toBe('');
  });

  it('tells the reader not to list questions, "seems", or what students have already read', () => {
    expect(MEANING_CHECK_SYSTEM).toContain('never list a question');
    expect(MEANING_CHECK_SYSTEM).toContain('already read');
  });
});

describe('the meaning check finds the steers it missed (B4; Nov 29–30: nothing found in eight lessons)', () => {
  it('reads starters that hold a claim and context slides that say what characters want', () => {
    expect(MEANING_CHECK_SYSTEM).toContain('a sentence starter or stem that already holds a claim');
    expect(MEANING_CHECK_SYSTEM).toContain('The Depression shaped everything these men want');
    expect(MEANING_CHECK_SYSTEM).not.toContain('When in doubt, leave it out');
  });

  it('a starter left open for the claim is kept as a find, though it says "seem"', async () => {
    const lesson = 'Sentence starters: "George and Lennie seem to need each other because…"';
    const problems = await meaningProblems(lesson, async () =>
      JSON.stringify({ errors: [{ wrong: 'George and Lennie seem to need each other because…', right: 'One thing George and Lennie do for each other is…', confidence: 'high', why: 'Hands students the claim.' }] })
    );
    expect(problems).toHaveLength(1);
  });
});
