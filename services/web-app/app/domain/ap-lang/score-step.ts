import { isApLangAssignmentTypeKind } from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';

/**
 * The final "Score my Essay" step on each AP Lang type (Brian, Dec 11, 2026).
 * Teachers can turn it off per assignment; it is on by default. The ids are
 * the seeded module ids in packages/prisma/scripts/ap-lang-*-data.ts.
 */
export const AP_LANG_SCORE_STEP_MODULE_IDS: ReadonlySet<string> = new Set([
  'caplangsynmod000000000007',
  'caplangramod0000000000006',
  'caplangargmod000000000007',
]);

export const SCORE_STEP_ENABLED_FIELD = 'scoreStepEnabled';

/** Whether this module is hidden for an assignment with the step turned off. */
export function isHiddenScoreStep(
  moduleId: string,
  scoreStepEnabled: boolean | null | undefined
): boolean {
  return scoreStepEnabled === false && AP_LANG_SCORE_STEP_MODULE_IDS.has(moduleId);
}

/** The builder offers the toggle when creating an AP Lang assignment. */
export function showsScoreStepToggle({
  kind,
  isEdit,
}: {
  kind: string | null | undefined;
  isEdit: boolean;
}): boolean {
  return !isEdit && isApLangAssignmentTypeKind(kind);
}

/** Reads the toggle from a create form. Missing means on. */
export function parseScoreStepEnabled(formData: FormData): boolean {
  return formData.get(SCORE_STEP_ENABLED_FIELD) !== 'false';
}

type CmsWithModuleList = {
  assignmentModule?: {
    assignmentType?: { assignmentModules: Array<{ id: string }> } | null;
  } | null;
};

/** Drops a hidden score step from a session's step list, for navigation. */
export function withoutHiddenScoreStep<T extends CmsWithModuleList | null>(
  cms: T,
  scoreStepEnabled: boolean | null | undefined
): T {
  const type = cms?.assignmentModule?.assignmentType;
  if (!cms || !type || scoreStepEnabled !== false) return cms;
  return {
    ...cms,
    assignmentModule: {
      ...cms.assignmentModule,
      assignmentType: {
        ...type,
        assignmentModules: type.assignmentModules.filter(
          (m) => !isHiddenScoreStep(m.id, scoreStepEnabled)
        ),
      },
    },
  };
}
