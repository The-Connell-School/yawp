import { describe, expect, it } from 'bun:test';
import { careNoteProblems, hardContentOf, splitCareNote, withCareNote } from './care-notes';

describe('hardContentOf: the commonly taught works with content a class needs care with', () => {
  it('knows them by name in the request', () => {
    expect(hardContentOf(['Teach a 50-minute lesson for 11th grade on chapter 2 of Their Eyes Were Watching God, the pear tree.'])?.content).toContain('sexual violence');
    expect(hardContentOf(['Build day 1 of an Of Mice and Men unit for 10th grade'])?.content).toContain('slur');
    expect(hardContentOf(['Build day 1 of a Macbeth unit for 12th grade'])?.content).toContain('children');
    expect(hardContentOf(["Teach a close reading of 'Ozymandias'"])).toBeNull();
  });
});

describe('careNoteProblems (S7: care with hard content; Nov 28 fiction run)', () => {
  const asked = ['Teach a 50-minute lesson for 11th grade on chapter 2 of Their Eyes Were Watching God, the pear tree.'];
  it('finds a lesson on such a work with no care note (Their Eyes: no note, though chapter 2 holds Nanny\'s account of rape)', () => {
    const problems = careNoteProblems('# The pear tree\n\n## Read (15 min)\nRead the passage.', asked);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.what).toContain('Their Eyes Were Watching God');
    expect(problems[0]!.what).toContain('opt out');
    expect(problems[0]!.what).toContain('counselor');
    expect(problems[0]!.words).toBe('# The pear tree');
  });

  it('asks to complete a care note that says nothing about when to involve a counselor (Of Mice and Men)', () => {
    const reply = '# Into the Valley\n\n**Care note:** The novel uses a racial slur and ends in a death. Let students know on day 1; anyone may step out of the read-aloud.\n\n## Read (15 min)';
    const problems = careNoteProblems(reply, ['Build day 1 of an Of Mice and Men unit for 10th grade']);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.what).toContain('counselor');
  });

  it('is satisfied by a full care note, and asks nothing of a work not on the list', () => {
    const full = '# Into the Valley\n\n**Care note:** The novel uses a racial slur and ends in a death. Frame it on day 1; any student may opt out of the read-aloud; involve the school counselor if a student is distressed. Students never read the slur aloud.\n\n## Read';
    expect(careNoteProblems(full, ['Build day 1 of an Of Mice and Men unit for 10th grade'])).toEqual([]);
    expect(careNoteProblems('# Ozymandias\n\n## Read', ["Teach a close reading of 'Ozymandias'"])).toEqual([]);
  });
});

describe('withCareNote: the care note the repair pass left, written in code (Their Eyes, N7d)', () => {
  const asked = ['Teach a 50-minute lesson for 11th grade on chapter 2 of Their Eyes Were Watching God, the pear tree.'];
  it('puts a full note under the title, and it satisfies the check', () => {
    const reply = '# The pear tree\n\nA lesson.\n\n## Read (15 min)\nRead the passage.\n\n```yawp-slides\n{"title": "# not a heading"}\n```';
    const out = withCareNote(reply, asked);
    expect(out.startsWith('# The pear tree\n\n**Care note:** Their Eyes Were Watching God contains sexual violence')).toBe(true);
    expect(out).toContain('counselor');
    expect(out).toContain('never read a slur aloud');
    expect(careNoteProblems(out, asked)).toEqual([]);
  });

  it('completes a note that is missing a part, without a second note', () => {
    const reply = '# Into the Valley\n\n**Care note:** The novel uses a racial slur. Anyone may step out of the read-aloud.\n\n## Read (15 min)';
    const asks = ['Build day 1 of an Of Mice and Men unit for 10th grade'];
    const out = withCareNote(reply, asks);
    expect(out.match(/Care note/g)).toHaveLength(1);
    expect(out).toContain('read-aloud. If a student is upset by it, check in with them after class and involve the school counselor.\n\n## Read');
    expect(careNoteProblems(out, asks)).toEqual([]);
  });

  it('leaves alone a lesson that needs none', () => {
    expect(withCareNote('# Ozymandias\n\n## Read', ["Teach a close reading of 'Ozymandias'"])).toBe('# Ozymandias\n\n## Read');
  });
});

describe('withCareNote on a unit map (U3: day 1 warns of hard content anywhere in the book)', () => {
  const asked = ['Build a three-week unit plan for 10th grade on Of Mice and Men, 50-minute periods, ending in an argument essay.'];
  const map = 'Here is the map: fifteen days, ending in an essay.\n\n```yawp-unit\n{"title": "Of Mice and Men", "days": []}\n```\n\n**Before you build:**\n1. Is this the ending you want?';
  it('puts one care line right after the board, never inside it or above it (a long lead pushes the board down: U1b)', () => {
    const out = withCareNote(map, asked);
    expect(out).toContain('```\n\n**Care note:** Of Mice and Men contains a racial slur');
    expect(out.indexOf('**Care note')).toBeLessThan(out.indexOf('**Before you build:**'));
    expect(out).toContain('respectful words');
    expect(out).toContain('```yawp-unit\n{"title": "Of Mice and Men", "days": []}\n```');
    expect(withCareNote(out, asked)).toBe(out);
  });

  it('leaves a map that already warns of it, and a book not on the list', () => {
    const warned = map.replace('ending in an essay.', 'ending in an essay.\n\n**Care note:** The novel uses a racial slur: day 1 sets how we talk about it.');
    expect(withCareNote(warned, asked)).toBe(warned);
    expect(withCareNote(map, ['Build a two-week poetry unit for 9th grade'])).toBe(map);
  });
});

