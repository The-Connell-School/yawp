/**
 * The ten ACAP Text-Dependent Writing types (Brian, Dec 18, 2026), built from
 * the paste packs for the Fairfield (C.J. Donald Middle) pilot.
 *
 * Scaffolded (weeks 1 to 8): Argument split by grade (the platform can't hide
 * a module by grade, and grades 7 and 8 score the other side), plus one
 * Informative and one Narrative type for grades 6 to 8.
 * Practice tests (test weeks): the same five, written in one sitting, with
 * the matching pack's Tutor text plus the one-sitting layer.
 *
 * Each type's General Tutor Instructions are Part 1 (universal), Part 1B (the
 * ACAP layer), and for practice tests Part A, in one box, as the packs say.
 * Rubric and Grading Assistant text are in grading.ts; the web app turns
 * them into each kind's default rubric (acap-tdw-assignment-types.ts).
 */
import { ACAP_TDW_ARGUMENT_GRADE_6_PACK } from './argument-grade-6';
import { ACAP_TDW_ARGUMENT_GRADE_7_PACK } from './argument-grade-7';
import { ACAP_TDW_ARGUMENT_GRADE_8_PACK } from './argument-grade-8';
import { ACAP_TDW_INFORMATIVE_PACK } from './informative';
import { ACAP_TDW_NARRATIVE_PACK } from './narrative';
import { ACAP_TDW_PRACTICE_TEST_PACK } from './practice-test';
import type { AcapTdwTypeSeedConfig } from './seed';
import type { AcapTdwGradingKey, AcapTdwPack } from './types';
import { ACAP_TDW_UNIVERSAL_TUTOR_BLOCK } from './universal-tutor';

export const ACAP_TDW_MIGRATION = '20261218150000_acap_tdw_assignment_types';

export type AcapTdwMode = 'argument' | 'informative' | 'narrative';

export type AcapTdwTypeDefinition = {
  readonly kind: string;
  readonly id: string;
  readonly title: string;
  readonly mode: AcapTdwMode;
  /** Argument types are one grade each; Informative and Narrative cover 6 to 8. */
  readonly grades: readonly (6 | 7 | 8)[];
  readonly practiceTest: boolean;
  /** Which pack's rubric and Grading Assistant this type grades with. */
  readonly gradingKey: AcapTdwGradingKey;
  readonly pack: AcapTdwPack;
  readonly seed: AcapTdwTypeSeedConfig;
};

const MODE_ADJECTIVE: Record<AcapTdwMode, string> = {
  argument: 'argumentative',
  informative: 'informative',
  narrative: 'narrative',
};

function scaffoldedSeed(input: {
  id: string;
  kind: string;
  title: string;
  position: number;
  idCode: string;
  pack: AcapTdwPack;
}): AcapTdwTypeSeedConfig {
  return {
    id: input.id,
    kind: input.kind,
    title: input.title,
    description: input.pack.description,
    position: input.position,
    idCode: input.idCode,
    tutorInstructions: `${ACAP_TDW_UNIVERSAL_TUTOR_BLOCK}\n\n${input.pack.layer}`,
    modules: input.pack.modules.map((module) => ({
      title: module.title,
      description: module.description,
      tutorInstructions: module.tutorInstructions,
      steps: module.steps.map((step) => ({
        title: step.title,
        prompt: step.welcome,
        tutorInstructions: step.tutorInstructions,
        showChatButton: step.showChatButton,
      })),
    })),
  };
}

