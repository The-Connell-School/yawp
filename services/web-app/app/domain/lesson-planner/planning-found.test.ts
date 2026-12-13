import { describe, expect, it } from 'bun:test';
import { foundFromChecks, foundFromTool } from './planning-found';

describe('what Yawp! found, in a sentence (Dec 1)', () => {
  it('class starters: how many, and the first in its own words', () => {
    const result = JSON.stringify({ prompts: [{ id: 'FW-1', prompt: 'When have you needed someone more than you wanted to admit?' }, { id: 'FW-2', prompt: 'x' }], note: 'n' });
    expect(foundFromTool('search_daily_pages_prompts', result)).toBe('Found 2 class starters, like “When have you needed someone more than you wanted to admit?”');
  });

  it('a companion: its kind, title and author', () => {
    const result = JSON.stringify({ companions: [{ title: 'Ozymandias', author: 'Percy Bysshe Shelley', kind: 'poem' }, { title: 'Invictus', author: 'W. E. Henley', kind: 'poem' }] });
    expect(foundFromTool('search_companion_texts', result)).toBe('Found a poem to pair with it: “Ozymandias” by Percy Bysshe Shelley, and 1 more');
  });

  it('Lounge decks, your lessons, Quick Writing Lessons', () => {
    expect(foundFromTool('list_lounge_materials', JSON.stringify({ trainings: [{ title: 'Teaching Of Mice and Men' }] }))).toBe("Found a Teacher's Lounge deck: “Teaching Of Mice and Men”");
    expect(foundFromTool('search_my_lessons', JSON.stringify({ lessons: [{ title: 'Gatsby day 1' }, { title: 'Gatsby day 2' }] }))).toBe('Found 2 of your saved lessons');
    expect(foundFromTool('list_writing_lessons', JSON.stringify({ lessons: [{ title: 'Semicolons' }] }))).toBe('Found 1 Quick Writing Lesson that fit');
  });

  it('nothing when a lookup came back empty, failed, or is not one a teacher needs to hear about', () => {
    expect(foundFromTool('search_daily_pages_prompts', JSON.stringify({ prompts: [] }))).toBeNull();
    expect(foundFromTool('search_companion_texts', 'not json')).toBeNull();
    expect(foundFromTool('read_lounge_material', JSON.stringify({ error: 'missing' }))).toBeNull();
    expect(foundFromTool('list_assignment_types', JSON.stringify({ assignmentTypes: [] }))).toBeNull();
  });

  it('long words are cut at a word, never a function name', () => {
    const long = 'x'.repeat(200);
    const said = foundFromTool('search_daily_pages_prompts', JSON.stringify({ prompts: [{ prompt: long }] }))!;
    expect(said.length).toBeLessThan(90);
    expect(said).not.toMatch(/search_|_prompts/);
  });

  it('what the checks did, only what happened', () => {
    expect(foundFromChecks({ checkedAgainst: "Yawp!'s copy of The Great Gatsby", verified: 11, corrected: 1, factsCorrected: 2, worldSlide: 'Long Island, 1922', pictures: 4, exitTicketsAdded: 2 })).toEqual([
      "Checked 12 quotations against Yawp!'s copy of The Great Gatsby",
      "Set 1 quotation to the author's exact words",
      'Fixed 2 facts the first draft got wrong',
      'Added a slide of Long Island, 1922',
      'Added 2 more exit tickets to choose from',
      'Found 4 pictures for the slides',
    ]);
    expect(foundFromChecks({})).toEqual([]);
  });
});
