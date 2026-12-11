import { describe, expect, test } from 'bun:test';
import {
  AP_LANG_SCORE_STEP_MODULE_IDS,
  isHiddenScoreStep,
  parseScoreStepEnabled,
  showsScoreStepToggle,
  withoutHiddenScoreStep,
} from './score-step';

describe('AP Lang Score my Essay toggle', () => {
  test('hides only the score step, and only when the teacher turned it off', () => {
    for (const id of AP_LANG_SCORE_STEP_MODULE_IDS) {
      expect(isHiddenScoreStep(id, false)).toBe(true);
      expect(isHiddenScoreStep(id, true)).toBe(false);
      expect(isHiddenScoreStep(id, null)).toBe(false);
    }
    expect(isHiddenScoreStep('caplangsynmod000000000006', false)).toBe(false);
  });

  test('a form without the field leaves the step on', () => {
    expect(parseScoreStepEnabled(new FormData())).toBe(true);
    const off = new FormData();
    off.set('scoreStepEnabled', 'false');
    expect(parseScoreStepEnabled(off)).toBe(false);
  });

  test('drops the hidden step from a session step list only when turned off', () => {
    const cms = {
      id: 'cms-1',
      assignmentModule: {
        assignmentType: {
          assignmentModules: [{ id: 'caplangargmod000000000006' }, { id: 'caplangargmod000000000007' }],
        },
      },
    };
    expect(
      withoutHiddenScoreStep(cms, false).assignmentModule.assignmentType.assignmentModules.map((m) => m.id)
    ).toEqual(['caplangargmod000000000006']);
    expect(withoutHiddenScoreStep(cms, true)).toBe(cms);
    expect(withoutHiddenScoreStep(null, false)).toBeNull();
  });
});

describe('showsScoreStepToggle', () => {
  test('shown when creating an AP Lang assignment', () => {
    expect(showsScoreStepToggle({ kind: 'ap_lang_synthesis', isEdit: false })).toBe(true);
    expect(showsScoreStepToggle({ kind: 'ap_lang_rhetorical_analysis', isEdit: false })).toBe(true);
    expect(showsScoreStepToggle({ kind: 'ap_lang_argument', isEdit: false })).toBe(true);
  });
  test('not shown for other types, or when editing', () => {
    expect(showsScoreStepToggle({ kind: 'act_writing', isEdit: false })).toBe(false);
    expect(showsScoreStepToggle({ kind: null, isEdit: false })).toBe(false);
    expect(showsScoreStepToggle({ kind: 'ap_lang_synthesis', isEdit: true })).toBe(false);
  });
});
