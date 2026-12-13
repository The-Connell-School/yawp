import { describe, expect, it } from 'bun:test';
import { withUnitTail } from './reply-shape';

const board = '```yawp-unit\n{"title": "Of Mice and Men", "days": []}\n```';

describe('withUnitTail: nothing after a unit board but its questions (Nov 29 units)', () => {
  it('drops prose after the board, keeps the care note right after it, and the questions', () => {
    const reply = `Here's the unit map. It runs 15 days.\n\n${board}\n\nThe recurring class starters below are drawn from the library — each one opens a thematic topic.\n\n**Care note for Day 1:** *Of Mice and Men* contains racial slurs. Students who find it distressing may speak with you privately.\n\n**Before you build:**\n\n1. Do these fifteen days cover the ground you want?\n2. Would you like a companion text?\n\nJust build Day 1 if the map looks right.`;
    const out = withUnitTail(reply);
    expect(out).not.toContain('recurring class starters below');
    expect(out.indexOf('**Care note for Day 1:**')).toBeGreaterThan(out.indexOf('```yawp-unit'));
    expect(out.indexOf('**Care note for Day 1:**')).toBeLessThan(out.indexOf('**Before you build:**'));
    expect(out).toContain('**Before you build:**\n\n1. Do these fifteen days cover the ground you want?\n2. Would you like a companion text?');
    expect(out.trim().endsWith('Just build Day 1 if the map looks right.')).toBe(true);
  });

  it('drops the reason for the arc said after the board (Douglass)', () => {
    const reply = `Here's the unit map.\n\n${board}\n\nThe essay prompt is open enough for fifteen defensible theses; the recurring class starters let students mine their own thinking.\n\n**Before you build:**\n\n1. Does that pace work?`;
    expect(withUnitTail(reply)).toBe(`Here's the unit map.\n\n${board}\n\n**Before you build:**\n\n1. Does that pace work?`);
  });

  it('leaves a reply with no board, or with only questions after it', () => {
    const lesson = '# A lesson\n\nSome prose.';
    expect(withUnitTail(lesson)).toBe(lesson);
    const tidy = `Lead.\n\n${board}\n\n**Before you build:**\n\n1. Yes?`;
    expect(withUnitTail(tidy)).toBe(tidy);
  });
});

describe('withoutProcessTalk on unit leads (Nov 29)', () => {
  it('takes out "is public domain, so…" and "I have the library results"', async () => {
    const { withoutProcessTalk } = await import('./reply-shape');
    const douglass = "Here's the unit map. The *Narrative* is public domain, so key passages can go directly on slides and handouts.";
    expect(withoutProcessTalk(douglass)).toBe("Here's the unit map.");
    const macbeth = 'Good — I have the library results, the assignment types, and the companion options.\n\nHere is the map.';
    expect(withoutProcessTalk(macbeth)).toBe('Here is the map.');
  });
});

it('keeps a warning that is not headed "Care note" (it may be the map\'s only one)', () => {
  const reply = `Lead.\n\n${board}\n\nThe Narrative includes graphic whippings and a racial slur; talk with students on day 1 and point them to the school counselor.\n\n**Before you build:**\n\n1. Yes?`;
  expect(withUnitTail(reply)).toContain('graphic whippings and a racial slur');
});

it('keeps the line naming what is graded and not yet taught (S8)', () => {
  const reply = `Lead.\n\n${board}\n\n**Not yet taught before students draft:** Quotations woven into your own sentences. Give each a day before Day 12.\n\n**Before you build:**\n\n1. Yes?`;
  expect(withUnitTail(reply)).toBe(reply);
});

