import type { SourcePacket } from '../source-packet';
import { DAYLIGHT_SAVING_TIME_PACKET } from './daylight-saving-time';
import { LAWNS_AND_WATER_PACKET } from './lawns-and-water';
import { OUTDOOR_LIGHTING_PACKET } from './outdoor-lighting';

/**
 * AP Lang Synthesis library. Each packet matches the exam's mix: six sources,
 * three or four prose excerpts of different kinds, one or two visuals, each
 * with an intro line and a full citation. Real public-domain excerpts wherever
 * possible; originals say plainly that they were written for Yawp!.
 */
export const AP_LANG_SYNTHESIS_PACKETS: readonly SourcePacket[] = [
  OUTDOOR_LIGHTING_PACKET,
  LAWNS_AND_WATER_PACKET,
  DAYLIGHT_SAVING_TIME_PACKET,
];