it('asks nothing of a reply that only asks the teacher a question (the intake card)', () => {
  const ask = 'Which class is this for?\n\n```yawp-ask\nclasses\n```';
  expect(careNoteProblems(ask, ['Teach chapter 2 of Their Eyes Were Watching God'])).toEqual([]);
  expect(withCareNote(ask, ['Teach chapter 2 of Their Eyes Were Watching God'])).toBe(ask);
});

it('a unit map that only mentions a slur, or has one on a day, still gets its care line (U2b, Nov 29)', () => {
  const asked = ["Build a unit plan for 11th grade: a three-week nonfiction unit on Frederick Douglass's Narrative"];
  const map = 'Here is the map.\n\n```yawp-unit\n{"title": "Narrative", "days": [{"day": 2, "title": "Why the slur is in the book", "students": "x"}]}\n```';
  expect(withCareNote(map, asked)).toContain('**Care note:** Narrative of the Life of Frederick Douglass contains');
});

it('a care note never gives away what happens (L4): Of Mice and Men names no death', () => {
  const out = withCareNote('# Day 1\n\n## Read (15 min)\nRead.', ['Build day 1 of an Of Mice and Men unit for 10th grade']);
  expect(out).not.toMatch(/Lennie|Candy/);
  expect(out).toContain('without giving away what happens');
});

it('reads a planner\'s own note that says "counseling" and "a different prompt" as complete', () => {
  const reply = '# Day 1\n\n**Care note:** The novel has a slur and violence. A student who needs distance can write to a different prompt. Follow your school\'s counseling referral process.\n\n## Read';
  expect(careNoteProblems(reply, ['Build day 1 of an Of Mice and Men unit for 10th grade'])).toEqual([]);
});

it('a unit map that reads a hard work it chose itself gets the care line (poetry unit, Nov 30: Richard Cory)', () => {
  const map = 'Here is the map.\n\n```yawp-unit\n{"title": "Poetry", "days": [{"day": 3, "title": "Irony", "reading": "Edwin Arlington Robinson, \'Richard Cory\' (1897), read aloud twice"}]}\n```';
  expect(withCareNote(map, ['Build a two-week poetry unit for 9th grade'])).toContain('**Care note:** Richard Cory contains suicide.');
});

it('a question that mentions a care note is not one (Macbeth unit, Dec 1)', () => {
  const asked = ['Build a two-week unit for 12th grade on Macbeth'];
  const map = 'Here is the map.\n\n```yawp-unit\n{"title": "Macbeth", "days": []}\n```\n\n**Before you build:**\n\n3. The unit has a care note to write on Day 1. Want me to draft that framing?';
  expect(withCareNote(map, asked)).toContain('**Care note:** Macbeth contains');
});

/**
 * The care note as a dropdown (Kevin, Dec 9): under a unit map it is a long
 * paragraph between the board and the questions. What the book holds stays in
 * view; how to handle it opens on a click.
 */
describe('splitCareNote: the care note, for a dropdown', () => {
  const note =
    '**Care note:** Night contains genocide and the deaths of children. On day 1, tell students in general terms what kind of hard content is in the book, and say how a student can step out of a hard scene or talk to you or the school counselor.';

  it('splits the reply around the note, with its first sentence as the summary', () => {
    const split = splitCareNote(`The map is above.\n\n${note}\n\n1. Are these the main ideas you want?`)!;
    expect(split.before).toBe('The map is above.');
    expect(split.summary).toBe('Night contains genocide and the deaths of children.');
    expect(split.body).toBe(
      'On day 1, tell students in general terms what kind of hard content is in the book, and say how a student can step out of a hard scene or talk to you or the school counselor.'
    );
    expect(split.after).toBe('1. Are these the main ideas you want?');
  });

  it('reads the label however the planner wrote it', () => {
    for (const label of ['**Care note**:', 'Care note:', '**Content note:**', '**Care note for Day 1:**']) {
      const split = splitCareNote(`${label} The novel uses a slur. Students never read it aloud.`);
      expect(split?.summary).toBe('The novel uses a slur.');
      expect(split?.body).toBe('Students never read it aloud.');
    }
  });

  it('a note of one sentence has nothing to fold: left as it is', () => {
    expect(splitCareNote('**Care note:** The novel uses a slur.')).toBeNull();
  });

  it('a question that mentions a care note is not one (Macbeth, Dec 1)', () => {
    expect(splitCareNote('3. The unit has a care note to write on Day 1. Want me to draft that?')).toBeNull();
    expect(splitCareNote('No care note here.')).toBeNull();
  });
});
