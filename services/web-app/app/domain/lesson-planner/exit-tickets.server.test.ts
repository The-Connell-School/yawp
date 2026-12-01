import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPlannedExitTickets } from './exit-ticket-block';
import { exitTicketsFor, exitTicketsToAdd, withExitTicketAnswers, withExitTickets } from './exit-tickets.server';

// Of Mice and Men day 1 (Nov 30): one exit ticket where Yawp! offers three.
const MICE = readFileSync(join(import.meta.dir, 'fixtures/reply-mice-day-1-nov-30.md'), 'utf8');

describe('three exit tickets to choose from (B7; Nov 29–30 novels offered one)', () => {
  it('finds a lesson with one ticket, and writes two more in its format, each a focus of its own', async () => {
    const add = exitTicketsToAdd(MICE)!;
    expect(add.need).toBe(2);
    const have = readPlannedExitTickets(MICE).tickets.length;
    const answer = JSON.stringify({
      tickets: [
        'kind: check\nfocus: explain-concept\ntopic: what a bindle is\nanswer: objective\nmainPoints: A bindle is the bedroll a migrant worker carried with all he owned.\nwatchFor: Confusing it with a lunch bag',
        `${add.bodies[0]}`,
        'kind: check\nfocus: ask-question\ntopic: George and Lennie\nmainPoints: What students still wonder about the two men.\nwatchFor: Questions about the ending',
      ],
    });
    const bodies = await exitTicketsFor(MICE, async () => answer);
    expect(bodies).toHaveLength(2);
    const out = withExitTickets(MICE, bodies);
    expect(readPlannedExitTickets(out).tickets.length).toBe(have + 2);
  });

  it('leaves a lesson with three, or none, and a unit map; keeps the reply when the model fails', async () => {
    expect(exitTicketsToAdd('# Lesson\n\n## Closing\nDone.')).toBeNull();
    const three = ['understand-text', 'explain-concept', 'ask-question'].map((focus) => `\`\`\`yawp-exit-ticket\nkind: check\nfocus: ${focus}\ntopic: x\nmainPoints: y\n\`\`\``).join('\n');
    expect(exitTicketsToAdd(three)).toBeNull();
    expect(await exitTicketsFor(MICE, async () => { throw new Error('down'); })).toEqual([]);
    expect(withExitTickets(MICE, [])).toBe(MICE);
  });
});

it('a check with no "answer:" line is kept, not dropped by the parser (Gatsby, Nov 30)', () => {
  const block = '```yawp-exit-ticket\nkind: check\nfocus: ask-question\ntopic: Nick Carraway as a narrator\nmainPoints: y\nwatchFor: z\n```';
  expect(readPlannedExitTickets(block).tickets).toHaveLength(0);
  expect(readPlannedExitTickets(withExitTicketAnswers(block)).tickets).toHaveLength(1);
});

it('a lesson with none, whose closing slide sends students to one, gets three (G10; semicolons, Dec 1)', async () => {
  const lesson = readFileSync(join(import.meta.dir, 'fixtures/reply-semicolons-dec-1.md'), 'utf8');
  expect(readPlannedExitTickets(lesson).tickets).toHaveLength(0);
  const add = exitTicketsToAdd(lesson)!;
  expect(add.need).toBe(3);
  const answer = JSON.stringify({
    tickets: ['understand-text', 'explain-concept', 'ask-question'].map((focus) => `kind: check\nfocus: ${focus}\ntopic: when a semicolon joins two sentences\nanswer: subjective\nmainPoints: A semicolon joins two complete sentences that are closely related.\nwatchFor: A semicolon before a fragment`),
  });
  const out = withExitTickets(lesson, await exitTicketsFor(lesson, async () => answer));
  expect(readPlannedExitTickets(out).tickets).toHaveLength(3);
  expect(exitTicketsToAdd('# Lesson with no ticket\n\n## Closing\nDone.')).toBeNull();
});
