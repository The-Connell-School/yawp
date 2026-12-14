import { describe, expect, test } from 'bun:test';
import { AP_LANG_RHETORICAL_ANALYSIS_PACKETS } from '~/domain/source-packets/ap-lang-rhetorical-analysis/packets';
import { AP_LANG_ARGUMENT_PROMPTS } from './argument-prompts';
import { libraryEntryHref, libraryEntrySelection } from './library-entry';

describe('libraryEntrySelection', () => {
  test('a packet opens with its prompt and its packet id', () => {
    const packet = AP_LANG_RHETORICAL_ANALYSIS_PACKETS[0];
    const selection = libraryEntrySelection(packet.libraryEntryId, {
      packets: AP_LANG_RHETORICAL_ANALYSIS_PACKETS,
    });
    expect(selection?.title).toBe(packet.title);
    expect(selection?.sourcePacketEntryId).toBe(packet.libraryEntryId);
    expect(selection?.prompt).toContain(packet.task);
  });

  test('an argument prompt opens with its full text and no packet', () => {
    const prompt = AP_LANG_ARGUMENT_PROMPTS[0];
    const selection = libraryEntrySelection(prompt.id, {
      argumentPrompts: AP_LANG_ARGUMENT_PROMPTS,
    });
    expect(selection?.title).toBe(prompt.title);
    expect(selection?.sourcePacketEntryId).toBeUndefined();
    expect(selection?.prompt).toContain(prompt.task);
  });

  test('an unknown or empty id opens nothing', () => {
    expect(libraryEntrySelection('nope', { argumentPrompts: AP_LANG_ARGUMENT_PROMPTS })).toBeNull();
    expect(libraryEntrySelection(null, {})).toBeNull();
  });

  test('builds the type page link', () => {
    expect(libraryEntryHref('at-1', 'ap-lang-arg-boredom')).toBe(
      '/app/assignment-types/at-1?libraryEntry=ap-lang-arg-boredom'
    );
  });
});
