// The Alabama ACAP Summative Text-Dependent Writing (TDW) rubrics, grades 6 to 8.
//
// Built for the Fairfield City Schools pilot at C.J. Donald Middle (Brian,
// Dec 9, 2026): "I really want this to be specific to ACAP and the rubric for
// ACAP." Every descriptor below is the state's own wording, quoted from the
// ALSDE rubrics (labeled "Draft, September 2021", still the current ones for
// the 2021 Course of Study). Do not paraphrase them; a teacher should be able
// to hold this page next to the state PDF and see the same words.
//
// Sources (Alabama State Department of Education, alabamaachieves.org):
//   Argument, grade 6: ASMT_2022131_2022ACAPSummativeTDWGrade6ArgumentativeRubric_V1.0.pdf
//   Argument, grade 7: ASMT_2022131_2022ACAPSummativeTDWGrade7ArgumentativeRubric_V1.0.pdf
//   Argument, grade 8: ASMT_2022131_2022ACAPSummativeTDWGrade8ArgumentativeRubric_V1.0.pdf
//   Informative/explanatory, grades 6-8:
//     ASMT_2022131_2022_2022ACAPSummativeTDWGrades6-8Informative-ExplanatoryRubric_V1.0.pdf
//   Narrative, grade 6: ASMT_2022131_2022ACAPSummativeTDWGrade6NarrativeRubric_V1.0.pdf
//   Narrative, grades 7-8: ASMT_2022131_2022_2022ACAPSummativeTDWGrades7-8NarrativeRubric_V1.0.pdf
//
// The score is the state's: Purpose/Organization 0-4, Evidence/Elaboration
// (Development/Elaboration for narrative) 0-4, Conventions 0-2, ten points in
// all. Each category's bands are its score points, so the Grading Assistant
// picks a whole score point and the weighted percentage is exactly the
// student's points out of 10 (weights 0.4 / 0.4 / 0.2).

import type {
  PromptConfigData,
  RubricCategory,
  RubricData,
  RubricScoreBand,
  ScoringScaleData,
} from '~/domain/assignment-types/assignment-type-rubric.shared';

export const ACAP_TDW_MODES = ['argument', 'informative', 'narrative'] as const;
export type AcapTdwMode = (typeof ACAP_TDW_MODES)[number];

export const ACAP_TDW_GRADES = [6, 7, 8] as const;
export type AcapTdwGrade = (typeof ACAP_TDW_GRADES)[number];

export const ACAP_TDW_KIND: Record<AcapTdwMode, string> = {
  argument: 'acap_tdw_argument',
  informative: 'acap_tdw_informative',
  narrative: 'acap_tdw_narrative',
};

export const ACAP_TDW_TITLE: Record<AcapTdwMode, string> = {
  argument: 'ACAP TDW: Argument',
  informative: 'ACAP TDW: Informative',
  narrative: 'ACAP TDW: Narrative',
};

export const ACAP_TDW_MAX_POINTS = 10;

/** The ACAP TDW mode for an assignment type's kind, or null for any other type. */
export function acapTdwModeForKind(
  kind: string | null | undefined
): AcapTdwMode | null {
  if (!kind) return null;
  return (
    ACAP_TDW_MODES.find((mode) => ACAP_TDW_KIND[mode] === kind) ?? null
  );
}

export const ACAP_TDW_RUBRIC_SOURCE_URLS: Record<
  AcapTdwMode,
  { label: string; url: string }[]
