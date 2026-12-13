import { describe, expect, test } from 'bun:test';
import { asksForMoreOptions, moreOptionsMessage } from './more-options';
import { asksToSwapStarter } from './suggestions';

describe('two more options', () => {
  test('the button says which exercise it wants more of', () => {
    expect(moreOptionsMessage('class-starter')).toBe('Show me two other class starter options');
    expect(moreOptionsMessage('daily-pages')).toBe('Show me two other Short Response options');
  });

  test('the reply knows the button asked', () => {
    expect(asksForMoreOptions('Show me two other class starter options')).toBe(true);
    expect(asksForMoreOptions('show me two other Short Response options.')).toBe(true);
    expect(asksForMoreOptions('Plan a lesson on Night')).toBe(false);
    expect(asksForMoreOptions(null)).toBe(false);
  });

  test('asking for more class starters is a swap, so each comes with Replace existing', () => {
    expect(asksToSwapStarter(moreOptionsMessage('class-starter'))).toBe(true);
  });
});
