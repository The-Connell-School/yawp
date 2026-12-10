import { describe, expect, test } from 'bun:test';
import {
  parseSourcePacket,
  sourcePacketAssignmentPrompt,
  sourcePacketContextBlock,
  type SourcePacket,
} from './source-packet';

const packet: SourcePacket = {
  version: 1,
  libraryEntryId: 'test-packet',
  title: 'City bike lanes',
  introduction:
    'Many cities are adding protected bike lanes, often by removing parking.',
  task: 'Write an essay that develops your position on whether cities should add protected bike lanes.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Transportation report',
      introLine:
        'The following is excerpted from a report by a federal transportation agency.',
      citation: 'U.S. Department of Transportation, 2024.',
      mediaType: 'text',
      body: 'Protected lanes reduce crashes.',
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'Commuting chart',
      introLine: 'The following chart is adapted from Census survey data.',
      citation: 'U.S. Census Bureau, American Community Survey.',
      mediaType: 'image',
      body: '',
      imageUrl: '/source-packets/test/chart.svg',
      imageAlt: 'Bar chart of commuting modes.',
      caption: 'Share of workers who bike to work.',
      textForTutor: 'Biking: 0.5% in 2010, 0.6% in 2019.',
      origin: 'public-domain',
    },
  ],
};

describe('parseSourcePacket', () => {
  test('accepts a well-formed packet', () => {
    expect(parseSourcePacket(packet)).toEqual(packet);
  });

  test('returns null for anything that is not a packet', () => {
    expect(parseSourcePacket(null)).toBeNull();
    expect(parseSourcePacket({})).toBeNull();
    expect(parseSourcePacket('packet')).toBeNull();
    expect(parseSourcePacket({ ...packet, version: 2 })).toBeNull();
  });

  test('a packet needs at least one source', () => {
    expect(parseSourcePacket({ ...packet, sources: [] })).toBeNull();
  });

  test('every source needs the intro line and a citation', () => {
    const [first] = packet.sources;
    expect(
      parseSourcePacket({ ...packet, sources: [{ ...first, introLine: '' }] })
    ).toBeNull();
    expect(
      parseSourcePacket({ ...packet, sources: [{ ...first, citation: '' }] })
    ).toBeNull();
  });

  test('a text source needs a body, and an image source needs a picture and alt text', () => {
    const [text, image] = packet.sources;
    expect(
      parseSourcePacket({ ...packet, sources: [{ ...text, body: '' }] })
    ).toBeNull();
    expect(
      parseSourcePacket({ ...packet, sources: [{ ...image, imageUrl: null }] })
    ).toBeNull();
    expect(
      parseSourcePacket({ ...packet, sources: [{ ...image, imageAlt: '' }] })
    ).toBeNull();
  });

  test('source labels and keys are unique', () => {
    const [first] = packet.sources;
    expect(
      parseSourcePacket({ ...packet, sources: [first, { ...first, key: 'z' }] })
    ).toBeNull();
    expect(
      parseSourcePacket({ ...packet, sources: [first, { ...first, label: 'Z' }] })
    ).toBeNull();
  });
});

describe('sourcePacketAssignmentPrompt', () => {
  test('writes the introduction, the task, and the list of sources as plain text', () => {
    const text = sourcePacketAssignmentPrompt(packet);
    expect(text).toContain(packet.introduction);
    expect(text).toContain(packet.task);
    expect(text).toContain('Source A (Transportation report)');
    expect(text).toContain('Source B (Commuting chart)');
  });

  test('a one-source packet names the passage, with no source letter', () => {
    const text = sourcePacketAssignmentPrompt({
      ...packet,
      sources: [packet.sources[0]],
    });
    expect(text).toContain(`Passage: ${packet.sources[0].title}`);
    expect(text).not.toContain('Source A');
  });
});

describe('sourcePacketContextBlock', () => {
  test('gives the model every source with its letter, intro line, citation, and text', () => {
    const block = sourcePacketContextBlock(packet);
    expect(block).toContain('<source_packet');
    expect(block).toContain('label="A"');
    expect(block).toContain(packet.sources[0].introLine);
    expect(block).toContain(packet.sources[0].citation);
    expect(block).toContain('Protected lanes reduce crashes.');
  });

  test('describes an image source in words, since the model cannot see it', () => {
    const block = sourcePacketContextBlock(packet);
    expect(block).toContain('Bar chart of commuting modes.');
    expect(block).toContain('Share of workers who bike to work.');
    expect(block).toContain('Biking: 0.5% in 2010, 0.6% in 2019.');
  });

  test('escapes angle brackets in source text', () => {
    const block = sourcePacketContextBlock({
      ...packet,
      sources: [{ ...packet.sources[0], body: 'a <b> c' }],
    });
    expect(block).toContain('a &lt;b&gt; c');
  });
});
