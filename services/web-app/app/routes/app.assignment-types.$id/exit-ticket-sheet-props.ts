import type { ExitTicketPrefill } from '~/domain/lesson-planner/exit-ticket-block';
import { plannedConfigFromPrefill, plannedTicketForBuilder } from '~/domain/lesson-planner/exit-ticket-handoff';

/**
 * The creation sheet's starting answers for a ticket the Lesson Planner
 * handed over. Shared by the assignment type page and its tests, so the
 * hand-off a test opens is the one a teacher opens.
 */
export function exitTicketSheetPropsFromPrefill(
  planned: ExitTicketPrefill | null,
  { revisedBuilder = false }: { revisedBuilder?: boolean } = {}
) {
  // The live builder (Brian, Nov 30) opens the ticket as it would make it:
  // its own kind of check, the answer or the notes in its one box (Dec 2).
  const written = planned ? plannedConfigFromPrefill(planned) : null;
  const forBuilder = revisedBuilder && planned && written ? plannedTicketForBuilder(written, planned.graded) : null;
  return {
    initialExitTicketMode: planned?.mode,
    initialExitTicketFocus: planned?.focus ?? undefined,
    initialExitTicketTopic: planned?.topic,
    initialExitTicketAnswerType: planned?.answerType ?? null,
    initialExitTicketLessonNotes: planned?.lessonNotes ?? null,
    initialExitTicketReflectionPrompt: planned?.reflectionPrompt ?? null,
    initialExitTicketGrading: planned?.grading ?? null,
    initialExitTicketConfig: forBuilder ?? planned?.config ?? null,
    initialExitTicketGradebook: planned
      ? { submitForGrade: planned.graded, pointValue: planned.pointValue }
      : null,
  };
}
