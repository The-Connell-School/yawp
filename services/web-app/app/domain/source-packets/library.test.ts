import { describe, expect, test } from 'bun:test';
import {
  findSourcePacketLibraryEntry,
  resolveSourcePacketForNewAssignment,
  SOURCE_PACKET_LIBRARIES,
  sourcePacketLibraryForKind,
} from './library';
import { parseSourcePacket } from './source-packet';

const libraries = {
  ap_lang_synthesis: [
    {
      version: 1 as const,
      libraryEntryId: 'packet-one',
      title: 'Packet one',
      introduction: 'An issue.',
      task: 'Take a position.',
      sources: [
        {
          key: 'a',
          label: 'A',
          title: 'Source',
          introLine: 'The following is excerpted from a report.',
          citation: 'A citation.',
          mediaType: 'text' as const,
          body: 'Text.',
          origin: 'public-domain' as const,
        },
      ],
    },
  ],
};

describe('source packet library', () => {
  test('lists the packets for a kind, and nothing for other kinds', () => {
    expect(sourcePacketLibraryForKind('ap_lang_synthesis', libraries)).toHaveLength(1);
    expect(sourcePacketLibraryForKind('act_writing', libraries)).toEqual([]);
    expect(sourcePacketLibraryForKind(null, libraries)).toEqual([]);
  });

  test('finds a packet by id within its kind only', () => {
    expect(
      findSourcePacketLibraryEntry('ap_lang_synthesis', 'packet-one', libraries)
        ?.title
    ).toBe('Packet one');
    expect(
      findSourcePacketLibraryEntry('act_writing', 'packet-one', libraries)
    ).toBeNull();
    expect(
      findSourcePacketLibraryEntry('ap_lang_synthesis', 'nope', libraries)
    ).toBeNull();
  });
});

describe('resolveSourcePacketForNewAssignment', () => {
  test('no packet asked for: nothing to store', () => {
    expect(
      resolveSourcePacketForNewAssignment({
        entryId: '',
        assignmentTypeKind: 'ap_lang_synthesis',
        enabled: true,
        libraries,
      })
    ).toEqual({ kind: 'none' });
  });

  test('flag off: the packet is ignored, so nothing changes for anyone', () => {
    expect(
      resolveSourcePacketForNewAssignment({
        entryId: 'packet-one',
        assignmentTypeKind: 'ap_lang_synthesis',
        enabled: false,
        libraries,
      })
    ).toEqual({ kind: 'none' });
  });

  test('a known packet is copied for the assignment', () => {
    const result = resolveSourcePacketForNewAssignment({
      entryId: ' packet-one ',
      assignmentTypeKind: 'ap_lang_synthesis',
      enabled: true,
      libraries,
    });
    expect(result.kind).toBe('packet');
    if (result.kind === 'packet') {
      expect(result.packet.libraryEntryId).toBe('packet-one');
      expect(result.packet).not.toBe(libraries.ap_lang_synthesis[0]);
    }
  });

  test('an unknown packet, or one from another type, is an error', () => {
    for (const [entryId, kind] of [
      ['nope', 'ap_lang_synthesis'],
      ['packet-one', 'act_writing'],
    ] as const) {
      expect(
        resolveSourcePacketForNewAssignment({
          entryId,
          assignmentTypeKind: kind,
          enabled: true,
          libraries,
        })
      ).toEqual({
        kind: 'error',
        message: 'That source packet is not available for this assignment type.',
      });
    }
  });
});

describe('the shipped libraries', () => {
  test('every packet parses, and ids are unique within a kind', () => {
    for (const packets of Object.values(SOURCE_PACKET_LIBRARIES)) {
      const ids = packets.map((p) => p.libraryEntryId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const packet of packets) {
        expect(parseSourcePacket(packet)).toEqual(packet);
      }
    }
  });
});

describe('the real library', () => {
  test('offers Synthesis packets and Rhetorical Analysis passages', () => {
    expect(sourcePacketLibraryForKind('ap_lang_synthesis').length).toBeGreaterThanOrEqual(3);
    expect(sourcePacketLibraryForKind('ap_lang_rhetorical_analysis')).toHaveLength(6);
    expect(sourcePacketLibraryForKind('ap_lang_argument')).toHaveLength(0);
  });
});
