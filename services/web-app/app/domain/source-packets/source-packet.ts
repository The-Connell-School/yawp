import { z } from 'zod';

/**
 * A source packet: the sources a student reads beside their essay, shown in
 * the sources column of the document editor (Brian, Dec 10, 2026: "the same
 * view and setup for anything that has sources").
 *
 * One format for every assignment type that has sources. The first user is
 * AP Lang: Synthesis Essay, whose packets follow the exam's shape: a short
 * introduction to the issue, the task, and six sources, each with an intro
 * line ("The following is excerpted from...") and a full citation.
 *
 * A packet is copied onto the assignment when the teacher creates it, so an
 * edit to the library never changes what a class is already working from.
 */
export const SOURCE_PACKET_VERSION = 1 as const;

const SourceOriginSchema = z.enum([
  // A U.S. government work or other public-domain text, quoted as published.
  'public-domain',
  // Published under an open license that allows excerpting.
  'open-license',
  // Written for Yawp! practice, modeled on a kind of source the exam uses.
  'original',
]);

export const SourcePacketSourceSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1).max(3),
  title: z.string().min(1),
  introLine: z.string().min(1),
  citation: z.string().min(1),
  mediaType: z.enum(['text', 'image']),
  body: z.string(),
  imageUrl: z.string().nullable().optional(),
  imageAlt: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
  /**
   * What an image shows, in words, for the Tutor and Grading Assistant, which
   * cannot see the picture. Never shown to students.
   */
  textForTutor: z.string().nullable().optional(),
  origin: SourceOriginSchema,
});

export const SourcePacketSchema = z
  .object({
    version: z.literal(SOURCE_PACKET_VERSION),
    libraryEntryId: z.string().min(1),
    title: z.string().min(1),
    introduction: z.string().min(1),
    task: z.string().min(1),
    sources: z.array(SourcePacketSourceSchema).min(1).max(10),
  })
  .superRefine((packet, ctx) => {
    const keys = new Set<string>();
    const labels = new Set<string>();
    packet.sources.forEach((source, index) => {
      if (keys.has(source.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sources', index, 'key'],
          message: 'Source keys must be unique.',
        });
      }
      if (labels.has(source.label)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sources', index, 'label'],
          message: 'Source labels must be unique.',
        });
      }
      keys.add(source.key);
      labels.add(source.label);

      if (source.mediaType === 'text' && !source.body.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sources', index, 'body'],
          message: 'A text source needs its text.',
        });
      }
      if (
        source.mediaType === 'image' &&
        (!source.imageUrl?.trim() || !source.imageAlt?.trim())
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sources', index, 'imageUrl'],
          message: 'An image source needs a picture and alt text.',
        });
      }
    });
  });

export type SourcePacketSource = z.infer<typeof SourcePacketSourceSchema>;
export type SourcePacket = z.infer<typeof SourcePacketSchema>;

/** The packet stored on an assignment, or null for anything else. */
export function parseSourcePacket(raw: unknown): SourcePacket | null {
  const parsed = SourcePacketSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * The assignment's plain-text prompt. Written to `Assignment.prompt` as well,
 * so every reader that only knows the prompt (lists, the prompt panel, the
 * classic editor, exports) still shows the task.
 */
export function sourcePacketAssignmentPrompt(packet: SourcePacket): string {
  const sourceList =
    packet.sources.length === 1
      ? `Passage: ${packet.sources[0].title}`
      : packet.sources
          .map((source) => `Source ${source.label} (${source.title})`)
          .join('\n');
  return [packet.introduction.trim(), packet.task.trim(), sourceList].join(
    '\n\n'
  );
}

function escapeText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeAttribute(value: string) {
  return escapeText(value).replaceAll('"', '&quot;');
}

function sourceBlock(source: SourcePacketSource): string {
  const lines = [
    `<source label="${escapeAttribute(source.label)}" title="${escapeAttribute(source.title)}" kind="${source.mediaType}">`,
    `<intro_line>${escapeText(source.introLine)}</intro_line>`,
    `<citation>${escapeText(source.citation)}</citation>`,
  ];
  if (source.mediaType === 'image') {
    lines.push(
      `<image_description>${escapeText(source.imageAlt ?? '')}</image_description>`
    );
    if (source.caption?.trim()) {
      lines.push(`<caption>${escapeText(source.caption)}</caption>`);
    }
    if (source.textForTutor?.trim()) {
      lines.push(
        `<what_the_image_shows>${escapeText(source.textForTutor)}</what_the_image_shows>`
      );
    }
  }
  if (source.body.trim()) {
    lines.push(`<text>${escapeText(source.body)}</text>`);
  }
  lines.push('</source>');
  return lines.join('\n');
}

/**
 * Every source, for the Tutor and the Grading Assistant. The student reads
 * the same sources in the column beside their document and cites them by
 * letter, so the model has to know what Source C says to coach or score it.
 */
export function sourcePacketContextBlock(packet: SourcePacket): string {
  return [
    `<source_packet title="${escapeAttribute(packet.title)}">`,
    `<introduction>${escapeText(packet.introduction)}</introduction>`,
    `<task>${escapeText(packet.task)}</task>`,
    ...packet.sources.map(sourceBlock),
    '</source_packet>',
  ].join('\n');
}
