import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clipAskedNotGiven, companionWritingProblems, withBuiltForWhenNotAsked } from './companion-lesson-checks';

const fixture = (name: string) => readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8');
const ROMEO = fixture('reply-romeo-clip-nov-30.md');
const MACBETH = fixture('reply-macbeth-ozymandias-nov-30.md');

describe('companion lessons and the card (D1–D3; Nov 30)', () => {
  it('D1: a clip asked for is checked; the teacher hears when the lesson pairs a text instead', () => {
    const asked = ['Teach a 50-minute lesson for 9th grade on the balcony scene in Romeo and Juliet (Act 2, Scene 2), with a short video clip as a companion text.'];
    const said = clipAskedNotGiven(asked, '# Lesson\n\n## Read the poem\nRead "Nothing Gold Can Stay" twice.');
    expect(said).toContain('You asked for a video clip');
    expect(clipAskedNotGiven(asked, '# Lesson\n\n## Watch the clip (4 min)\nWatch the clip once.')).toBeNull();
    expect(clipAskedNotGiven(['Teach Macbeth with a companion poem.'], '# Lesson')).toBeNull();
  });

  it('D2: a lesson that skipped the card it was due says it was built without asking, once', () => {
    const out = withBuiltForWhenNotAsked(MACBETH, true);
    expect(out).toContain('*Built for: not asked yet.');
    expect(withBuiltForWhenNotAsked(out, true)).toBe(out);
    expect(withBuiltForWhenNotAsked(MACBETH, false)).toBe(MACBETH);
  });

  it('D3: a companion lesson whose Short Response names one text goes to the repair (Romeo and Juliet with "Nothing Gold Can Stay")', () => {
    const problems = companionWritingProblems(ROMEO, ['Nothing Gold Can Stay']);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.what).toContain('drawing on both');
    expect(ROMEO).toContain(problems[0]!.words.slice(0, 40));
    // Macbeth's names "Ozymandias": nothing to do.
    expect(companionWritingProblems(MACBETH, ['Ozymandias'])).toEqual([]);
    expect(companionWritingProblems(ROMEO, [])).toEqual([]);
  });
});
