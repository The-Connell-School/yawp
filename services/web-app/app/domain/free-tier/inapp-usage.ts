import { FREE_CLASSROOM_BUNDLE_KIND_ORDER } from './free-classroom-assignment-kinds';

/** Read-only presentation model. Caps and counts are supplied by existing policy readers. */
export type UsageCount = { used: number; total: number; remaining: number };
/**
 * A bundle kind's row. `unlimited` rows (the Thesis-Driven Essay) have no cap:
 * `total` and `remaining` are 0 and mean nothing, so check `unlimited` first.
 */
export type AssignmentUsageRow = UsageCount & {
  kind: string;
  label: string;
  /** Absent or false: a capped kind. */
  unlimited?: boolean;
};
/** Non-breaking hyphen keeps narrow tile captions from wrapping mid-label (E2E + mobile). */
const NB_HYPHEN = '\u2011';

export const FREE_ASSIGNMENT_LABELS: Record<string, string> = {
  class_starter: 'Class Starter',
  exit_ticket: 'Exit Ticket',
  five_paragraph_essay: `5${NB_HYPHEN}Paragraph Essay`,
  thesis_driven_essay: `Thesis${NB_HYPHEN}Driven Essay`,
  prewriting: `Pre${NB_HYPHEN}writing`,
  thesis_statement: 'Thesis Builder',
  claim_evidence_reasoning: 'CER Paragraph',
};

export const FREE_CLASSROOM_BUNDLE_TILE_LABELS = FREE_CLASSROOM_BUNDLE_KIND_ORDER.map(
  (kind) => FREE_ASSIGNMENT_LABELS[kind]
);

/** Ordered bundle type names for pitch packet and other prose (regular hyphens). */
export function freeClassroomBundlePitchList(): string {
  const labels = FREE_CLASSROOM_BUNDLE_TILE_LABELS.map((label) =>
    label.replaceAll('\u2011', '-')
  );
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')}, and ${labels.at(-1)}`;
}
export function buildFreeAccountUsage(input: {
  monthly?: boolean;
  seatCap: number;
  lessonPlanCap: number;
  assignmentCaps: Record<string, number>;
  students: number;
  pendingInvites: number;
  lessonPlans: number;
  assignmentCounts: Record<string, number>;
}) {
  const count = (used: number, total: number): UsageCount => ({
    used,
    total,
    remaining: Math.max(0, total - used),
  });
  const students = count(input.students + input.pendingInvites, input.seatCap);
  const assignments: AssignmentUsageRow[] =
    FREE_CLASSROOM_BUNDLE_KIND_ORDER.filter(
      (kind) => kind in input.assignmentCaps
    ).map((kind) => {
      const used = input.assignmentCounts[kind] ?? 0;
      const cap = input.assignmentCaps[kind]!;
      const label = FREE_ASSIGNMENT_LABELS[kind] ?? kind;
      // Infinity would reach the browser as null; send a flag instead.
      if (!Number.isFinite(cap)) {
        return { kind, label, used, total: 0, remaining: 0, unlimited: true };
      }
      return { kind, label, ...count(used, cap), unlimited: false };
    });
  const lessonPlans = count(input.lessonPlans, input.lessonPlanCap);
  const capped = assignments.filter((a) => !a.unlimited);
  // An unlimited kind is always left, so the bundle is never all used.
  const allAssignmentsUsed =
    !input.monthly &&
    capped.length === assignments.length &&
    capped.every((a) => a.remaining === 0);
  const exhausted = !input.monthly && capped.find((a) => a.remaining === 0);
  return {
    students,
    assignments,
    lessonPlans,
    allAssignmentsUsed,
    warning:
      students.remaining === 0
        ? 'Class is full'
        : allAssignmentsUsed
          ? 'No free assignments left'
          : exhausted
            ? `${exhausted.label}: none left`
            : lessonPlans.remaining === 0
              ? 'No lesson plans left'
              : null,
  };
}
export function usagePercent(count: UsageCount): number {
  if (count.total <= 0) return 0;
  return Math.min(100, Math.round((count.used / count.total) * 100));
}

export function formatUsageRenewsLabel(renewsAtIso: string): string {
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(renewsAtIso));
  return `Renews ${date}`;
}

export function formatUsageRenewsUntil(renewsAtIso: string): string {
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(renewsAtIso));
  return date;
}

export type MonthlyUsageWarning = 'none' | 'warning' | 'limit';

export function lessonPlannerMonthlyWarning(
  count: UsageCount
): MonthlyUsageWarning {
  const percent = usagePercent(count);
  if (percent >= 100) return 'limit';
  if (percent >= 90) return 'warning';
  return 'none';
}

export type FreeAccountUsage = ReturnType<typeof buildFreeAccountUsage> & {
  monthly?: boolean;
  /** Org-scoped monthly LP quota applies (pending or approved); sidebar meter stays on `monthly`. */
  lessonPlannerMonthlyMetering?: boolean;
  /** Monthly LP counts for limit UI when pending (`monthly` is false). */
  lessonPlannerMonthly?: UsageCount;
  /** Assignment tiles show unlimited copy while `monthly` may still be false for pending teachers. */
  unlimitedFreeAssignmentTiles?: boolean;
  /** Reporter row is locked until school administrator approval. */
  reporterLocked?: boolean;
  renewsAt?: string;
  reporter?: UsageCount;
  classCode?: string | null;
  /** True when the teacher is pending approval and join secrets must stay server-side. */
  classCodeHidden?: boolean;
  classId: string | null;
  checklist: {
    classReady: boolean;
    assignmentCreated: boolean;
    writingSubmitted: boolean;
    graded: boolean;
  };
  /** Deep link for the getting-started grade step CTA (needs-grading list fallback). */
  gradeStepHref?: string;
  gradingPause: { retryAt: string; limit: number; window: string } | null;
  /** When false, nav usage rings are hidden (load failure); nav links still work. */
  usageNavMetersAvailable?: boolean;
};

export function lessonPlannerMonthlyUsage(usage: FreeAccountUsage): UsageCount {
  return usage.lessonPlannerMonthly ?? usage.lessonPlans;
}

export function isLessonPlannerMonthlyExhausted(
  usage: FreeAccountUsage
): boolean {
  if (usage.lessonPlannerMonthlyMetering) {
    return lessonPlannerMonthlyUsage(usage).remaining === 0;
  }
  return !usage.monthly && usage.lessonPlans.remaining === 0;
}

/** Tile / picker copy for free-bundle assignment kinds (no N-of-N counters when unlimited). */
export function freeAssignmentKindUsageMeta(
  usage: Pick<FreeAccountUsage, 'monthly' | 'unlimitedFreeAssignmentTiles'>,
  row: UsageCount & { unlimited?: boolean }
): string {
  const unlimited =
    usage.monthly ||
    usage.unlimitedFreeAssignmentTiles ||
    row.unlimited === true ||
    row.total <= 0;
  if (unlimited) {
    return '';
  }
  if (row.remaining === 0) {
    return 'None left';
  }
  return `${row.remaining} of ${row.total} left`;
}
