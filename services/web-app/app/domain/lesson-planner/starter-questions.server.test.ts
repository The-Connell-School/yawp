import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { claimStartersIn, readStarterQuestions, starterQuestionsFor, withStarterQuestions } from './starter-questions.server';

const fixture = (name: string) => readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8');
// Of Mice and Men, three-week unit map (Nov 29): most days open on a claim.
const UNIT = fixture('reply-mice-unit-nov-29.md');
// Their Eyes Were Watching God, chapter 2 (Nov 29): every class starter a claim, through two repairs.
const LESSON = fixture('reply-their-eyes-ch-2-nov-29.md');

const unitDays = (reply: string) => JSON.parse(/```yawp-unit\n([\s\S]*?)```/.exec(reply)![1]!).days as Array<{ day: number; starter?: string }>;
const answering = (n: number) => async () => JSON.stringify({ questions: Array.from({ length: n }, (_, i) => `When has something like this happened to you, number ${i + 1}?`) });

describe('class starters asked as open questions, in code (R27; Nov 29 units and Their Eyes)', () => {
  it('finds the claims on a unit map\'s days, and leaves its questions', () => {
    const claims = claimStartersIn(UNIT).map((claim) => claim.text);
    expect(claims).toContain('I am the captain of my destiny. Agree or disagree and explain your rationale.');
    expect(claims).toContain('Loneliness is a kind of poverty.');
    expect(claims.some((claim) => claim.startsWith('Some people are simply lucky'))).toBe(false);
  });

  it('puts each question on its day, and the map still reads', async () => {
    const claims = claimStartersIn(UNIT);
    const found = await starterQuestionsFor(UNIT, answering(claims.length));
    const out = withStarterQuestions(UNIT, found);
    const days = unitDays(out);
    expect(days.find((day) => day.day === 7)!.starter).toBe(`When has something like this happened to you, number ${claims.findIndex((c) => c.text.startsWith('I am the captain')) + 1}?`);
    expect(days.find((day) => day.day === 1)!.starter).toContain('lucky');
    expect(claimStartersIn(out)).toEqual([]);
  });

  it('in a lesson whose every starter is a claim, rewrites the blocks and drops their library ids', async () => {
    const claims = claimStartersIn(LESSON);
    expect(claims.map((claim) => claim.text)).toContain('You can love someone and still not belong with them.');
    const out = withStarterQuestions(LESSON, await starterQuestionsFor(LESSON, answering(claims.length)));
    // Only the old note under "Check before class" still names it: the route checks again after this.
    expect(out.replace(/\*\*Check before class:\*\*[\s\S]*?\n\n/, '')).not.toContain('You can love someone and still not belong with them.');
    expect(out).toContain('"body": "When has something like this happened to you, number 1?"');
    expect(out).not.toContain('id: FW-033');
    expect(out).toContain('kind: class-starter\nWhen has something like this happened to you, number 1?');
    // The old title named the claim, not the question (N7h, Nov 30).
    expect(out).not.toContain('title: Love and belonging');
    expect(claimStartersIn(out)).toEqual([]);
  });

  it('keeps the reply when the answer is not one open question per claim, or the model fails', async () => {
    const claims = claimStartersIn(UNIT);
    expect(readStarterQuestions(JSON.stringify({ questions: ['Too few?'] }), claims)).toBeNull();
    expect(readStarterQuestions(JSON.stringify({ questions: claims.map(() => 'Power corrupts.') }), claims)).toBeNull();
    expect(await starterQuestionsFor(UNIT, async () => { throw new Error('down'); })).toBeNull();
    expect(withStarterQuestions(UNIT, null)).toBe(UNIT);
  });

  it('asks nothing of a lesson with a question among its starters', () => {
    const mixed = '```yawp-daily-pages\nkind: class-starter\nPower corrupts.\n```\n\n```yawp-daily-pages\nkind: class-starter\nWhen has power changed someone you know?\n```';
    expect(claimStartersIn(mixed)).toEqual([]);
  });
});
