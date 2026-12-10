/**
 * Which pieces of a reply are options to choose between (Kevin's notes on the
 * latest run): two or more class starters, exit tickets, framing cards… in a
 * row, with nothing but blank lines between them, read as one set and sit
 * side by side. Prose between two cards keeps them apart, since it is saying
 * something about the one after it.
 */
import { MATERIAL_KIND_LABELS } from './lesson-material';
import type { ReplyPart } from './reply-parts';

export type PartGroup =
  | { kind: 'single'; index: number }
  | { kind: 'options'; indexes: number[]; label: string };

/** What makes two cards the same sort of option, and what to call the set. */
function optionKind(part: ReplyPart): { key: string; label: string } | null {
  switch (part.kind) {
    case 'daily-pages':
      return part.exercise.kind === 'class-starter'
        ? { key: 'class-starter', label: 'Class starter options' }
        : { key: `daily-pages:${part.exercise.kind}`, label: 'Short Response options' };
    case 'exit-ticket':
      return { key: 'exit-ticket', label: 'Exit ticket options' };
    case 'practice':
      return { key: 'practice', label: 'Practice options' };
    case 'material':
      return {
        key: `material:${part.material.kind}`,
        label: `${MATERIAL_KIND_LABELS[part.material.kind]} options`,
      };
    default:
      return null;
  }
}

const isBlank = (part: ReplyPart) => part.kind === 'markdown' && part.text.trim() === '';

export function groupOptionParts(parts: ReplyPart[]): PartGroup[] {
  const groups: PartGroup[] = [];
  let index = 0;
  while (index < parts.length) {
    const kind = optionKind(parts[index]!);
    if (!kind) {
      groups.push({ kind: 'single', index });
      index += 1;
      continue;
    }
    const indexes = [index];
    let next = index + 1;
    while (next < parts.length) {
      if (isBlank(parts[next]!)) {
        next += 1;
        continue;
      }
      if (optionKind(parts[next]!)?.key !== kind.key) break;
      indexes.push(next);
      next += 1;
    }
    if (indexes.length > 1) {
      groups.push({ kind: 'options', indexes, label: kind.label });
      index = indexes[indexes.length - 1]! + 1;
    } else {
      groups.push({ kind: 'single', index });
      index += 1;
    }
  }
  return groups;
}

/**
 * What one more round of a card is called in the request ("two more handout
 * options"). Only the things a teacher picks between: a key, a rubric or a
 * lesson step has one right version, and a single set of notes is the
 * teacher's, not a choice.
 */
function moreOfWhat(part: ReplyPart, { inASet }: { inASet: boolean }): string | null {
  switch (part.kind) {
    case 'daily-pages':
      return part.exercise.kind === 'class-starter' ? 'class starter' : 'Short Response';
    case 'exit-ticket':
      return 'exit ticket';
    case 'practice':
      return 'practice';
    case 'material':
      switch (part.material.kind) {
        case 'handout':
          return 'handout';
        case 'sample':
          return 'sample writing';
        case 'exit-ticket':
          return 'exit ticket';
        case 'class-starter':
          return 'class starter';
        case 'daily-pages':
          return 'Short Response';
        case 'practice':
          return 'practice';
        // Framing cards come as a set (historical, literary, the author).
        case 'notes':
          return inASet ? 'framing' : null;
        default:
          return null;
      }
    default:
      return null;
  }
}

const MAX_NAME = 80;

/** How the request names one card: its title, or the start of its prompt. */
function cardName(part: ReplyPart): string | null {
  const raw =
    part.kind === 'material'
      ? part.material.title
      : part.kind === 'daily-pages'
        ? (part.exercise.title ?? part.exercise.prompt)
        : part.kind === 'exit-ticket'
          ? (part.ticket.title ?? part.ticket.prompt)
          : part.kind === 'practice'
            ? part.practice.title
            : null;
  const name = raw?.replace(/\s+/g, ' ').trim();
  if (!name) return null;
  return name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1).trimEnd()}…` : name;
}

/**
 * "Show me two more options", asked from the card or set of options it is
 * about (Kevin, Dec 10). The chip used to sit under the whole reply, past a
 * long handout, and only while the reply was the last one. The words name what
 * they are about, so the planner knows which card was meant even when the
 * button is on an earlier reply. Null: nothing here to offer more of.
 */
export function moreOptionsRequest(parts: ReplyPart[], group: PartGroup): string | null {
  if (group.kind === 'options') {
    const what = moreOfWhat(parts[group.indexes[0]!]!, { inASet: true });
    return what ? `Show me two more ${what} options, different from these.` : null;
  }
  const part = parts[group.index]!;
  const what = moreOfWhat(part, { inASet: false });
  if (!what) return null;
  const name = cardName(part);
  return name
    ? `Show me two more ${what} options, different from “${name}”.`
    : `Show me two more ${what} options, different from this one.`;
}