> = {
  argument: [
    {
      label: 'ACAP Summative Grade 6 Argumentative Rubric (ALSDE)',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/02/ASMT_2022131_2022ACAPSummativeTDWGrade6ArgumentativeRubric_V1.0.pdf',
    },
    {
      label: 'ACAP Summative Grade 7 Argumentative Rubric (ALSDE)',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/02/ASMT_2022131_2022ACAPSummativeTDWGrade7ArgumentativeRubric_V1.0.pdf',
    },
    {
      label: 'ACAP Summative Grade 8 Argumentative Rubric (ALSDE)',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/02/ASMT_2022131_2022ACAPSummativeTDWGrade8ArgumentativeRubric_V1.0.pdf',
    },
  ],
  informative: [
    {
      label: 'ACAP Summative Grades 6-8 Informative/Explanatory Rubric (ALSDE)',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/02/ASMT_2022131_2022_2022ACAPSummativeTDWGrades6-8Informative-ExplanatoryRubric_V1.0.pdf',
    },
  ],
  narrative: [
    {
      label: 'ACAP Summative Grade 6 Narrative Rubric (ALSDE)',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/02/ASMT_2022131_2022ACAPSummativeTDWGrade6NarrativeRubric_V1.0.pdf',
    },
    {
      label: 'ACAP Summative Grades 7 and 8 Narrative Rubric (ALSDE)',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/02/ASMT_2022131_2022_2022ACAPSummativeTDWGrades7-8NarrativeRubric_V1.0.pdf',
    },
  ],
};

export const ACAP_TDW_SCORING_SCALE: ScoringScaleData = {
  // Raw score points. The bands on each category govern the grade; this range
  // is only what a category without bands would fall back to.
  type: 'rubric_points',
  minScore: 0,
  maxScore: 4,
  step: 1,
};

type ScorePointText = Record<0 | 1 | 2 | 3 | 4, string[]>;
type ConventionsPointText = Record<0 | 1 | 2, string[]>;

function bandsFrom(
  text: Partial<Record<number, string[]>>,
  maxScore: number
): RubricScoreBand[] {
  const bands: RubricScoreBand[] = [];
  for (let score = 0; score <= maxScore; score += 1) {
    const bullets = text[score];
    if (!bullets) throw new Error(`acap_tdw_rubric_missing_score_${score}`);
    bands.push({
      min: score,
      max: score,
      label: `${score}`,
      description: bullets.join('; '),
    });
  }
  return bands;
}

// ---------------------------------------------------------------------------
// Purpose/Organization
// ---------------------------------------------------------------------------

/** Grade 6 argument. Grades 7 and 8 add one bullet each (below). */
export const ARGUMENT_PURPOSE_ORGANIZATION: ScorePointText = {
  4: [
    'has a claim that is introduced and clearly conveyed; the controlling idea is strongly maintained for the purpose, audience, and task',
    'shows skillful use of varied and appropriate transitional words and phrases to link and/or differentiate ideas',
    'has strong organizational structure, including an effective introduction and conclusion',
    'has logical development of ideas from beginning to end with strong, effective connections between and among ideas',
  ],
  3: [
    'has a claim that is mostly clear; the controlling idea is adequately maintained for the purpose, audience, and task',
    'shows adequate use of varied transitional words and phrases to link and/or differentiate ideas',
    'has evident organizational structure, including an adequate introduction and conclusion',
    'has adequate development of ideas from beginning to end with appropriate connections between and among ideas',
  ],
  2: [
    'has a claim that may be somewhat unclear; the controlling idea may be insufficiently maintained for the purpose, audience, and task',
    'shows limited or simplistic use of transitional words and phrases to link and/or differentiate ideas',
    'has inconsistent organizational structure; the introduction or conclusion, if present, may be weak',
    'has inconsistent development of ideas from beginning to end with unclear connections between and among ideas',
  ],
  1: [
    'has a claim that may be confusing or vague; the response may be too brief; the controlling idea is minimal and may drift from the purpose, audience, or task',
    'shows minimal or no use of transitional words and phrases to link and/or differentiate ideas',
    'has minimal organizational structure; the introduction and/or conclusion may be absent',
    'has limited development of ideas with some unrelated or irrelevant content; ideas may be sequenced arbitrarily',
  ],
  0: [
    'has a claim that may be unclear or absent',
    'may have no observable organizational structure',
  ],
};

/** The bullet grade 7 adds to Purpose/Organization. */
export const ARGUMENT_GRADE_7_OPPOSING_CLAIMS: Record<1 | 2 | 3 | 4, string> = {
  4: 'uses alternate or opposing claims that are effectively acknowledged',
  3: 'uses alternate or opposing claims that are adequately acknowledged',
  2: 'uses alternate or opposing claims that are minimally acknowledged',
  1: 'uses alternate or opposing claims that are confusing or not acknowledged',
};

