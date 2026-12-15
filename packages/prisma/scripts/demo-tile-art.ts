/**
 * Demo only: the approved assignment card art from the Yawp! Art Gallery
 * (Brian, Dec 15 2026). Production's cards were uploaded by hand in the admin,
 * so they never reach demo through the bundle seed or the Aug 2026 prod
 * snapshot. seed-demo-class puts these on the demo's tiles instead.
 *
 * Brian's mapping (Dec 15 2026): Thesis-Driven Essay = Opera Bear, Thesis
 * Builder = DJ Logos, Class Starter = Coffee Cat, Exit Ticket = Jacques with
 * the ticket, Pre-writing = Jacques with the lightbulb, 5-Paragraph = Otter von
 * Burger, Short Response = Frankie, CER = Professor Hoot.
 *
 * This runs from seed-demo-class, which only runs on the demo deploy; the
 * production deploy never calls it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { PrismaClient } from '../generated/prisma';
import { artworkMd5 } from './assignment-type-artwork';

export const DEMO_TILE_ART: Record<string, { file: string; altText: string }> = {
  class_starter: {
    file: 'class-starter.jpg',
    altText: 'Coffee Cat holding her mug, on torn white paper.',
  },
  exit_ticket: {
    file: 'exit-ticket.jpg',
    altText: 'Jacques Le Muse, the dog in a beret, holding an exit ticket.',
  },
  claim_evidence_reasoning: {
    file: 'claim-evidence-reasoning.jpg',
    altText:
      'Professor Hoot the owl holding a Claim, Evidence, Reasoning checklist.',
  },
  five_paragraph_essay: {
    file: 'five-paragraph-essay.jpg',
    altText: 'Otter von Burger at the table with his burger.',
  },
  thesis_driven_essay: {
    file: 'thesis-driven-essay.jpg',
    altText: 'Opera Bear in a cape singing yawp!',
  },
  prewriting: {
    file: 'prewriting.jpg',
    altText: 'Jacques Le Muse, the dog in a beret, with a lightbulb idea.',
  },
  thesis_statement: {
    file: 'thesis-statement.jpg',
    altText: 'DJ Logos the beaver grooving behind his DJ table.',
  },
  daily_pages: {
    file: 'short-response.jpg',
    altText:
      'Frankie the koala in a fez with a daisy tassel, hugging a big pencil.',
  },
};

export function readDemoTileArt(file: string): Buffer {
  return readFileSync(join(import.meta.dir, 'assets', 'demo-cards', file));
}

/**
 * Put the gallery card on each demo type that shows anything else. Returns the
 * kinds whose card changed. A type that is missing on this database is skipped.
 */
export async function applyDemoTileArt(
  prisma: Pick<PrismaClient, 'assignmentType' | 'assignmentTypeImage'>
): Promise<string[]> {
  const changed: string[] = [];
  for (const [kind, art] of Object.entries(DEMO_TILE_ART)) {
    const type = await prisma.assignmentType.findUnique({
      where: { kind },
      select: { id: true },
    });
    if (!type) continue;
    const blob = readDemoTileArt(art.file) as Uint8Array<ArrayBuffer>;
    const existing = await prisma.assignmentTypeImage.findUnique({
      where: { assignmentTypeId: type.id },
      select: { blob: true },
    });
    if (existing && artworkMd5(existing.blob) === artworkMd5(blob)) continue;
    await prisma.assignmentTypeImage.upsert({
      where: { assignmentTypeId: type.id },
      create: {
        assignmentTypeId: type.id,
        blob,
        contentType: 'image/jpeg',
        altText: art.altText,
      },
      update: {
        blob,
        contentType: 'image/jpeg',
        altText: art.altText,
        updatedAt: new Date(),
      },
    });
    changed.push(kind);
  }
  return changed;
}
