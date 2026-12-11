import { describe, expect, it, mock } from 'bun:test';
import { assignmentSourcePacketContext } from './assignment-source-context.server';

const packet = {
  version: 1,
  libraryEntryId: 'p1',
  title: 'Outdoor lighting',
  introduction: 'Towns are debating outdoor lighting.',
  task: 'Write an essay that develops your position.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Park Service',
      introLine: 'The following is excerpted from a National Park Service page.',
      citation: 'National Park Service.',
      mediaType: 'text',
      body: 'Half of the Earth is in darkness.',
      origin: 'public-domain',
    },
  ],
};

describe('assignmentSourcePacketContext', () => {
  it('returns the packet block for the models when the flag is on', async () => {
    const isEnabled = mock(async () => true);
    const block = await assignmentSourcePacketContext(packet, 'org-1', isEnabled);
    expect(block).toContain('<source_packet title="Outdoor lighting">');
    expect(block).toContain('Half of the Earth is in darkness.');
    expect(isEnabled).toHaveBeenCalledWith('source_packets', 'org-1');
  });

  it('returns null when the flag is off', async () => {
    expect(await assignmentSourcePacketContext(packet, 'org-1', async () => false)).toBeNull();
  });

  it('does not read the flag when the assignment has no packet', async () => {
    const isEnabled = mock(async () => true);
    expect(await assignmentSourcePacketContext(null, 'org-1', isEnabled)).toBeNull();
    expect(await assignmentSourcePacketContext(undefined, 'org-1', isEnabled)).toBeNull();
    expect(isEnabled).not.toHaveBeenCalled();
  });

  it('returns null for a stored packet that no longer parses', async () => {
    expect(
      await assignmentSourcePacketContext({ version: 1 }, 'org-1', async () => true)
    ).toBeNull();
  });
});