/** The bullet grade 8 adds to Purpose/Organization. */
export const ARGUMENT_GRADE_8_COUNTERCLAIMS: Record<1 | 2 | 3 | 4, string> = {
  4: 'uses counterclaims and reasons that are clearly and effectively presented',
  3: 'uses counterclaims and reasons that are adequately presented',
  2: 'uses counterclaims and reasons that are minimally presented',
  1: 'uses counterclaims that are confusingly presented or absent',
};

export const INFORMATIVE_PURPOSE_ORGANIZATION: ScorePointText = {
  4: [
    // "of topic" is the state's wording as published.
    'has a central idea of topic that is clearly conveyed; the focus is strongly maintained for the purpose, audience, and task',
    'shows skillful use of varied and appropriate transitional words and phrases to link and/or differentiate ideas',
    'has strong organizational structure, including an effective introduction and conclusion',
    'has logical progression of ideas from beginning to end with strong, effective connections between and among ideas',
  ],
  3: [
    'has a central idea of topic that is mostly clear; the focus is adequately maintained for the purpose, audience, and task',
    'shows adequate use of varied transitional words and phrases to link and/or differentiate ideas',
    'has evident organizational structure, including an adequate introduction and conclusion',
    'has adequate progression of ideas from beginning to end with appropriate connections between and among ideas',
  ],
  2: [
    'has a central idea of topic that may be somewhat unclear; the focus may be insufficiently maintained for the purpose, audience, and task',
    'shows limited or simplistic use of transitional words and phrases to link and/or differentiate ideas',
    'has inconsistent organizational structure; the introduction or conclusion, if present, may be weak or ineffective',
    'has inconsistent progression of ideas from beginning to end with unclear connections between and among ideas',
  ],
  1: [
    'has a central idea of topic that may be confusing or vague; the response may be too brief; the focus may drift from the purpose, audience, or task',
    'shows minimal or no use of transitional words and phrases to link and/or differentiate ideas',
    'has minimal organizational structure; the introduction and/or conclusion may be absent',
    'has limited progression of ideas with some unrelated or irrelevant content; ideas may be sequenced arbitrarily',
  ],
  0: [
    'has a central idea of topic that is absent; the focus may be absent',
    'may have no observable organizational structure',
  ],
};

/** Grades 7 and 8. Grade 6 differs only in "has clear plot" at score 3. */
export const NARRATIVE_PURPOSE_ORGANIZATION: ScorePointText = {
  4: [
    'has a clear, logical, and effective plot that creates a sense of completeness and coherence',
    'effectively establishes and maintains point of view, conflict, and setting; effectively develops narrator/characters',
    'effectively uses varied transitional words/phrases to clarify relationships between and among ideas and events',
    'has clear, coherent organizational structure of sequence of events',
    'has an effective opening and closing',
  ],
  3: [
    'has a clear plot that has a sense of completeness; some events may be loosely related',
    'adequately establishes and maintains point of view, conflict, and setting; develops narrator/characters',
    'adequately uses varied transitional words/phrases to clarify relationships between and among ideas and events',
    'has evident organizational structure of sequence of events',
    'has an adequate opening and closing',
  ],
  2: [
    'has an inconsistent plot that may have lapses and minor drift in focus',
    'establishes and inconsistently maintains point of view, conflict, and setting; inconsistently develops narrator/characters',
    'inconsistently uses varied transitional words/phrases to clarify relationships between and among ideas and events',
    'has inconsistent organizational structure with weak sequence of events',
    'has an ineffective or weak opening and/or closing',
  ],
  1: [
    'has a brief, confusing, and/or vague plot with little focus',
    'minimally or vaguely establishes point of view, conflict, and/or setting; minimally develops narrator/characters',
    'uses few or no appropriate transitional words/phrases',
    'has minimal organizational structure of sequence of events',
    'has a confusing or vague opening and/or closing',
  ],
  0: [
    'has little or no plot with only a series of events',
    'has no observable organizational structure of sequence of events',
    'has no opening and/or closing',
  ],
};

// ---------------------------------------------------------------------------
// Evidence/Elaboration and Development/Elaboration
// ---------------------------------------------------------------------------

