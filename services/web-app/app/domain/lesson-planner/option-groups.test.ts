import { describe, expect, test } from 'bun:test';
import { groupOptionParts, moreOptionsRequest } from './option-groups';
import { splitReplyParts } from './reply-parts';

const starter = (prompt: string) => ['```yawp-daily-pages', 'kind: class-starter', prompt, '```'].join('\n');
const ticket = (question: string) =>
  ['```yawp-exit-ticket', 'mode: basic', `topic: ${question}`, '```'].join('\n');
const notes = (title: string) => ['```yawp-material', 'kind: notes', `title: ${title}`, '---', 'Body.', '```'].join('\n');

describe('groupOptionParts', () => {
  test('three class starters in a row are one set of options', () => {
    const parts = splitReplyParts(['Pick one:', '', starter('One?'), '', starter('Two?'), '', starter('Three?'), '', 'Then read.'].join('\n'));
    const groups = groupOptionParts(parts);
    const options = groups.filter((group) => group.kind === 'options');
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ label: 'Class starter options' });
    expect((options[0] as { indexes: number[] }).indexes).toHaveLength(3);
  });

  test('exit tickets and framing cards group the same way', () => {
    const parts = splitReplyParts([ticket('A?'), ticket('B?'), '', notes('Frame one'), notes('Frame two')].join('\n'));
    const labels = groupOptionParts(parts).flatMap((group) => (group.kind === 'options' ? [group.label] : []));
    expect(labels).toEqual(['Exit ticket options', 'Notes options']);
  });

  test('one card alone, different kinds, or prose between stay separate', () => {
    expect(groupOptionParts(splitReplyParts(starter('Only?'))).every((group) => group.kind === 'single')).toBe(true);
    expect(
      groupOptionParts(splitReplyParts([starter('A?'), ticket('B?')].join('\n'))).every((group) => group.kind === 'single')
    ).toBe(true);
    expect(
      groupOptionParts(splitReplyParts([starter('A?'), 'Or, for a quieter room:', starter('B?')].join('\n'))).every(
        (group) => group.kind === 'single'
      )
    ).toBe(true);
  });

  test('every part is rendered exactly once, in order', () => {
    const parts = splitReplyParts(['Intro', starter('A?'), '', starter('B?'), 'Outro'].join('\n'));
    const seen = groupOptionParts(parts).flatMap((group) => (group.kind === 'single' ? [group.index] : group.indexes));
    const nonBlank = parts.map((part, index) => ({ part, index })).filter(({ part }) => part.kind !== 'markdown' || part.text.trim());
    expect(seen).toEqual(nonBlank.map(({ index }) => index));
  });
});

describe('moreOptionsRequest: "Show me two more options" on the reply itself', () => {
  const handout = (title: string) =>
    ['```yawp-material', 'kind: handout', `title: ${title}`, '---', 'Claim:', '```'].join('\n');
  const key = (kind: string) =>
    ['```yawp-material', `kind: ${kind}`, 'title: Key', '---', 'Answers.', '```'].join('\n');

  test('a handout on its own asks for two more like it, by its title', () => {
    const parts = splitReplyParts(['Here is a tracker.', '', handout('Argument Tracker — Night')].join('\n'));
    const groups = groupOptionParts(parts);
    expect(moreOptionsRequest(parts, groups[1]!)).toBe(
      'Show me two more handout options, different from “Argument Tracker — Night”.'
    );
  });

  test('a set of options asks for two more of that kind', () => {
    const parts = splitReplyParts([starter('One?'), '', starter('Two?'), '', starter('Three?')].join('\n'));
    const [group] = groupOptionParts(parts);
    expect(moreOptionsRequest(parts, group!)).toBe(
      'Show me two more class starter options, different from these.'
    );
  });

  test('an untitled exercise is named by its prompt', () => {
    const parts = splitReplyParts(starter('What is the heaviest thing you have ever carried?'));
    const [group] = groupOptionParts(parts);
    expect(moreOptionsRequest(parts, group!)).toBe(
      'Show me two more class starter options, different from “What is the heaviest thing you have ever carried?”.'
    );
  });

  test('a long prompt is cut short', () => {
    const parts = splitReplyParts(starter(`Write about ${'a very long thing '.repeat(10)}today.`));
    const [group] = groupOptionParts(parts);
    const request = moreOptionsRequest(parts, group!)!;
    expect(request.length).toBeLessThan(140);
    expect(request).toContain('…”.');
  });

  test('exit tickets and Short Responses use their own names', () => {
    const tickets = splitReplyParts([ticket('A?'), ticket('B?')].join('\n'));
    expect(moreOptionsRequest(tickets, groupOptionParts(tickets)[0]!)).toBe(
      'Show me two more exit ticket options, different from these.'
    );
    const response = splitReplyParts(['```yawp-daily-pages', 'kind: daily-pages', 'Respond.', '```'].join('\n'));
    expect(moreOptionsRequest(response, groupOptionParts(response)[0]!)).toBe(
      'Show me two more Short Response options, different from “Respond.”.'
    );
  });

  test('framing cards offered side by side can ask for more framings', () => {
    const parts = splitReplyParts([notes('Historical'), '', notes('Literary')].join('\n'));
    expect(moreOptionsRequest(parts, groupOptionParts(parts)[0]!)).toBe(
      'Show me two more framing options, different from these.'
    );
  });

  test('prose, a key, a rubric or a lone set of notes offer nothing', () => {
    const parts = splitReplyParts(['Some prose.', '', key('answer-key'), 'More prose.', key('rubric'), 'Then.', notes('Only')].join('\n'));
    const offered = groupOptionParts(parts).map((group) => moreOptionsRequest(parts, group));
    expect(offered.every((request) => request === null)).toBe(true);
  });
});
