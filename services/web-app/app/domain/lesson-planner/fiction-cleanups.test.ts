import { describe, expect, it } from 'bun:test';
import { claimStarterProblems, withCastRelationsOnly, withQuestionStarters } from './fiction-cleanups';

const starter = (id: string, title: string, text: string) => `\`\`\`yawp-daily-pages\nkind: class-starter\nid: ${id}\ntitle: ${title}\n${text}\n\`\`\``;
const deck = (slides: unknown[]) => `\`\`\`yawp-slides\n${JSON.stringify({ title: 'Lesson', slides }, null, 2)}\n\`\`\``;

// Of Mice and Men day 1 (Nov 28 retest): a claim and a question offered together.
const CLAIM = 'We need other people more than we like to admit.';
const QUESTION = "Some people are simply lucky and others aren't. How much does luck shape a life?";
const lesson = (starters: string, slideBody = CLAIM) => `# Into the Valley

## Class starter (5 min) {type: class_starter}

Pick one of these.

${starters}

## Read (15 min)
Read.

${deck([{ layout: 'write', title: 'Before we begin', body: slideBody, minutes: 5 }])}`;

describe('withQuestionStarters (R27: a literature lesson opens on the topic as a question)', () => {
  it('drops a claim starter when a question is offered beside it, and the slide shows the question', () => {
    const out = withQuestionStarters(lesson(`${starter('FW-031', 'What we need from each other', CLAIM)}\n\n${starter('FW-009', 'How much does luck shape a life?', QUESTION)}`));
    expect(out).not.toContain('FW-031');
    expect(out).not.toContain(CLAIM);
    expect(out).toContain('FW-009');
    expect(out).toContain(`"body": "${QUESTION.replace(/'/g, "'")}"`);
  });

  it('changes nothing when every starter is already a question, or when there is no question to keep', () => {
    const asks = lesson(starter('FW-009', 'Luck', QUESTION), QUESTION);
    expect(withQuestionStarters(asks)).toBe(asks);
    const claims = lesson(starter('FW-031', 'Need', CLAIM));
    expect(withQuestionStarters(claims)).toBe(claims);
  });
});

describe('withQuestionStarters keeps the count it offers true (Nov 29: "Pick one of the three prompts below" over one)', () => {
  it('says "Use the prompt" when one is left, and "one of the two" when two are', () => {
    const three = (a: string, b: string, c: string) =>
      lesson(`${starter('FW-1', 'A', a)}\n\n${starter('FW-2', 'B', b)}\n\n${starter('FW-3', 'C', c)}`).replace('Pick one of these.', 'Pick one of the three prompts below.');
    expect(withQuestionStarters(three(CLAIM, 'Power corrupts.', QUESTION))).toContain('Use the prompt below.');
    expect(withQuestionStarters(three(CLAIM, 'When have you needed help you did not ask for?', QUESTION))).toContain('Pick one of the two prompts below.');
  });
});

describe('the count after claims go, in the words the planner used (Nov 30)', () => {
  const three = (lead: string, b: string) =>
    lesson(`${starter('FW-1', 'A', CLAIM)}\n\n${starter('FW-2', 'B', b)}\n\n${starter('FW-3', 'C', QUESTION)}`).replace('Pick one of these.', lead);
  it('"whichever of the three prompts" over one reads as "the prompt"', () => {
    expect(withQuestionStarters(three('Use whichever of the three prompts you chose.', 'Power corrupts.'))).toContain('Use the prompt you chose.');
  });
  it('"Pick one of the three below:" over two says two', () => {
    expect(withQuestionStarters(three('Pick one of the three below:', 'When have you needed help you did not ask for?'))).toContain('Pick one of the two below:');
  });
  it('a claim with a yes-or-no tail is a claim', () => {
    const tail = lesson(`${starter('FW-1', 'A', "Once you cross a line, the next line gets easier to cross. Do you think that's true?")}\n\n${starter('FW-3', 'C', QUESTION)}`);
    expect(withQuestionStarters(tail)).not.toContain('Once you cross a line');
  });
});

describe('what counts as a claim: the starter\'s first sentence (R27\'s own example, "Power corrupts. Agree or disagree?")', () => {
  const kept = (text: string) => claimStarterProblems(lesson(starter('X-1', 'x', text), text)).length === 0;
  it('a starter that opens on a question, or an open prompt, is not a claim', () => {
    expect(kept('Is free will real? Agree or disagree and explain your reasoning.')).toBe(true);
    expect(kept('Describe a time you wanted something so badly you could picture it.')).toBe(true);
    expect(kept('Think of a promise you broke. What did it cost?')).toBe(true);
  });
  it('a starter that opens on a statement is a claim, even when it ends on "?"', () => {
    expect(kept('Power corrupts. Agree or disagree?')).toBe(false);
    expect(kept('You can love someone and still not belong with them.')).toBe(false);
  });
});

describe('claimStarterProblems: every starter a claim, so the repair pass writes a question', () => {
  it('finds the claim starter and asks for a question on its topic, with no library id', () => {
    const problems = claimStarterProblems(lesson(starter('FW-031', 'What we need from each other', CLAIM)));
    expect(problems).toHaveLength(1);
    expect(problems[0]!.words).toBe(CLAIM);
    expect(problems[0]!.what).toContain('open question');
    expect(problems[0]!.what).toContain('id');
  });
  it('leaves a question alone', () => {
    expect(claimStarterProblems(lesson(starter('FW-009', 'Luck', QUESTION), QUESTION))).toEqual([]);
  });
});

describe('withCastRelationsOnly (L1: a cast slide gives names and relationships, never what they are like)', () => {
  const cast = (items: unknown[]) => `# Lesson\n\n${deck([{ layout: 'diagram', title: 'The two men', diagram: { kind: 'cast', items } }])}`;
  it('puts the relationship in place of a list of traits (Of Mice and Men; The Outsiders)', () => {
    const out = withCastRelationsOnly(
      cast([
        { label: 'George Milton', text: 'Small, quick, sharp-faced', note: "Lennie's companion and caretaker" },
        { label: 'Lennie Small', text: 'Large, slow, enormously strong', note: "George's companion" },
      ])
    );
    expect(out).not.toContain('sharp-faced');
    expect(out).not.toContain('enormously strong');
    expect(out).toContain('"text": "Lennie\'s companion and caretaker"');
    expect(out).toContain('"text": "George\'s companion"');
  });
  it('keeps a cast card that already gives a relationship', () => {
    const fine = cast([{ label: 'Mathilde Loisel', text: 'Wife of a government clerk', note: 'The main character' }]);
    expect(withCastRelationsOnly(fine)).toBe(fine);
  });
});
