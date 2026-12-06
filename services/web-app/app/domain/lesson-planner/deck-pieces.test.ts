import { describe, expect, test } from 'bun:test';
import {
  initialDeckPicks,
  isContextStep,
  keysToFile,
  needsDeckPicker,
  stepHandoutRequest,
  stepSlidesRequest,
  type DeckPickerStep,
} from './deck-pieces';

const starter: DeckPickerStep = {
  key: 'st',
  title: 'Class starter',
  minutes: 8,
  segmentKeys: ['st'],
  isIn: false,
  options: [
    { key: 'dp', label: 'What do people avoid saying out loud?' },
    { key: 'dp:1', label: 'When is it right to break a rule?' },
  ],
  chosenOption: null,
};
const context: DeckPickerStep = {
  key: 'st:1',
  title: 'Context: Bradbury, 1953',
  minutes: 10,
  segmentKeys: ['st:1', 'm:0'],
  isIn: false,
  options: null,
  chosenOption: null,
};
const reading: DeckPickerStep = { ...context, key: 'st:2', title: 'Read aloud: pp. 1–10', segmentKeys: ['st:2'] };

describe('a whole-lesson deck is built from the lesson’s parts (Kevin, Dec 6)', () => {
  test('nothing from this plan in the lesson yet: the teacher picks first', () => {
    expect(needsDeckPicker([context, reading])).toBe(true);
  });

  test('a step offering options with none chosen: the teacher picks first', () => {
    expect(needsDeckPicker([{ ...context, isIn: true }, starter])).toBe(true);
  });

  test('every step settled: no picker, the deck is built from the stack', () => {
    expect(needsDeckPicker([{ ...context, isIn: true }, { ...starter, chosenOption: 'dp' }])).toBe(false);
  });

  test('with nothing in the lesson, every step starts checked; otherwise only what is in', () => {
    expect([...initialDeckPicks([starter, context, reading]).checked]).toEqual(['st', 'st:1', 'st:2']);
    expect([...initialDeckPicks([starter, { ...context, isIn: true }, reading]).checked]).toEqual(['st:1']);
    expect(initialDeckPicks([{ ...starter, chosenOption: 'dp:1' }]).options).toEqual({ st: 'dp:1' });
  });

  test('files each checked step’s pieces and the chosen option, skipping what is already in', () => {
    const steps = [starter, { ...context, isIn: true }, reading];
    const result = keysToFile(steps, { checked: new Set(['st', 'st:1', 'st:2']), options: { st: 'dp:1' } });
    expect(result).toEqual({ keys: ['dp:1', 'st:2'], missing: [] });
  });

  test('a checked step offering options with none picked is named as missing', () => {
    const result = keysToFile([starter, reading], { checked: new Set(['st', 'st:2']), options: {} });
    expect(result.missing).toEqual(['Class starter']);
  });
});

describe('context steps offer a handout and slides of their own (Kevin, Dec 6)', () => {
  test('a context step is known by its tag or its title', () => {
    expect(isContextStep({ title: 'Context: Bradbury, 1953, and the world of the novel', stepType: null })).toBe(true);
    expect(isContextStep({ title: 'Mini-lecture', stepType: 'context' })).toBe(true);
    expect(isContextStep({ title: 'Read aloud: pp. 1–10', stepType: 'read_aloud' })).toBe(false);
  });

  test('the requests name the part, and only that part', () => {
    expect(stepHandoutRequest('Context: Bradbury, 1953')).toBe(
      'Make a student handout for just the “Context: Bradbury, 1953” part of this lesson.'
    );
    expect(stepSlidesRequest('Context: Bradbury, 1953')).toBe(
      'Build a slide deck for just the “Context: Bradbury, 1953” part of this lesson, with a slide for each idea it teaches.'
    );
  });
});
