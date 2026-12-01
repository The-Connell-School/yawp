import { describe, expect, it } from 'bun:test';
import { outlineFor, outlineHoldMs, outlineWanted, readOutline } from './lesson-outline.server';

describe('the outline first (Dec 1)', () => {
  it('reads an outline, kept short, minutes only on a lesson', () => {
    const outline = readOutline(JSON.stringify({ title: 'Into the Valley', summary: 'Students meet George and Lennie and read the opening.', unit: false, steps: [{ title: 'Class starter', minutes: 5 }, { title: 'Context: the Salinas Valley', minutes: 8 }, { title: 'Read the opening', minutes: 15 }] }))!;
    expect(outline.title).toBe('Into the Valley');
    expect(outline.steps[2]).toEqual({ title: 'Read the opening', minutes: 15 });
    const unit = readOutline(JSON.stringify({ title: 'Of Mice and Men', summary: 's', unit: true, steps: [{ title: 'Day 1', minutes: 50 }, { title: 'Day 2' }] }))!;
    expect(unit.unit).toBe(true);
    expect(unit.steps[0]).toEqual({ title: 'Day 1' });
  });

  it('is nothing when the answer is not an outline, or the call fails', async () => {
    expect(readOutline('no')).toBeNull();
    expect(readOutline(JSON.stringify({ title: 'x', steps: [{ title: 'only one' }] }))).toBeNull();
    expect(await outlineFor('Teach a lesson', async () => { throw new Error('down'); })).toBeNull();
    expect(await outlineFor('Teach a lesson', undefined)).toBeNull();
  });

  it("is wanted for a request that builds, and for the card's answers; not for a card turn or a short follow-up", () => {
    expect(outlineWanted('Teach a 50-minute lesson for 9th grade on chapter 10 of To Kill a Mockingbird. Include the slide deck.')).toBe(true);
    expect(outlineWanted('Build a three-week unit plan for 10th grade on Of Mice and Men, ending in an argument essay.')).toBe(true);
    expect(outlineWanted('Just build it: choose the rest yourself and say in one line what you assumed.')).toBe(true);
    expect(outlineWanted('For English 10 · Period 3, 50 minutes. Lean it toward discussion.')).toBe(true);
    expect(outlineWanted('Now the handout')).toBe(false);
    expect(outlineWanted('What do you think of the second stanza? Is it too hard for ninth graders?')).toBe(false);
  });
});

describe('a unit sketch', () => {
  it('the card numbers the days, so the sketch’s own "Day 4:" is taken off', () => {
    const outline = readOutline(JSON.stringify({ title: 'Of Mice and Men', summary: 'x', unit: true, steps: [{ title: 'Day 1: Dust Bowl context' }, { title: 'Day 2 — Chapter 1' }, { title: 'Daydreams' }] }));
    expect(outline?.steps.map((step) => step.title)).toEqual(['Dust Bowl context', 'Chapter 1', 'Daydreams']);
  });
});

describe('when the question card may come first', () => {
  it('the outline is still written, and held until a card turn would be over', () => {
    expect(outlineWanted('Build day 1 of an Of Mice and Men unit for 10th grade, 50 minutes: introduce the novel and read the opening of chapter 1. Include the slide deck.')).toBe(true);
    expect(outlineHoldMs({ cardDue: true })).toBe(20_000);
    expect(outlineHoldMs({ cardDue: false })).toBe(0);
  });
});
