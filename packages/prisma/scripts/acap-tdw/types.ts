/** One step of an ACAP pack module: the student's welcome message and the step's Tutor box. */
export type AcapTdwStepText = {
  readonly title: string;
  /** Off only on the Welcome step, which has no writing (the packs' PASTE MAP). */
  readonly showChatButton: boolean;
  readonly welcome: string;
  readonly tutorInstructions: string;
};

export type AcapTdwModuleText = {
  readonly title: string;
  /** Teacher-facing. */
  readonly description: string;
  /** The module box: the DRAFTING or POLISHED register line. */
  readonly tutorInstructions: string;
  readonly steps: readonly AcapTdwStepText[];
};

/** One rubric category, in the state's words, with one score point per band. */
export type AcapTdwRubricCategoryText = {
  readonly label: string;
  readonly weight: number;
  readonly maxScore: number;
  readonly grammarHighlighting: boolean;
  readonly description: string;
  readonly scorePoints: Readonly<Record<number, string>>;
};

/** A scaffolded ACAP pack's description, Part 1B (the ACAP layer), and Part 2 (modules). */
export type AcapTdwPack = {
  readonly description: string;
  readonly layer: string;
  readonly modules: readonly AcapTdwModuleText[];
};

/** The five scaffolded packs; each practice test grades like its pack. */
export type AcapTdwGradingKey =
  | 'argument_g6'
  | 'argument_g7'
  | 'argument_g8'
  | 'informative'
  | 'narrative';

/** A pack's Part 3 (rubric) and Part 4 (Grading Assistant). */
export type AcapTdwGrading = {
  readonly rubric: readonly AcapTdwRubricCategoryText[];
  /** Part 4 as pasted, which opens with its own copy of the universal block. */
  readonly gradingAssistant: string;
};

export type AcapTdwPracticeTestStepText = {
  readonly title: string;
  readonly welcome: string;
  /** The narrative version of the welcome, where the pack has one. */
  readonly narrativeWelcome?: string;
  readonly tutorInstructions: string;
};

/** The one-sitting pack: Part A (layer) and Part B (one module, two steps). */
export type AcapTdwPracticeTestPack = {
  readonly descriptionTemplate: string;
  readonly layer: string;
  readonly moduleTitle: string;
  readonly moduleDescription: string;
  readonly moduleTutorInstructions: string;
  readonly steps: readonly AcapTdwPracticeTestStepText[];
};
