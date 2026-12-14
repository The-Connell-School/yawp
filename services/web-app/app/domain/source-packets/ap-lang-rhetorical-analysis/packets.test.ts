import { describe, expect, it } from 'bun:test';
import { parseSourcePacket, sourcePacketAssignmentPrompt } from '../source-packet';
import { AP_LANG_RHETORICAL_ANALYSIS_PACKETS } from './packets';

const EM_DASH = /—/;

describe('AP Lang Rhetorical Analysis passages', () => {
  it('has six passages with unique library ids', () => {
    expect(AP_LANG_RHETORICAL_ANALYSIS_PACKETS).toHaveLength(6);
    const ids = AP_LANG_RHETORICAL_ANALYSIS_PACKETS.map((p) => p.libraryEntryId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const packet of AP_LANG_RHETORICAL_ANALYSIS_PACKETS) {
    describe(packet.title, () => {
      it('parses, with exactly one public-domain passage', () => {
        expect(parseSourcePacket(packet)).not.toBeNull();
        expect(packet.sources).toHaveLength(1);
        expect(packet.sources[0].origin).toBe('public-domain');
        expect(packet.sources[0].mediaType).toBe('text');
      });

      it('is a full exam-length passage, not a famous line', () => {
        const words = packet.sources[0].body.split(/\s+/).length;
        expect(words).toBeGreaterThanOrEqual(250);
        expect(words).toBeLessThanOrEqual(1000);
      });

      it('asks the exam question: analyze the rhetorical choices the writer makes', () => {
        expect(packet.task).toMatch(/analyzes the rhetorical choices \w+ makes to /);
        expect(sourcePacketAssignmentPrompt(packet)).toContain('Passage: ');
      });

      it('keeps our own writing free of em dashes', () => {
        expect(packet.introduction).not.toMatch(EM_DASH);
        expect(packet.task).not.toMatch(EM_DASH);
        expect(packet.sources[0].introLine).not.toMatch(EM_DASH);
      });
    });
  }
});