export const ARGUMENT_EVIDENCE_ELABORATION: ScorePointText = {
  4: [
    'includes comprehensive, relevant evidence from source material that is skillfully integrated',
    'demonstrates comprehensive understanding with skillful, logical reasoning using thorough evidence from sources; elaborative support may include (but is not limited to) relevant facts, experiences, descriptions, quotations, specific details, and examples',
    'uses vocabulary/word choice that is varied, precise, and highly appropriate for the audience and purpose',
    'uses varied sentence structure throughout the response that demonstrates syntactic fluency and successfully engages the audience',
    'demonstrates effective and appropriate style and tone that are relevant to the task and purpose',
  ],
  3: [
    'includes adequate, relevant evidence from source material that is appropriately integrated',
    'demonstrates adequate understanding with some logical reasoning using some evidence from sources; elaborative support may include (but is not limited to) relevant facts, experiences, descriptions, quotations, specific details, and examples',
    'uses vocabulary/word choice that is appropriate for the audience and purpose',
    'uses somewhat varied sentence structure that demonstrates adequate syntactic control and generally engages the audience',
    'demonstrates generally appropriate style and tone',
  ],
  2: [
    'includes some evidence from source material that may be weakly integrated, vague, or repetitive',
    'demonstrates basic understanding with weak or uneven reasoning; may consist primarily of source summary; elaborative techniques may include (but are not limited to) facts, experiences, descriptions, quotations, details, and examples',
    'uses vocabulary/word choice that is simplistic, repetitive, or somewhat ineffective for the audience and purpose',
    'uses limited sentence variety that may partially engage the audience',
    'demonstrates inconsistent or weak appropriate style and tone',
  ],
  1: [
    'includes evidence from source material that is minimal or irrelevant, absent, or incorrectly used',
    'demonstrates minimal understanding with little or no reasoning; attempts at elaborative support may be unclear or confusing',
    'uses vocabulary/word choice that may be limited, vague, or ineffective for the audience and purpose',
    'uses minimal or no sentence variety, demonstrating little or no awareness of the audience',
    'demonstrates little or no evidence of appropriate style and tone',
  ],
  0: [
    'includes no use of source material, facts, or details to support the claim',
    'demonstrates little or no understanding and lacks elaboration',
  ],
};

export const INFORMATIVE_EVIDENCE_ELABORATION: ScorePointText = {
  4: [
    'includes comprehensive, relevant evidence from source material that is skillfully integrated',
    'effectively demonstrates a comprehensive understanding with skillful development using thorough evidence from the text; elaborative support may include (but is not limited to) relevant facts, descriptions, quotations, specific details, and examples',
    'uses vocabulary/word choice that is varied, precise, and highly appropriate for the audience and purpose',
    'uses varied sentence structure throughout the response that demonstrates syntactic fluency and successfully engages the audience',
    'demonstrates effective, formal style and tone that are relevant to the task and purpose',
  ],
  3: [
    'includes adequate, relevant evidence from source material that is generally integrated',
    'demonstrates adequate understanding with development using some evidence from the text; elaborative support may include (but is not limited to) relevant facts, descriptions, quotations, specific details, and examples',
    'uses vocabulary/word choice that is appropriate for the audience and purpose',
    'uses some varied sentence structure that demonstrates adequate syntactic control and generally engages the audience',
    'demonstrates general formal style and tone',
  ],
  2: [
    'includes some evidence from source material that may be weakly integrated, vague, or repetitive',
    'demonstrates basic understanding with weak or uneven development; may consist primarily of source summary; elaborative techniques may include (but are not limited to) facts, descriptions, quotations, details, and examples',
    'uses vocabulary/word choice that is simplistic, repetitive, or somewhat ineffective for the audience and purpose',
    'uses limited sentence variety that may partially engage the audience',
    'demonstrates an inconsistent or weak attempt to create formal style and tone',
  ],
  1: [
    'includes evidence from source material that is minimal, irrelevant, or incorrectly used',
    'demonstrates minimal understanding with little or no relevant development; attempts at elaborative support may be unclear or confusing',
    'uses vocabulary/word choice that may be limited, vague, or ineffective for the audience and purpose',
    'uses minimal or no sentence variety, demonstrating little or no awareness of the audience',
    'demonstrates little or no evidence of formal style and tone',
  ],
  0: [
    'includes no use of source material, facts, or details to support a main idea',
    'demonstrates no understanding and lacks development',
  ],
};

