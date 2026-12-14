import { SOURCE_PACKETS_FLAG, type FeatureFlagKey } from '~/domain/feature-flags/feature-flags';
import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import { parseSourcePacket, sourcePacketContextBlock } from './source-packet';

/**
 * The `<source_packet>` block the Tutor and the Grading Assistant read, so they
 * see the same sources the student sees in the column. Null when the
 * assignment has no packet, the flag is off, or the stored packet is invalid.
 * The flag is only read when there is a packet.
 */
export async function assignmentSourcePacketContext(
  storedPacket: unknown,
  organizationId: string | null | undefined,
  isEnabled: (key: FeatureFlagKey, orgId?: string | null) => Promise<boolean> = isFeatureFlagEnabled
): Promise<string | null> {
  if (storedPacket == null) return null;
  if (!(await isEnabled(SOURCE_PACKETS_FLAG, organizationId))) return null;
  const packet = parseSourcePacket(storedPacket);
  return packet ? sourcePacketContextBlock(packet) : null;
}
