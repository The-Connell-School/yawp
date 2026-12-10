/**
 * AP Lang: Argument Essay (Brian, Dec 10, 2026), the third of the three AP
 * Lang practice types. Same pattern as Synthesis: one step per part of the
 * essay, a scoring step at the end, no Revision step. No sources: the student
 * brings evidence from reading, history, current events, and experience.
 *
 * The migration `20261210200300_ap_lang_argument_assignment_type` is
 * generated from this file and a test keeps the two in step.
 */
import {
  AP_LANG_ARGUMENT_DESCRIPTION,
  AP_LANG_ARGUMENT_LAYER,
  AP_LANG_ARGUMENT_STEPS,
} from './ap-lang-argument-text';
import { AP_LANG_SYNTHESIS_UNIVERSAL_BLOCK } from './ap-lang-synthesis-text';
import { buildApLangTypeSeed } from './ap-lang-type-seed';

/** Must match AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND in the web app. */
export const AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND = 'ap_lang_argument';

export const AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_ID = 'caplangargument0000000000';

export const AP_LANG_ARGUMENT_MIGRATION =
  '20261210200300_ap_lang_argument_assignment_type';

export const AP_LANG_ARGUMENT_SEED = buildApLangTypeSeed({
  id: AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_ID,
  kind: AP_LANG_ARGUMENT_ASSIGNMENT_TYPE_KIND,
  title: 'AP Lang: Argument Essay',
  description: AP_LANG_ARGUMENT_DESCRIPTION,
  position: 10,
  tutorInstructions: `${AP_LANG_SYNTHESIS_UNIVERSAL_BLOCK}\n\n${AP_LANG_ARGUMENT_LAYER}`,
  steps: AP_LANG_ARGUMENT_STEPS,
  idPrefixes: {
    module: 'caplangargmod',
    instruction: 'caplangargins',
    button: 'caplangargbtn',
  },
  migrationName: AP_LANG_ARGUMENT_MIGRATION,
  sourceFile: 'ap-lang-argument-assignment-type-data.ts',
});