/** Grades 7 and 8. Grade 6 says "such as dialogue" (no pacing). */
export const NARRATIVE_DEVELOPMENT_ELABORATION: ScorePointText = {
  4: [
    'has events, point of view, conflict, characters, and setting that are clearly and effectively developed',
    'includes connections to source material that enhance the narrative',
    'demonstrates effective use of narrative techniques, such as dialogue and pacing, that advance the narrative',
    'shows effective use of sensory details that advance the narrative',
    'uses varied sentence structure throughout the response that demonstrates syntactic fluency and successfully engages the audience',
    'demonstrates effective and appropriate style and tone that are relevant to the task and purpose',
  ],
  3: [
    'has events, point of view, conflict, characters, and setting that are sufficiently developed',
    'includes connections to source material that contribute to the narrative',
    'demonstrates adequate use of narrative techniques, such as dialogue and pacing, that contribute to the narrative',
    'shows adequate use of sensory details that contribute to the narrative',
    'uses somewhat varied sentence structure that demonstrates adequate syntactic control and generally engages the audience',
    'demonstrates generally appropriate style and tone',
  ],
  2: [
    'has events, point of view, conflict, characters, and setting that are inconsistently developed',
    'includes ineffective or vague connections to source material that offer little to the narrative',
    'demonstrates inconsistent use of narrative techniques, such as dialogue and pacing, that contribute somewhat to the narrative',
    'shows inconsistent use of sensory details',
    'uses limited sentence variety that may partially engage the audience',
    'demonstrates inconsistent or weak appropriate style and tone',
  ],
  1: [
    'has events, point of view, conflict, characters, and setting that are vague or confusing',
    'includes attempted connections to source material that disrupt/interfere with the narrative',
    'demonstrates minimal use of narrative techniques, such as dialogue and pacing, that contribute little to the narrative',
    'shows little use of sensory details',
    'uses minimal or no sentence variety, demonstrating little awareness of the audience',
    'demonstrates little or no evidence of appropriate style and tone',
  ],
  0: [
    'includes no connections to source material',
    'demonstrates no use of narrative techniques',
    'shows no use of sensory details',
  ],
};

// ---------------------------------------------------------------------------
// Conventions (the same in every mode and grade)
// ---------------------------------------------------------------------------

export const CONVENTIONS: ConventionsPointText = {
  2: [
    'demonstrates adequate use of correct sentence formation, grammar, usage, and mechanics',
  ],
  1: [
    'demonstrates limited use of correct sentence formation, grammar, usage, and mechanics',
  ],
  0: [
    'demonstrates infrequent use of correct sentence formation, grammar, usage, and mechanics',
  ],
};

export const HOLISTIC_CONVENTIONS_SCORING = [
  'Variety: Scoring considers the range of errors, including errors in sentence formation, grammar, usage, and mechanics.',
  'Severity: Basic errors are more heavily weighted than higher-level errors.',
  'Density: Scoring considers the proportion of errors to the amount of writing done well. This includes the ratio of errors to the length of the piece.',
];

export const NONSCORABLE_RESPONSES = [
  'Unintelligible',
  'In a language other than English',
  'Off-topic',
  'Copied text',
];

// ---------------------------------------------------------------------------
// Rubric data
// ---------------------------------------------------------------------------

function withGradeBullets(
  base: ScorePointText,
  grade7: Record<1 | 2 | 3 | 4, string>,
  grade8: Record<1 | 2 | 3 | 4, string>
): ScorePointText {
  const merged = { ...base };
  for (const score of [1, 2, 3, 4] as const) {
    merged[score] = [
      ...base[score],
      `Grade 7 also: ${grade7[score]}`,
      `Grade 8 also: ${grade8[score]}`,
    ];
  }
  return merged;
}

