import { describe, expect, test } from 'bun:test';
import {
  assignmentTypeUsesStandardGrading,
  effectiveStrictnessLevel,
  isStandardGradingTutorStep,
  rubricEvaluationModelFor,
} from './standard-grading';
import { applyGradingAssistantStrictnessToActComposite } from './grading-assistant-strictness';

describe('standard grading for ACT (Dec 10, 2026)', () => {
  test('ACT types grade at one standard level whatever the teacher picked', () => {
    const act = { kind: 'act_writing', title: 'ACT Writing Section ' };
    expect(assignmentTypeUsesStandardGrading(act)).toBe(true);
    expect(assignmentTypeUsesStandardGrading({ kind: null, title: 'ACT Writing Section ' })).toBe(true);
    for (const chosen of ['beginner', 'intermediate', 'advanced'] as const) {
      const level = effectiveStrictnessLevel(act, chosen);
      expect(level).toBe('intermediate');
      // The 2-12 score always matches the four domain scores.
      expect(applyGradingAssistantStrictnessToActComposite(10, level)).toBe(10);
    }
  });

  test('other types keep the teacher choice, AP included for now', () => {
    expect(effectiveStrictnessLevel({ kind: 'thesis', title: 'Thesis-Driven Essay' }, 'beginner')).toBe('beginner');
    expect(effectiveStrictnessLevel({ systemKey: 'ap_history_essay', title: 'APUSH DBQ' }, 'advanced')).toBe('advanced');
    expect(assignmentTypeUsesStandardGrading(null)).toBe(false);
  });
});

describe('rubricEvaluationModelFor', () => {
  test('ACT grades on Opus 5.5; other types keep the default model', () => {
    expect(rubricEvaluationModelFor({ kind: 'act_writing' }, 'claude-sonnet-4-6')).toBe('claude-opus-5-5');
    expect(rubricEvaluationModelFor({ title: 'ACT Writing Section ' }, 'claude-sonnet-4-6')).toBe('claude-opus-5-5');
    expect(rubricEvaluationModelFor({ kind: 'thesis_driven_essay' }, 'claude-sonnet-4-6')).toBe('claude-sonnet-4-6');
  });
});

describe('isStandardGradingTutorStep', () => {
  test('only the ACT Grade my Essay! step', () => {
    expect(isStandardGradingTutorStep({ kind: 'act_writing' }, 'Grade my Essay!')).toBe(true);
    expect(isStandardGradingTutorStep({ title: 'ACT Writing Section ' }, 'Grade My Essay')).toBe(true);
    expect(isStandardGradingTutorStep({ kind: 'act_writing' }, 'Introduction')).toBe(false);
    expect(isStandardGradingTutorStep({ kind: 'thesis_driven_essay' }, 'Grade my Essay!')).toBe(false);
  });
});