function practiceTestSeed(input: {
  id: string;
  kind: string;
  title: string;
  position: number;
  idCode: string;
  mode: AcapTdwMode;
  pack: AcapTdwPack;
}): AcapTdwTypeSeedConfig {
  const test = ACAP_TDW_PRACTICE_TEST_PACK;
  return {
    id: input.id,
    kind: input.kind,
    title: input.title,
    description: test.descriptionTemplate.replace(
      '[argumentative / informative / narrative]',
      MODE_ADJECTIVE[input.mode]
    ),
    position: input.position,
    idCode: input.idCode,
    tutorInstructions: `${ACAP_TDW_UNIVERSAL_TUTOR_BLOCK}\n\n${input.pack.layer}\n\n${test.layer}`,
    modules: [
      {
        title: test.moduleTitle,
        description: test.moduleDescription,
        tutorInstructions: test.moduleTutorInstructions,
        steps: test.steps.map((step) => ({
          title: step.title,
          prompt:
            input.mode === 'narrative' && step.narrativeWelcome
              ? step.narrativeWelcome
              : step.welcome,
          tutorInstructions: step.tutorInstructions,
          showChatButton: true,
        })),
      },
    ],
  };
}

type Base = {
  key: AcapTdwGradingKey;
  mode: AcapTdwMode;
  grades: readonly (6 | 7 | 8)[];
  pack: AcapTdwPack;
  label: string;
};

const BASES: readonly Base[] = [
  { key: 'argument_g6', mode: 'argument', grades: [6], pack: ACAP_TDW_ARGUMENT_GRADE_6_PACK, label: 'Argument, Grade 6' },
  { key: 'argument_g7', mode: 'argument', grades: [7], pack: ACAP_TDW_ARGUMENT_GRADE_7_PACK, label: 'Argument, Grade 7' },
  { key: 'argument_g8', mode: 'argument', grades: [8], pack: ACAP_TDW_ARGUMENT_GRADE_8_PACK, label: 'Argument, Grade 8' },
  { key: 'informative', mode: 'informative', grades: [6, 7, 8], pack: ACAP_TDW_INFORMATIVE_PACK, label: 'Informative' },
  { key: 'narrative', mode: 'narrative', grades: [6, 7, 8], pack: ACAP_TDW_NARRATIVE_PACK, label: 'Narrative' },
];

/** Short codes for the 25-character ids: a6 a7 a8 in na. */
const CODE: Record<AcapTdwGradingKey, string> = {
  argument_g6: 'a6',
  argument_g7: 'a7',
  argument_g8: 'a8',
  informative: 'in',
  narrative: 'na',
};

const ID_NAME: Record<AcapTdwGradingKey, string> = {
  argument_g6: 'arggrade6',
  argument_g7: 'arggrade7',
  argument_g8: 'arggrade8',
  informative: 'informative',
  narrative: 'narrative',
};

function typeId(prefix: string, key: AcapTdwGradingKey) {
  return `c${prefix}${ID_NAME[key]}`.padEnd(25, '0');
}

export const ACAP_TDW_TYPES: readonly AcapTdwTypeDefinition[] = [
  ...BASES.map((base, index): AcapTdwTypeDefinition => {
    const kind = `acap_tdw_${base.key}`;
    const id = typeId('acaptdw', base.key);
    const title = `ACAP TDW: ${base.label}`;
    return {
      kind,
      id,
      title,
      mode: base.mode,
      grades: base.grades,
      practiceTest: false,
      gradingKey: base.key,
      pack: base.pack,
      seed: scaffoldedSeed({
        id,
        kind,
        title,
        position: 20 + index,
        idCode: `acapt${CODE[base.key]}`,
        pack: base.pack,
      }),
    };
  }),
  ...BASES.map((base, index): AcapTdwTypeDefinition => {
    const kind = `acap_practice_${base.key}`;
    const id = typeId('acappractest', base.key);
    const title = `ACAP Practice Test: ${base.label}`;
    return {
      kind,
      id,
      title,
      mode: base.mode,
      grades: base.grades,
      practiceTest: true,
      gradingKey: base.key,
      pack: base.pack,
      seed: practiceTestSeed({
        id,
        kind,
        title,
        position: 25 + index,
        idCode: `acapp${CODE[base.key]}`,
        mode: base.mode,
        pack: base.pack,
      }),
    };
  }),
];

export const ACAP_TDW_SEEDS: readonly AcapTdwTypeSeedConfig[] = ACAP_TDW_TYPES.map(
  (type) => type.seed
);