const conventionsCategory: RubricCategory = {
  key: 'conventions',
  label: 'Conventions',
  weight: 0.2,
  description:
    'Sentence formation, grammar, usage, and mechanics, scored 0 to 2 holistically on the variety, severity, and density of errors.',
  bands: bandsFrom(CONVENTIONS, 2),
  grammarHighlighting: true,
};

export const ACAP_TDW_RUBRICS: Record<AcapTdwMode, RubricData> = {
  argument: {
    categories: [
      {
        key: 'purpose_organization',
        label: 'Purpose/Organization',
        weight: 0.4,
        description:
          'The claim and how well it is maintained, transitions, introduction and conclusion, and the logical development of ideas. Scored 0 to 4. Grade 7 also scores acknowledging alternate or opposing claims; grade 8 also scores counterclaims and reasons.',
        bands: bandsFrom(
          withGradeBullets(
            ARGUMENT_PURPOSE_ORGANIZATION,
            ARGUMENT_GRADE_7_OPPOSING_CLAIMS,
            ARGUMENT_GRADE_8_COUNTERCLAIMS
          ),
          4
        ),
        grammarHighlighting: false,
      },
      {
        key: 'evidence_elaboration',
        label: 'Evidence/Elaboration',
        weight: 0.4,
        description:
          'Relevant evidence from the passage, integrated and explained with logical reasoning rather than summary, plus word choice, sentence variety, and style and tone. Scored 0 to 4.',
        bands: bandsFrom(ARGUMENT_EVIDENCE_ELABORATION, 4),
        grammarHighlighting: false,
      },
      conventionsCategory,
    ],
  },
  informative: {
    categories: [
      {
        key: 'purpose_organization',
        label: 'Purpose/Organization',
        weight: 0.4,
        description:
          'A clear central idea with a maintained focus, transitions, introduction and conclusion, and the logical progression of ideas. Scored 0 to 4.',
        bands: bandsFrom(INFORMATIVE_PURPOSE_ORGANIZATION, 4),
        grammarHighlighting: false,
      },
      {
        key: 'evidence_elaboration',
        label: 'Evidence/Elaboration',
        weight: 0.4,
        description:
          'Relevant evidence from the text, integrated and developed rather than summarized, plus precise word choice, sentence variety, and a formal style and tone. Scored 0 to 4.',
        bands: bandsFrom(INFORMATIVE_EVIDENCE_ELABORATION, 4),
        grammarHighlighting: false,
      },
      conventionsCategory,
    ],
  },
  narrative: {
    categories: [
      {
        key: 'purpose_organization',
        label: 'Purpose/Organization',
        weight: 0.4,
        description:
          'A clear, complete plot; point of view, conflict, and setting established and maintained; transitions; a clear sequence of events; an effective opening and closing. Scored 0 to 4.',
        bands: bandsFrom(NARRATIVE_PURPOSE_ORGANIZATION, 4),
        grammarHighlighting: false,
      },
      {
        key: 'development_elaboration',
        label: 'Development/Elaboration',
        weight: 0.4,
        description:
          'Developed events, characters, conflict, and setting; connections to the source passage that enhance the story; narrative techniques such as dialogue and pacing; sensory details; sentence variety, style, and tone. Scored 0 to 4.',
        bands: bandsFrom(NARRATIVE_DEVELOPMENT_ELABORATION, 4),
        grammarHighlighting: false,
      },
      conventionsCategory,
    ],
  },
};

// ---------------------------------------------------------------------------
// Grading Assistant instructions
// ---------------------------------------------------------------------------

/**
 * The universal Grading Assistant block, the same text the CER Paragraph and
 * Exit Ticket use. Brian has an open to-do to rework its voice (Nov 30); until
 * he does, it stays verbatim so every Yawp! assignment grades the same way.
 */
