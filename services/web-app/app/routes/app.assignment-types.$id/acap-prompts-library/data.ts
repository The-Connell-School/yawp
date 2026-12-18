/**
 * The ACAP Text-Dependent Writing task library (36 prompts, Brian + Claude,
 * Dec 9, 2026): four per type per grade, each a full assignment prompt (grade,
 * writing task, and an original passage written for Yawp!, since ALSDE does
 * not publish its passages). The passage stays in the prompt box, never a PDF
 * (Brian). Source: project files writing-rules/acap-tdw/acap-tdw-task-library.md.
 */
import { isAcapTdwAssignmentTypeKind } from '~/domain/assignment-types/acap-tdw-kinds';

export type AcapPromptMode = 'argument' | 'informative' | 'narrative';

export type AcapPrompt = {
  /** Stable id, `ACAP-NNN`, the number in the task library. */
  id: string;
  mode: AcapPromptMode;
  grade: 6 | 7 | 8;
  title: string;
  /** The whole prompt as students see it: grade line, writing task, passage. */
  prompt: string;
};

/** The prompts that go with an ACAP type: argument by its grade, the others for grades 6 to 8. */
export function acapPromptsForKind(
  kind: string | null | undefined,
  prompts: readonly AcapPrompt[]
): AcapPrompt[] {
  if (!kind || !isAcapTdwAssignmentTypeKind(kind)) return [];
  const key = kind.replace(/^acap_(tdw|practice)_/, '');
  const argumentGrade = /^argument_g([678])$/.exec(key);
  if (argumentGrade) {
    const grade = Number(argumentGrade[1]);
    return prompts.filter((p) => p.mode === 'argument' && p.grade === grade);
  }
  return prompts.filter((p) => p.mode === key);
}

/** The writing task line, for the row summary. */
export function acapWritingTask(prompt: AcapPrompt): string {
  const line = prompt.prompt.split('\n').find((l) => l.startsWith('Writing task:'));
  return (line ?? '').replace(/^Writing task:\s*/, '');
}
