import { describe, expect, test } from 'bun:test';
import {
  ACAP_SELECTED_RESPONSE_SAMPLE_STEMS,
  ACAP_TDW_LIBRARY,
  ACAP_TDW_STATE_SAMPLES,
  acapTdwLibraryPrompt,
  buildAcapTdwLibraryView,
} from './acap-tdw-library';
import { ACAP_TDW_GRADES, ACAP_TDW_MODES } from './acap-tdw-rubrics';

describe('ACAP TDW starter library', () => {
  test('every mode has a task for grades 6, 7, and 8', () => {
    for (const mode of ACAP_TDW_MODES) {
      const grades = new Set(
        ACAP_TDW_LIBRARY.filter((e) => e.mode === mode).map((e) => e.grade)
      );
      for (const grade of ACAP_TDW_GRADES) expect(grades.has(grade)).toBe(true);
    }
  });

  test('ids are unique', () => {
    const ids = ACAP_TDW_LIBRARY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('the prompt holds the grade, the task, and every passage in full', () => {
    for (const entry of ACAP_TDW_LIBRARY) {
      const prompt = acapTdwLibraryPrompt(entry);
      expect(prompt).toContain(`Grade ${entry.grade}`);
      expect(prompt).toContain(entry.task);
      for (const passage of entry.passages) {
        expect(prompt).toContain(passage.text);
      }
    }
  });

  test('tasks use the state wording: evidence from the passage', () => {
    for (const entry of ACAP_TDW_LIBRARY) {
      if (entry.mode === 'narrative') {
        expect(entry.task).toContain('Use details from the passage');
      } else {
        expect(entry.task).toMatch(/Use evidence from (the passage|both passages)/);
      }
      if (entry.passages.length > 1) expect(entry.task).toContain('both passages');
    }
  });

  test('grade 8 argument tasks ask for a counterclaim; grade 7 for an opposing claim', () => {
    for (const entry of ACAP_TDW_LIBRARY.filter((e) => e.mode === 'argument')) {
      if (entry.grade === 8) expect(entry.task).toContain('counterclaim');
      if (entry.grade === 7) expect(entry.task).toContain('opposing claim');
    }
  });

  test('passages stay practice length and use no em dashes', () => {
    for (const entry of ACAP_TDW_LIBRARY) {
      const words = entry.passages
        .map((p) => p.text.split(/\s+/).length)
        .reduce((a, b) => a + b, 0);
      expect(words).toBeGreaterThan(300);
      expect(words).toBeLessThan(900);
      expect(acapTdwLibraryPrompt(entry)).not.toContain('—');
    }
  });

  test('state samples and later-phase stems cite ALSDE', () => {
    expect(ACAP_TDW_STATE_SAMPLES.map((s) => s.grade)).toEqual([6, 7, 8]);
    for (const sample of ACAP_TDW_STATE_SAMPLES) {
      expect(sample.source.url).toStartWith('https://www.alabamaachieves.org/');
    }
    expect(ACAP_SELECTED_RESPONSE_SAMPLE_STEMS.length).toBeGreaterThan(10);
  });

  test('the page view lists only the mode it is for', () => {
    const view = buildAcapTdwLibraryView('narrative');
    expect(view.entries.length).toBeGreaterThanOrEqual(3);
    expect(view.rubricSources.length).toBe(2);
    expect(view.entries.every((e) => e.prompt.includes(e.task))).toBe(true);
  });
});
