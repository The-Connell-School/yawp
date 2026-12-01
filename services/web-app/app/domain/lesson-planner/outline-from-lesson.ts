/**
 * The outline, once the lesson has landed (Dec 1). The outline shown during the
 * wait is a sketch written before the lesson existed, so its steps drift from
 * the lesson's ("Mini-lesson: narrator, diction, and tone" against the lesson's
 * "Context: who is Nick Carraway?"). When the lesson arrives, the card takes the
 * lesson's own title and steps, so each step opens exactly that step. A unit, or
 * a reply whose steps cannot be read, keeps the sketch.
 */
import { readPlanSteps } from './plan-steps';

export type OutlineSteps = {
  title: string;
  summary?: string;
  unit?: boolean;
  steps: Array<{ title: string; minutes?: number }>;
};

const MAX_STEPS = 10;

function lessonTitle(reply: string): string | null {
  const masked = reply.replace(/```[\s\S]*?```/g, '');
  const heading = /^\s{0,3}#\s+(.+)$/m.exec(masked)?.[1];
  const title = heading?.replace(/\*\*|__|[*_`]/g, '').replace(/\s+/g, ' ').trim();
  return title ? title.slice(0, 90) : null;
}

export function outlineFromLesson<T extends OutlineSteps>(sketch: T, reply: string): T {
  if (sketch.unit) return sketch;
  const steps = readPlanSteps(reply);
  if (steps.length < 2) return sketch;
  return {
    ...sketch,
    title: lessonTitle(reply) ?? sketch.title,
    steps: steps.slice(0, MAX_STEPS).map((step) => ({
      title: step.title,
      ...(step.minutes && step.minutes > 0 && step.minutes <= 120 ? { minutes: step.minutes } : {}),
    })),
  };
}
