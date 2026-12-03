/**
 * The outline, once the lesson has landed (Dec 1). The outline shown during the
 * wait is a sketch written before the lesson existed, so its steps drift from
 * the lesson's ("Mini-lesson: narrator, diction, and tone" against the lesson's
 * "Context: who is Nick Carraway?"). When the lesson arrives, the card takes the
 * lesson's own title and steps, so each step opens exactly that step. A unit
 * takes the unit map's own days (a sketch of 14 days once stood over a unit of
 * 10). A reply whose steps cannot be read keeps the sketch.
 */
import { cleanLessonTitle } from './lesson-title';
import { readPlanSteps } from './plan-steps';
import { readUnitPlan } from './unit-plan';

export type OutlineSteps = {
  title: string;
  summary?: string;
  unit?: boolean;
  steps: Array<{ title: string; minutes?: number }>;
};

const MAX_STEPS = 10;
const MAX_DAYS = 20;

function lessonTitle(reply: string): string | null {
  const masked = reply.replace(/```[\s\S]*?```/g, '');
  const heading = /^\s{0,3}#\s+(.+)$/m.exec(masked)?.[1];
  // The planner's `{type: …}` tag and the period are for the app, never the
  // teacher (Kevin, Dec 3: "{type: context}" read as a typo).
  const title = heading ? cleanLessonTitle(heading.replace(/\*\*|__|[*_`]/g, '').replace(/\s+/g, ' ')) : '';
  return title ? title.slice(0, 90) : null;
}

export function outlineFromLesson<T extends OutlineSteps>(sketch: T, reply: string): T {
  const unit = readUnitPlan(reply);
  if (unit.kind === 'unit' && unit.unit.days.length >= 2) {
    return {
      ...sketch,
      unit: true,
      title: cleanLessonTitle(unit.unit.title),
      steps: unit.unit.days.slice(0, MAX_DAYS).map((day) => ({ title: day.title })),
    };
  }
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
