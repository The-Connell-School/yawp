import { describe, expect, test } from 'bun:test';
import { formatCareNote } from './care-note-format';

const note =
  '**Care note — deliver this before the reading begins, and return to it any time the unit needs it.** *Fahrenheit 451* depicts a government that burns books. None of today\'s pages are graphic. Frame it simply: "This book is about a society that decided thinking was dangerous. Some of what you read will feel uncomfortable — that\'s the point." You do not need to preview every hard moment; just name that they exist.';

describe('formatCareNote (Kevin, Dec 6)', () => {
  test('sets the care note apart, with what the teacher says aloud in bold italics on its own line', () => {
    const out = formatCareNote(`# Day 1\n\n${note}\n\n## Class starter`);
    expect(out).toBe(
      [
        '# Day 1',
        '',
        '> **Care note — deliver this before the reading begins, and return to it any time the unit needs it.**',
        '>',
        "> *Fahrenheit 451* depicts a government that burns books. None of today's pages are graphic. Frame it simply:",
        '>',
        '> ***"This book is about a society that decided thinking was dangerous. Some of what you read will feel uncomfortable — that\'s the point."***',
        '>',
        '> You do not need to preview every hard moment; just name that they exist.',
        '',
        '## Class starter',
      ].join('\n')
    );
  });

  test('a short quoted title is not speech', () => {
    const out = formatCareNote('**Care note:** "Richard Cory" ends in a suicide. Tell students before you read it.');
    expect(out).toContain('"Richard Cory" ends in a suicide.');
    expect(out).not.toContain('***');
    expect(out.startsWith('> **Care note:**')).toBe(true);
  });

  test('curly quotes count, and the rest of the reply is untouched', () => {
    const text = 'Intro.\n\n**Care note:** Say: “You can step out of the read-aloud whenever you need to.” Then begin.\n\nAfter.';
    expect(formatCareNote(text)).toBe(
      'Intro.\n\n> **Care note:**\n>\n> Say:\n>\n> ***“You can step out of the read-aloud whenever you need to.”***\n>\n> Then begin.\n\nAfter.'
    );
  });

  test('a reply without a care note, or one already set apart, comes back as it was', () => {
    expect(formatCareNote('## Hook\n\nSay "hello there, everyone in the room" to start.')).toBe(
      '## Hook\n\nSay "hello there, everyone in the room" to start.'
    );
    const quoted = '> **Care note:** already a quote.';
    expect(formatCareNote(quoted)).toBe(quoted);
  });
});

test('the chat and print copy carry the formatted care note (Dec 6)', async () => {
  const { teacherFacingMarkdown } = await import('./step-type-tags');
  expect(teacherFacingMarkdown(note)).toContain('> ***"This book is about');
});