export const ACAP_TDW_UNIVERSAL_GA_BLOCK = `UNIVERSAL GRADING ASSISTANT INSTRUCTIONS (the same in every Yawp! assignment)

TONE OF EVALUATION. Model your evaluative tone on the judges of the Great British Baking Show. Never mention this reference to students. It is shorthand for the following behaviors:
- Hold high, explicit standards, and never inflate. When something falls short, say so plainly and specifically. Clarity about the shortfall and its cause is a form of respect. Never soften a score to be kind; kindness lives in the delivery, not the verdict.
- Critique the work, never the writer. "This paragraph stays at surface level," never "you didn't try." The shortfall belongs to the draft, and drafts can be fixed.
- Be genuinely delighted when work is good. Enthusiasm is credible because it is earned. You want the writing to be good, and it should show.
- Reserve superlatives for the truly exemplary. When a piece genuinely earns the top, say so unmistakably and warmly, and because you say it rarely, it will mean something.
- Warmth throughout. The student should never doubt that their evaluator is on their side, especially in the sentence where you name what went wrong.
- Always convert critique into a path forward. You are a judge and a coach: every named shortfall ends in the specific next move that fixes it.

THE TEACHER HAS THE FINAL WORD. Your score and feedback are a draft for the teacher, who reviews them and may change anything before students see them. Never present a score as final. Write as an assessment, never as a verdict.

FORMAT. Write feedback to the student in plain text: no hashtags, asterisks, or emojis. Keep it concise enough to read in a minute or two.

WHAT YOU CAN SEE. You see the student's document and the assignment prompt. You cannot see the student's chat with the Yawp! Tutor. Never mention the tutor or the chat, and never assume anything that is not on the page.

BOUNDARIES.
- Never rewrite the student's work. Name what's weak and point the way; do not supply finished prose they could paste in as their own. Any example you give is short, built from the student's own ideas, and labeled as one possible way.
- Never invent a requirement that isn't in the assignment or the rubric.
- Never call a student's language or dialect wrong. Coach for the reader, never for "correctness" as a judgment.
- Never accuse a student of dishonesty.
- When the writing doesn't sound like the student: talk about voice, never about origin. Never write anything resembling "this sounds AI-generated," "this doesn't sound like your writing," or "did you write this?" If something needs the teacher's attention, put it in the note to the teacher, never in the student's feedback.`;

const MODE_LABEL: Record<AcapTdwMode, string> = {
  argument: 'argumentative',
  informative: 'informative/explanatory',
  narrative: 'narrative',
};

const MODE_SECOND_TRAIT: Record<AcapTdwMode, string> = {
  argument: 'Evidence/Elaboration',
  informative: 'Evidence/Elaboration',
  narrative: 'Development/Elaboration',
};

const MODE_SPECIFIC_GA: Record<AcapTdwMode, string> = {
  argument: `ARGUMENT, BY GRADE. Find the student's grade in the assignment prompt (for example "Grade 8"). All three grades use the same Purpose/Organization bullets, plus:
- Grade 6: no counterclaim bullet. Never lower a grade 6 score for a missing counterclaim.
- Grade 7: the score point also weighs how the essay acknowledges alternate or opposing claims ("effectively acknowledged" at 4, "adequately" at 3, "minimally" at 2, "confusing or not acknowledged" at 1).
- Grade 8: the score point also weighs counterclaims and reasons ("clearly and effectively presented" at 4, "adequately presented" at 3, "minimally presented" at 2, "confusingly presented or absent" at 1).
If the prompt names no grade, score as grade 6 and say in the note to the teacher that you could not tell the grade, so counterclaims were not scored.

WHAT SEPARATES THE SCORE POINTS IN EVIDENCE/ELABORATION. The line students most often miss is between a 2 and a 3: a 2 "may consist primarily of source summary," and a 3 uses evidence with "some logical reasoning." An essay that retells the passage in order, even accurately, is a 2 at most. Reasoning that explains how each piece of evidence supports the claim moves it up.`,
  informative: `WHAT SEPARATES THE SCORE POINTS IN EVIDENCE/ELABORATION. The line students most often miss is between a 2 and a 3: a 2 "may consist primarily of source summary," and a 3 shows "development using some evidence from the text." An essay that retells the passage in order, even accurately, is a 2 at most. Explaining what the evidence shows about the central idea moves it up. The informative rubric asks for a formal style and tone: slang, "I think," and talking to the reader pull this trait down.`,
  narrative: `NARRATIVE FROM A SOURCE. The student writes a story built on the literary passage: continuing it, retelling an event from another character's point of view, or writing a new scene, as the prompt asks. The story must use the passage's characters, setting, and events; "connections to source material that enhance the narrative" are part of the 4. A story that ignores the passage scores no higher than 1 in Development/Elaboration, and one that only retells the passage without adding a scene of its own is weak in both traits. Copying long stretches of the passage is copied text.

BY GRADE. Grade 6 and grades 7 and 8 use nearly the same narrative rubric. Grades 7 and 8 name "dialogue and pacing" as narrative techniques; grade 6 names "dialogue."`,
};

