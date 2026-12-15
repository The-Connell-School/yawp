export type ClassPasteAlert = {
  id: string;
  documentId: string;
  membershipId: string;
  textLength: number;
  createdAt: Date | string;
};

/**
 * Groups a flat list of paste alerts (already scoped to one class's
 * students — see the loader query in route.tsx) by student membership id,
 * newest first, for display in each student's sheet.
 */
export function buildPasteAlertsByStudentId(
  alerts: ClassPasteAlert[]
): Record<string, ClassPasteAlert[]> {
  const byStudentId: Record<string, ClassPasteAlert[]> = {};

  const sorted = [...alerts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  for (const alert of sorted) {
    (byStudentId[alert.membershipId] ??= []).push(alert);
  }

  return byStudentId;
}

/**
 * The roll-up cell for one student in the class table, so a teacher can see
 * at a glance who has paste activity instead of opening every student sheet
 * one at a time. Returns null when there is nothing to show — an empty cell,
 * not a zero, keeps the column quiet.
 */
export function summarizeStudentPasteActivity(
  alerts: ClassPasteAlert[] | undefined
): { count: number; label: string } | null {
  const count = alerts?.length ?? 0;
  if (count === 0) return null;

  return { count, label: `${count} ${count === 1 ? 'paste' : 'pastes'}` };
}

/**
 * A paste this long or longer flags its document in the Documents list with
 * the red triangle. Matches the editor's alert threshold and the main
 * Documents page, so the class Documents tab shows the same rows flagged.
 */
export const PASTE_ALERT_LIST_MIN_CHARS = 200;

/**
 * The ids of documents that should show the paste triangle in the class
 * Documents tab, built from the alerts already loaded for the class (no
 * second query).
 */
export function buildPasteFlaggedDocumentIds(
  alerts: Pick<ClassPasteAlert, 'documentId' | 'textLength'>[]
): string[] {
  const ids = new Set<string>();
  for (const alert of alerts) {
    if (alert.textLength >= PASTE_ALERT_LIST_MIN_CHARS) {
      ids.add(alert.documentId);
    }
  }
  return Array.from(ids);
}
