/**
 * AP Lang: Rhetorical Analysis Essay (Brian, Dec 10, 2026), the second of the
 * three AP Lang practice types. Same pattern as Synthesis: one step per part
 * of the essay, a scoring step at the end, no Revision step. The passage sits
 * in the sources column beside the student's document.
 *
 * The migration `20261210200200_ap_lang_rhetorical_analysis_assignment_type`
 * is generated from this file and a test keeps the two in step.
 */
import {
  AP_LANG_RHETORICAL_ANALYSIS_DESCRIPTION,
  AP_LANG_RHETORICAL_ANALYSIS_LAYER,
  AP_LANG_RHETORICAL_ANALYSIS_STEPS,
  AP_LANG_UNIVERSAL_BLOCK,
} from './ap-lang-rhetorical-analysis-text';
import { buildApLangTypeSeed } from './ap-lang-type-seed';

/** Must match AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND in the web app. */
export const AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND =
  'ap_lang_rhetorical_analysis';

export const AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_ID =
  'caplangrhetanalysis000000';

export const AP_LANG_RHETORICAL_ANALYSIS_MIGRATION =
  '20261210200200_ap_lang_rhetorical_analysis_assignment_type';

export const AP_LANG_RHETORICAL_ANALYSIS_SEED = buildApLangTypeSeed({
  id: AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_ID,
  kind: AP_LANG_RHETORICAL_ANALYSIS_ASSIGNMENT_TYPE_KIND,
  title: 'AP Lang: Rhetorical Analysis Essay',
  description: AP_LANG_RHETORICAL_ANALYSIS_DESCRIPTION,
  position: 9,
  tutorInstructions: `${AP_LANG_UNIVERSAL_BLOCK}\n\n${AP_LANG_RHETORICAL_ANALYSIS_LAYER}`,
  steps: AP_LANG_RHETORICAL_ANALYSIS_STEPS,
  idPrefixes: {
    module: 'caplangramod',
    instruction: 'caplangrains',
    button: 'caplangrabtn',
  },
  migrationName: AP_LANG_RHETORICAL_ANALYSIS_MIGRATION,
  sourceFile: 'ap-lang-rhetorical-analysis-assignment-type-data.ts',
});
