import { describe, expect, test } from 'bun:test';
import {
  ACAP_WRITERS_CHECKLIST,
  acapTdwAssignmentTypeContent,
} from './acap-tdw-module-data';
import { UNIVERSAL_TUTOR_BLOCK } from './universal-tutor-block';
import { ACAP_TDW_MODES } from '../../../services/web-app/app/domain/assignment-types/acap-tdw-rubrics';
import { parseOrganizationArgs } from './seed-acap-tdw-assignment-types';

const STOCK_PRAISE = ['Great job', 'Nice work', 'Awesome', 'Amazing'];

describe('ACAP TDW assignment type content', () => {
  for (const mode of ACAP_TDW_MODES) {
    const content = acapTdwAssignmentTypeContent(mode);
    const steps = content.modules.flatMap((m) => m.steps);
    const last = content.modules[content.modules.length - 1];

    test(`${mode}: General Tutor Instructions start with the universal block`, () => {
      expect(content.tutorInstructions.startsWith(UNIVERSAL_TUTOR_BLOCK)).toBe(true);
      expect(content.tutorInstructions).toContain('ACAP TEXT-DEPENDENT WRITING');
      expect(content.tutorInstructions).toContain('ANALYZE, DON\'T RETELL');
    });

    test(`${mode}: starts with a welcome and ends with Clean It Up and the Writer's Checklist`, () => {
      expect(steps[0].title).toBe('Welcome');
      const cleanUp = last.steps[last.steps.length - 1];
      expect(cleanUp.title).toBe('Clean It Up');
      for (const line of ACAP_WRITERS_CHECKLIST) {
        expect(cleanUp.tutorInstructions).toContain(line);
      }
      expect(cleanUp.tutorInstructions).toContain('REGISTER MODE: POLISHED');
    });

    test(`${mode}: drafting until the last module, polished in it`, () => {
      for (const module of content.modules.slice(0, -1)) {
        expect(module.tutorInstructions).toContain('DRAFTING');
      }
      expect(last.tutorInstructions).toContain('POLISHED');
    });

    test(`${mode}: positions run 1..n`, () => {
      content.modules.forEach((module, index) => {
        expect(module.position).toBe(index + 1);
        module.steps.forEach((step, stepIndex) =>
          expect(step.position).toBe(stepIndex + 1)
        );
      });
    });

    test(`${mode}: student-facing text has no em dashes or stock praise`, () => {
      for (const step of steps) {
        expect(step.prompt).not.toContain('—');
        expect(step.tutorInstructions).not.toContain('—');
        for (const phrase of STOCK_PRAISE) expect(step.prompt).not.toContain(phrase);
      }
      expect(content.description).not.toContain('—');
    });
  }

  test('argument has a counterclaim step that reads the grade', () => {
    const steps = acapTdwAssignmentTypeContent('argument').modules.flatMap((m) => m.steps);
    const counter = steps.find((s) => s.title === 'Counterclaim');
    expect(counter?.tutorInstructions).toContain('Grade 6, or no grade named');
    expect(counter?.tutorInstructions).toContain('counterclaims and reasons');
  });

  test('--org arguments are collected in order', () => {
    expect(parseOrganizationArgs(['--org', 'a', '--org', 'b', '--x'])).toEqual(['a', 'b']);
    expect(parseOrganizationArgs([])).toEqual([]);
  });
});
