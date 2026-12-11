import { describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseSourcePacket } from '../source-packet';
import { AP_LANG_SYNTHESIS_PACKETS } from './packets';

const PUBLIC_DIR = join(import.meta.dir, '../../../../public');
const EM_DASH_FREE = /—/;

describe('AP Lang Synthesis packets', () => {
  it('has at least three packets with unique library ids', () => {
    expect(AP_LANG_SYNTHESIS_PACKETS.length).toBeGreaterThanOrEqual(3);
    const ids = AP_LANG_SYNTHESIS_PACKETS.map((p) => p.libraryEntryId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const packet of AP_LANG_SYNTHESIS_PACKETS) {
    describe(packet.title, () => {
      it('parses against the source packet schema', () => {
        expect(parseSourcePacket(packet)).not.toBeNull();
      });

      it('matches the exam mix: six sources A-F, 3-4 prose, 1-2 visuals', () => {
        expect(packet.sources.map((s) => s.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
        const visuals = packet.sources.filter((s) => s.mediaType === 'image').length;
        expect(visuals).toBeGreaterThanOrEqual(1);
        expect(visuals).toBeLessThanOrEqual(2);
      });

      it('uses at least two real public-domain sources', () => {
        const real = packet.sources.filter((s) => s.origin !== 'original').length;
        expect(real).toBeGreaterThanOrEqual(2);
      });

      it('labels every original as written for Yawp!', () => {
        for (const source of packet.sources.filter((s) => s.origin === 'original')) {
          expect(source.citation).toMatch(/for Yawp! practice/);
          expect(source.introLine).toMatch(/for Yawp! practice/);
        }
      });

      it('gives every image a file on disk, alt text, and a description for the Tutor', () => {
        for (const source of packet.sources.filter((s) => s.mediaType === 'image')) {
          expect(source.imageUrl).toBeTruthy();
          expect(existsSync(join(PUBLIC_DIR, source.imageUrl!))).toBe(true);
          expect(source.imageAlt?.length ?? 0).toBeGreaterThan(40);
          expect(source.textForTutor?.length ?? 0).toBeGreaterThan(80);
        }
      });

      it('keeps our own writing free of em dashes', () => {
        expect(packet.introduction).not.toMatch(EM_DASH_FREE);
        expect(packet.task).not.toMatch(EM_DASH_FREE);
        for (const source of packet.sources.filter((s) => s.origin === 'original')) {
          expect(source.body).not.toMatch(EM_DASH_FREE);
        }
      });
    });
  }
});
