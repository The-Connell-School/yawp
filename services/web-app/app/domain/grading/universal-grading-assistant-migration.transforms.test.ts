import { describe, expect, test } from 'bun:test';
import catalog from '~/domain/rubrics/__fixtures__/prod-rubric-catalog.json';
import {
  GALS_LEGACY_EMBEDDED_READING_LINES,
  countOccurrences,
  typeReadingLevelLine,
} from './universal-grading-assistant-block';
import {
  applyMigrationFixture,
  applyPresetOnlyAssignmentTypeMigration,
  rollbackMigrationFixture,
  rollbackPresetOnlyAssignmentTypeMigration,
  PRESET_UNIFIED_BY_KIND,
} from './universal-grading-assistant-migration.transforms';

const galsCatalog = catalog.libraryRubrics.find(
  (row) => row.name === 'gals-claims'
)!;
const galsOriginal = (
  galsCatalog.schemaJson as { promptConfig: { gradingInstructions: string } }
).promptConfig.gradingInstructions;

describe('universal GA migration transforms', () => {
  test('removes the real GALS embedded reading sentence and keeps one standard reading-level line', () => {
    expect(galsOriginal).toContain(GALS_LEGACY_EMBEDDED_READING_LINES[0]);
    const migrated = applyMigrationFixture(galsOriginal, {
      rubricName: 'gals-claims',
    });
    expect(migrated).not.toContain(GALS_LEGACY_EMBEDDED_READING_LINES[0]);
    expect(migrated).toContain(typeReadingLevelLine('3rd to 5th'));
    expect(countOccurrences(migrated, typeReadingLevelLine('3rd to 5th'))).toBe(
      1
    );
    const rolledBack = rollbackMigrationFixture(migrated, {
      rubricName: 'gals-claims',
      originalInstructions: galsOriginal,
    });
    expect(rolledBack).toBe(galsOriginal);
  });

  test('preset-only thesis and five-paragraph rows round-trip', () => {
    for (const kind of ['thesis_driven_essay', 'five_paragraph_essay'] as const) {
      const before = {
        kind,
        gradingPromptConfigJson: {
          instructionsPreset: 'legacy_thesis_driven_essay',
        },
      };
      const migrated = applyPresetOnlyAssignmentTypeMigration(before);
      expect(migrated.gradingInstructions).toBe(PRESET_UNIFIED_BY_KIND[kind]);
      expect(migrated.instructionsPreset).toBeUndefined();
      const rolled = rollbackPresetOnlyAssignmentTypeMigration({
        kind,
        gradingPromptConfigJson: migrated,
      });
      expect(rolled).toEqual(before.gradingPromptConfigJson);
    }
  });

  test('class-starter library text round-trips through apply and rollback', () => {
    const original =
      'You are reading a Class Starter entry: short exploratory writing.\n\nJudge engagement only.';
    const migrated = applyMigrationFixture(original, {
      rubricName: 'class-starter-engagement',
    });
    expect(migrated.startsWith('UNIVERSAL GRADING ASSISTANT INSTRUCTIONS')).toBe(
      true
    );
    expect(migrated).toContain(typeReadingLevelLine('9th'));
    const rolled = rollbackMigrationFixture(migrated, {
      rubricName: 'class-starter-engagement',
    });
    expect(rolled).toBe(original);
  });

  test('five-paragraph preset unified text uses an 8th grade reading-level line', () => {
    expect(PRESET_UNIFIED_BY_KIND.five_paragraph_essay).toContain(
      typeReadingLevelLine('8th')
    );
    expect(PRESET_UNIFIED_BY_KIND.five_paragraph_essay).toContain('an 8th');
    expect(PRESET_UNIFIED_BY_KIND.five_paragraph_essay).not.toContain('a 8th');
  });
});