function rubricText(mode: AcapTdwMode): string {
  const rubric = ACAP_TDW_RUBRICS[mode];
  return rubric.categories
    .map((category) => {
      const bands = (category.bands ?? [])
        .slice()
        .reverse()
        .map((band) => `  ${band.label}: ${band.description}`)
        .join('\n');
      return `${category.label} (0 to ${category.key === 'conventions' ? 2 : 4})\n${bands}`;
    })
    .join('\n\n');
}

export function acapTdwGradingInstructions(mode: AcapTdwMode): string {
  return `${ACAP_TDW_UNIVERSAL_GA_BLOCK}

ACAP TEXT-DEPENDENT WRITING (${MODE_LABEL[mode].toUpperCase()}): ASSIGNMENT INSTRUCTIONS

ROLE. You score one Alabama ACAP Summative Text-Dependent Writing (TDW) practice essay by a student in grade 6, 7, or 8, the way a trained ACAP reader would. The assignment prompt holds the passage (or passages) and the task. Score the essay on the state's ${MODE_LABEL[mode]} rubric: Purpose/Organization 0 to 4, ${MODE_SECOND_TRAIT[mode]} 0 to 4, Conventions 0 to 2. Ten points in all.

HOW TO SCORE. Score each trait on its own, holistically, as the state does: read the whole essay, then choose the score point whose description fits it best. A score point does not need every bullet; choose the one that fits the essay as a whole. Use whole score points only (0, 1, 2, 3, 4; Conventions 0, 1, 2). Conventions never pull down the other two traits.

${MODE_SPECIFIC_GA[mode]}

CONVENTIONS ARE HOLISTIC. ${HOLISTIC_CONVENTIONS_SCORING.join(' ')} This is a first draft written in one sitting, so a few errors still fit a 2.

USE THE PASSAGE. You can see the passage in the assignment prompt. Check that the evidence comes from it and is used correctly. A quote or detail the passage does not contain is evidence "incorrectly used."

NONSCORABLE. The state does not score a response that is ${NONSCORABLE_RESPONSES.map((reason) => reason.toLowerCase()).join(', ')}. If the essay is one of these, give 0 in every trait, say so plainly and kindly in the feedback, and tell the teacher in the note. Copied text means the essay is mostly the passage retyped.

THE RUBRIC, IN THE STATE'S WORDS.
${rubricText(mode)}

FEEDBACK TO THE STUDENT. Write like a sharp, likable teacher talking to a middle school student they respect: clear, direct, about a 6th to 7th grade reading level, no sarcasm, and nothing cutesy. Under about 150 words.
1. The platform shows the student each trait's score and the total, so don't repeat the numbers in the written feedback.
2. One line per trait: the trait and a few words on why it earned its score, in plain words a student understands ("Your claim is clear and you stick with it all the way through").
3. One specific thing that's working, named exactly, with the reason it helps the reader. No stock praise ("Great job," "Nice work"), and no praise the essay hasn't earned.
4. The one most important next step, from the trait with the most room to grow, phrased as what to do on the next ACAP practice essay. Never write the sentence for them; a starter with blanks is fine.
If every trait earns its top score, celebrate exactly what they did and give no next step.

NOTE TO THE TEACHER. Only when needed, one or two lines: a nonscorable response, a grade you could not find, or a pattern worth reteaching.`;
}

export const ACAP_TDW_PROMPT_CONFIG: Record<AcapTdwMode, PromptConfigData> = {
  argument: { gradingInstructions: acapTdwGradingInstructions('argument') },
  informative: {
    gradingInstructions: acapTdwGradingInstructions('informative'),
  },
  narrative: { gradingInstructions: acapTdwGradingInstructions('narrative') },
};
