import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterAsked, knownLineProblems } from './known-lines';

// Gatsby chapter 1 (Nov 30): "one of the few honest people", which closes chapter 3, taught as the opening's.
const GATSBY = readFileSync(join(import.meta.dir, 'fixtures/reply-gatsby-ch-1-nov-30.md'), 'utf8');
const ASKED = ['Teach a 50-minute close reading of the opening of chapter 1 of The Great Gatsby for 11th grade. Include the slide deck.'];

describe('famous lines lessons misplace (F1)', () => {
  it('reads the chapter asked for', () => {
    expect(chapterAsked(ASKED)).toBe(1);
    expect(chapterAsked(['Teach chapter two of Their Eyes'])).toBe(2);
    expect(chapterAsked(['Build day 1 of an Of Mice and Men unit'])).toBe(1);
    expect(chapterAsked(['A lesson on semicolons'])).toBeNull();
  });

  it('finds the Gatsby line in a chapter 1 lesson, as the lesson writes it', () => {
    const problems = knownLineProblems(GATSBY, ASKED);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.what).toContain('the last line of chapter 3');
    expect(GATSBY).toContain(problems[0]!.words);
  });

  it('leaves a lesson on chapter 3, one that already says where it is, and another work', () => {
    expect(knownLineProblems(GATSBY, ['Teach chapter 3 of The Great Gatsby'])).toEqual([]);
    expect(knownLineProblems('Nick calls himself one of the few honest people at the end of chapter 3.', ASKED)).toEqual([]);
    expect(knownLineProblems(GATSBY, ['Teach chapter 1 of Of Mice and Men'])).toEqual([]);
  });
});
