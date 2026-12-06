/**
 * What a slide deck is built from (Kevin, Dec 6).
 *
 * "When you build a slide deck for the whole thing... it should add the parts
 * of the lesson no? otherwise, what's it building the deck for? And if we
 * haven't chosen pieces we need... make the user select it in that moment."
 *
 * A whole-lesson deck is built from the lesson's stack, so the plan's steps go
 * into the stack first. A step that offers options (three class starters) has
 * to have one chosen before it can go in, and that choice is the teacher's.
 *
 * A context step can also have a handout or slides of its own: "the way we
 * offer build class starter... doesn't it make sense to offer something like
 * that for the context piece".
 */
import { parseStepType, stepTypeFor } from './step-types';

export type DeckPickerStep = {
  key: string;
  title: string;
  minutes: number | null;
  /** What the step files as when it goes in the stack. */
  segmentKeys: string[];
  /** Already in the lesson. */
  isIn: boolean;
  /** The options a choice step offers; null for an ordinary step. */
  options: Array<{ key: string; label: string }> | null;
  /** The option already in the lesson, for a choice step. */
  chosenOption: string | null;
};

export type DeckPicks = {
  checked: Set<string>;
  /** Step key → the option chosen for it. */
  options: Record<string, string | null>;
};

const settled = (step: DeckPickerStep) => (step.options ? step.chosenOption !== null : step.isIn);

/** Whether the teacher has to choose before the deck can be built. */
export function needsDeckPicker(steps: DeckPickerStep[]): boolean {
  if (!steps.length) return false;
  if (!steps.some(settled)) return true;
  return steps.some((step) => step.options !== null && step.chosenOption === null);
}

/**
 * Where the picker starts: everything, when nothing is in the lesson yet;
 * otherwise what the teacher already put in, so their choices stand.
 */
export function initialDeckPicks(steps: DeckPickerStep[]): DeckPicks {
  const anyIn = steps.some(settled);
  return {
    checked: new Set(steps.filter((step) => !anyIn || settled(step)).map((step) => step.key)),
    options: Object.fromEntries(
      steps.filter((step) => step.options && step.chosenOption).map((step) => [step.key, step.chosenOption])
    ),
  };
}

/** What to file before the deck is built, and any choice still missing. */
export function keysToFile(steps: DeckPickerStep[], picks: DeckPicks): { keys: string[]; missing: string[] } {
  const keys: string[] = [];
  const missing: string[] = [];
  for (const step of steps) {
    if (!picks.checked.has(step.key)) continue;
    if (step.options) {
      const option = picks.options[step.key] ?? null;
      if (!option) missing.push(step.title);
      else if (option !== step.chosenOption) keys.push(option);
      continue;
    }
    if (!step.isIn) keys.push(...step.segmentKeys);
  }
  return { keys, missing };
}

/** A step that teaches background: the author, the period, the world. */
export function isContextStep(step: { title: string; stepType: string | null }): boolean {
  const tagged = parseStepType(step.stepType);
  if (tagged) return tagged === 'context';
  return stepTypeFor({ kind: 'step', title: step.title }) === 'context';
}

const named = (title: string) => `“${title.trim().slice(0, 120)}”`;

export function stepHandoutRequest(title: string): string {
  return `Make a student handout for just the ${named(title)} part of this lesson.`;
}

export function stepSlidesRequest(title: string): string {
  return `Build a slide deck for just the ${named(title)} part of this lesson, with a slide for each idea it teaches.`;
}