it('drops the planner\'s bulleted remarks after the board and the lead-in that pointed at them (Macbeth, Nov 30)', () => {
  const reply = `Here is the unit map. A few things to note before you look it over:\n\n${board}\n\n- One companion text came up that fits: "Ozymandias" (Day 7). I'll hold the others as a question below.\n- The unit ends on the Thesis-Driven Essay.\n\n**Before you build:**\n\n1. Do these days cover it?\n- or a bullet question`;
  const out = withUnitTail(reply);
  expect(out.startsWith(`Here is the unit map.\n\n${board}`)).toBe(true);
  expect(out).not.toContain('One companion text came up');
  expect(out).toContain('1. Do these days cover it?');
  expect(out).toContain('- or a bullet question');
});

it('takes out "Good — … is the right companion here." (Nov 30)', async () => {
  const { withoutProcessTalk } = await import('./reply-shape');
  expect(withoutProcessTalk('Good — "Richard Cory" is the right companion here. Both texts put loneliness at the center.\n\n# Lesson')).toBe('Both texts put loneliness at the center.\n\n# Lesson');
});

describe('no companion offered to a lesson that asked for none (F3; Gatsby, Nov 30)', () => {
  it('takes out the offer and a care note for a companion nobody chose', async () => {
    const { withoutUnaskedCompanionOffers } = await import('./reply-shape');
    const reply = '# The valley of ashes\n\n## Read (10 min)\nRead the page.\n\nCare note on "Richard Cory": it ends with a suicide, so worth a heads-up before you assign it. Happy to build a companion lesson around either one.\n\n**The exit ticket.** Three options are in the plan.';
    const out = withoutUnaskedCompanionOffers(reply, { titles: ['Richard Cory', 'Ozymandias'], askedForOne: false });
    expect(out).not.toContain('Richard Cory');
    expect(out).toContain('**The exit ticket.**');
    expect(withoutUnaskedCompanionOffers(reply, { titles: ['Richard Cory'], askedForOne: true })).toBe(reply);
  });
});

it('keeps "Check before class" and its list after the board: flagged facts reach the teacher (G1; all four units, Dec 1)', () => {
  const reply = `Lead.\n\n${board}\n\n**Check before class:**\n- “1919”: Prohibition began in 1920.\n\n*Quotations checked against Yawp!’s copy.*\n\n**Before you build:**\n\n1. Yes?`;
  expect(withUnitTail(reply)).toBe(reply);
  const spaced = `Lead.\n\n${board}\n\n**Check before class:**\n\n- “1919”: Prohibition began in 1920.\n\n**Before you build:**\n\n1. Yes?`;
  expect(withUnitTail(spaced)).toContain('- “1919”: Prohibition began in 1920.');
});

it('the card asks at most four questions: balance and ending go first (I2; Odyssey card, Dec 1)', async () => {
  const { withCardOfFour } = await import('./reply-shape');
  const card = 'A few choices:\n\n```yawp-ask\nclasses\nminutes\ngoal: Leave able to read an epic\ngoal: Make a claim\nbalance\nleads\ncompanion: "Invictus" — Henley\ncompanion: "Ozymandias" — Shelley\n```';
  const out = withCardOfFour(card);
  expect(out).toBe('A few choices:\n\n```yawp-ask\nclasses\nminutes\ngoal: Leave able to read an epic\ngoal: Make a claim\ncompanion: "Invictus" — Henley\ncompanion: "Ozymandias" — Shelley\n```');
  const four = '```yawp-ask\nclasses\nminutes\ngoal: x\ncompanion: y\n```';
  expect(withCardOfFour(four)).toBe(four);
});

it('never takes the teacher\'s notes, or a work merely named (Things Fall Apart\'s title from "The Second Coming", Dec 1)', async () => {
  const { withoutUnaskedCompanionOffers } = await import('./reply-shape');
  const reply = '# Day 1\n\nAchebe took his title from Yeats\'s "The Second Coming".\n\n**Check before class:**\n- “Enugu”: Umuofia is fictional.\n- Achebe took his title from "The Second Coming", line 3.';
  expect(withoutUnaskedCompanionOffers(reply, { titles: ['The Second Coming'], askedForOne: false })).toBe(reply);
});
