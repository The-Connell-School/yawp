/**
 * The fact check (Nov 22, lesson review pattern 2): a second model lists the
 * reply's errors of fact; the sure ones that can be placed safely are made,
 * the rest go to the teacher. The model is a stub answering as it would on
 * the real Odyssey reply (a3: "twelve men on that raft"; six survive, and
 * they escape by ship).
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FACT_CHECK_SCHEMA,
  FACT_CHECK_SYSTEM,
  factCheckPrompt,
  fencesOf,
  placeEdits,
  readFactCheckAnswer,
  withFactCheck,
} from './fact-check.server';

const ODYSSEY = readFileSync(
  join(import.meta.dir, 'fixtures', 'accuracy', 'reply-odyssey-1.md'),
  'utf8'
);

const answering =
  (errors: unknown[], { prefix = '' } = {}) =>
  async () =>
    `${prefix}${JSON.stringify({ errors })}`;

const deckOf = (reply: string) =>
  JSON.parse(
    reply.slice(reply.indexOf('```yawp-slides') + 14, reply.lastIndexOf('```'))
  );

describe('the Odyssey reply (a3)', () => {
  test('a sure error is corrected in place, in the plan and on its slide alike (re-test, Nov 22: flagged and left on the slide)', async () => {
    const result = await withFactCheck(
      ODYSSEY,
      answering([
        {
          wrong: 'Escaping on the raft, Odysseus shouts his name',
          right: 'Escaping by ship, Odysseus shouts his name',
          confidence: 'high',
          why: 'Book 9: the six surviving men escape to their ship; the raft is Book 5.',
        },
        {
          wrong: 'one of the twelve men on that raft',
          right: 'one of the six men left in that ship',
          confidence: 'high',
          why: 'Book 9: Polyphemus eats six of the twelve.',
        },
      ])
    );
    expect(result.reply).toContain(
      "Escaping by ship, Odysseus shouts his name and father's name across the water"
    );
    expect(result.reply).not.toContain(
      'Escaping on the raft, Odysseus shouts his name'
    );
    expect(result.applied.map((e) => e.right)).toEqual([
      'Escaping by ship, Odysseus shouts his name',
      'one of the six men left in that ship',
    ]);
    // Twice in the reply (the plan and slide 11): both say the same wrong thing; both are corrected.
    expect(result.reply).not.toContain('one of the twelve men on that raft');
    expect(result.flagged).toEqual([]);
  });

  test('a correction inside the slide deck keeps the deck JSON whole', async () => {
    const result = await withFactCheck(
      ODYSSEY,
      answering([
        {
          wrong: 'Read lines 500–521. Escaping on the raft,',
          right: 'Read lines 500–521. Escaping by ship ("hard at the oars"),',
          confidence: 'high',
          why: 'Book 9.',
        },
      ])
    );
    expect(result.applied).toHaveLength(1);
    const deck = deckOf(result.reply);
    expect(
      deck.slides.some((s: { body?: string }) =>
        s.body?.includes('Escaping by ship ("hard at the oars")')
      )
    ).toBe(true);
  });

  test('a medium one is only flagged; a low one is dropped', async () => {
    const result = await withFactCheck(
      ODYSSEY,
      answering([
        {
          wrong: 'a decision about twelve men',
          right: 'a decision about his men',
          confidence: 'Medium',
          why: 'Twelve go in; six come out.',
        },
        {
          wrong: 'The crew matters.',
          right: 'The crew matter.',
          confidence: 'low',
          why: 'Style.',
        },
      ])
    );
    expect(result.reply).toBe(ODYSSEY);
    expect(result.applied).toEqual([]);
    expect(result.flagged).toEqual([
      {
        wrong: 'a decision about twelve men',
        right: 'a decision about his men',
        why: 'Twelve go in; six come out.',
      },
    ]);
  });
});

describe('what is never changed', () => {
  const reply = [
    '# The Crucible, Act 1',
    '',
    'The trials end in October 1692. See https://example.org/trials-end-in-1692 for more.',
    '',
    'Abigail says, "I want to open myself!" in Act 1.',
    '',
    '```yawp-material',
    'kind: handout',
    'title: The trials end in October 1692',
    '---',
    'Notes.',
    '```',
  ].join('\n');

  test('words inside an address, or a fence’s own line, or too long, or not in the reply', async () => {
    const result = await withFactCheck(
      reply,
      answering([
        {
          wrong: 'trials-end-in-1692',
          right: 'trials-end-in-1693',
          confidence: 'high',
          why: 'x',
        },
        {
          wrong: '```yawp-material',
          right: '```',
          confidence: 'high',
          why: 'x',
        },
        { wrong: 'x'.repeat(240), right: 'y', confidence: 'high', why: 'x' },
        {
          wrong: 'not in the lesson at all',
          right: 'y',
          confidence: 'high',
          why: 'x',
        },
      ])
    );
    expect(result.reply).toBe(reply);
    expect(result.applied).toEqual([]);
    expect(result.flagged).toHaveLength(4);
  });

  test('the same sentence twice (prose and handout title) is corrected in both', async () => {
    const result = await withFactCheck(
      reply,
      answering([
        {
          wrong: 'The trials end in October 1692',
          right: 'The last trials were in May 1693',
          confidence: 'high',
          why: 'The court of Oyer and Terminer ended in October 1692; the Superior Court tried the last cases in May 1693.',
        },
      ])
    );
    expect(result.reply).not.toContain('The trials end in October 1692');
    expect(result.applied).toHaveLength(1);
  });

  test('a short phrase found in several places is flagged, not guessed at', async () => {
    const result = await withFactCheck(
      reply,
      answering([{ wrong: 'October 1692', right: 'May 1693', confidence: 'high', why: 'The last trials were in May 1693.' }])
    );
    expect(result.reply).toBe(reply);
    expect(result.flagged).toHaveLength(1);
  });

  test('what the checker itself calls right as written is neither made nor shown', async () => {
    const result = await withFactCheck(
      reply,
      answering([{ wrong: 'The trials end in October 1692', right: 'The trials end in October 1692 (the court)', confidence: 'medium', why: 'The 1956 date is correct; this is only a clarification.' }])
    );
    expect(result.reply).toBe(reply);
    expect(result.flagged).toEqual([]);
  });

  test('a note that says it is not a real error is not one for the teacher (Kevin, Nov 23)', async () => {
    const result = await withFactCheck(
      reply,
      answering([{ wrong: 'The trials end in October 1692', right: 'The trials end in 1692', confidence: 'medium', why: 'The date is roughly correct; this is not a real error, so ignore.' }])
    );
    expect(result.flagged).toEqual([]);
  });

  test('a note that says the fact is roughly right is not one for the teacher either (fiction retest, Nov 28)', async () => {
    const result = await withFactCheck(
      reply,
      answering([{ wrong: 'The trials end in October 1692', right: 'The trials end in 1692', confidence: 'medium', why: 'Unemployment peaked around 25% in 1933, so this is roughly accurate.' }])
    );
    expect(result.flagged).toEqual([]);
  });

  test('a note that says to disregard it, or that the original is correct, is not one for the teacher (Things Fall Apart, Nov 28)', async () => {
    for (const why of [
      'The original text is not wrong here, so this should be disregarded; no error.',
      'Disregard: the Southern Nigeria Protectorate was proclaimed in 1900, so the original is correct.',
      'The original line number is correct, so this should be disregarded.',
      'The claim is loosely correct, so this is only a precision fix.',
      'This may not be an error: editions differ on the date.',
      "The Jazz Age is conventionally said to end with the 1929 crash, but 'ends' is a loose label; the crash is the precise event.",
    ]) {
      const result = await withFactCheck(reply, answering([{ wrong: 'The trials end in October 1692', right: 'The trials end in 1692', confidence: 'medium', why }]));
      expect(result.flagged).toEqual([]);
    }
  });

  test('a real correction that mentions the original is still one', async () => {
    const result = await withFactCheck(
      reply,
      answering([{ wrong: 'The trials end in October 1692', right: 'The trials end in May 1693', confidence: 'medium', why: 'The original date is wrong: the last trials were in May 1693.' }])
    );
    expect(result.flagged).toHaveLength(1);
  });

  test('a correction that is advice to the teacher is a note, never written into the lesson (poetry unit, Nov 29)', async () => {
    const result = await withFactCheck(
      reply,
      answering([{ wrong: 'The trials end in October 1692', right: 'The trials end in October 1692 (a short story, so not a poem; replace it with a short poem)', confidence: 'high', why: 'This is a story, not a poem.' }])
    );
    expect(result.reply).toBe(reply);
    expect(result.flagged).toHaveLength(1);
  });

  test('a quotation the quotation check verified is protected', async () => {
    const result = await withFactCheck(
      reply,
      answering([
        {
          wrong: 'I want to open myself!',
          right: 'I want to open myself!—',
          confidence: 'high',
          why: 'x',
        },
      ]),
      { protect: ['"I want to open myself!"'] }
    );
    expect(result.reply).toBe(reply);
    expect(result.flagged).toHaveLength(1);
  });
});

describe('any failure leaves the reply as it was', () => {
  test('the model fails, says nothing, or says something else', async () => {
    const failing = async () => {
      throw new Error('overloaded');
    };
    expect(await withFactCheck(ODYSSEY, failing)).toEqual({
      reply: ODYSSEY,
      applied: [],
      flagged: [],
    });
    expect(
      await withFactCheck(ODYSSEY, async () => 'I found no errors.')
    ).toEqual({ reply: ODYSSEY, applied: [], flagged: [] });
    expect(
      await withFactCheck(ODYSSEY, async () => '{"errors": "none"}')
    ).toEqual({ reply: ODYSSEY, applied: [], flagged: [] });
    expect(await withFactCheck('', answering([]))).toEqual({
      reply: '',
      applied: [],
      flagged: [],
    });
  });

  test('an answer with a sentence before it and a fence around it is read', () => {
    const text =
      'Here is what I found:\n```json\n{"errors": [{"wrong": "a", "right": "b", "confidence": "HIGH", "why": "c"}]}\n```\nHope this helps {really}.';
    expect(readFactCheckAnswer(text)).toEqual([
      { wrong: 'a', right: 'b', confidence: 'high', why: 'c' },
    ]);
  });
});

describe('what the model is asked', () => {
  test('the whole lesson, and the rules for each error', () => {
    expect(factCheckPrompt('The lesson text.')).toContain(
      '<lesson>\nThe lesson text.\n</lesson>'
    );
    for (const words of [
      '"wrong"',
      '"right"',
      '"confidence"',
      'exactly',
      'who says it',
      'chapter',
      'dates',
    ])
      expect(FACT_CHECK_SYSTEM).toContain(words);
    expect(FACT_CHECK_SCHEMA.properties.errors.items.required).toEqual([
      'wrong',
      'right',
      'confidence',
      'why',
    ]);
  });
});

describe('the fact check also reads for invented sources and terms taught wrong (Nov 24 types test)', () => {
  // The research lesson cited "California Dreaming… Dr. Maria Sandoval, UC
  // Davis" as a real book; the speech lesson's ethos example was not ethos.
  test('an invented book, study, author or address is an error, put right with a labeled slot', () => {
    expect(FACT_CHECK_SYSTEM).toContain('invented');
    expect(FACT_CHECK_SYSTEM).toContain('study');
    expect(FACT_CHECK_SYSTEM).toContain('web address');
    expect(FACT_CHECK_SYSTEM).toContain('labeled slot');
  });
  test('a term defined wrongly, or an example that is not a case of the term, is an error', () => {
    expect(FACT_CHECK_SYSTEM).toContain('a term taught wrongly');
    expect(FACT_CHECK_SYSTEM).toContain('labeled ethos');
  });
});

describe('placeEdits on a pretty-printed deck (Nov 28: "1919 · Prohibition begins" flagged and left on the slide)', () => {
  const deckReply = `# Gatsby\n\n\`\`\`yawp-slides\n${JSON.stringify({ slides: [{ layout: 'timeline', title: 'When', events: [{ date: '1919', title: 'Prohibition begins' }, { date: '1922', title: 'The summer of the novel' }] }] }, null, 2)}\n\`\`\``;
  test('a correction quoted as one line of the deck\'s JSON is placed on the fields it names', async () => {
    const result = await withFactCheck(
      deckReply,
      answering([{ wrong: '"date": "1919", "title": "Prohibition begins"', right: '"date": "1920", "title": "Prohibition begins"', confidence: 'high', why: 'The 18th Amendment took effect in January 1920.' }])
    );
    expect(result.applied).toHaveLength(1);
    expect(result.reply).toContain('"date": "1920"');
    expect(result.reply).not.toContain('"date": "1919"');
    expect(result.reply).toContain('"date": "1922"');
  });
});

describe('the fact check reads pins, answer keys, copyright and speakers (Nov 30 reviews: A2, A5, E1, E2)', () => {
  test('every map pin is a fact, fictional places at the right real ones (East Egg, Umuofia)', () => {
    expect(FACT_CHECK_SYSTEM).toContain('a map pin in the wrong place');
    expect(FACT_CHECK_SYSTEM).toContain('East Egg is Manhasset Neck');
    expect(FACT_CHECK_SYSTEM).toContain('never a city such as Enugu');
  });
  test('answer keys, public-domain claims and the speaker of each quoted line', () => {
    expect(FACT_CHECK_SYSTEM).toContain('a wrong answer in an answer key');
    expect(FACT_CHECK_SYSTEM).toContain('1930 or later is still in copyright');
    expect(FACT_CHECK_SYSTEM).toContain('check the speaker of every line the lesson quotes');
  });
});

describe('a correction reaches every place, whatever the case of its first letter (A3; Their Eyes, Nov 30)', () => {
  test('the plan\'s "born in Eatonville" and the slide\'s "Born in Eatonville" are both corrected, each in its own case', () => {
    const reply = 'Hurston was born in Eatonville, Florida, in 1891.\n\n```yawp-slides\n{"slides": [{"layout": "notes", "title": "Hurston", "facts": ["Born in Eatonville, Florida, the first Black town"]}]}\n```';
    const edits = placeEdits(reply, { wrong: 'born in Eatonville, Florida', right: 'born in Notasulga, Alabama' }, fencesOf(reply))!;
    let out = reply;
    for (const edit of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
    expect(out).toContain('Hurston was born in Notasulga, Alabama, in 1891.');
    expect(out).toContain('"Born in Notasulga, Alabama, the first Black town"');
    expect(() => JSON.parse(/```yawp-slides\n([\s\S]*?)```/.exec(out)![1]!)).not.toThrow();
  });
});
