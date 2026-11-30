/**
 * Where "Back" goes from How It Works. Brian, Nov 28: teachers waiting on
 * approval reach How It Works from the assignment homepage too, so everyone
 * goes back there. `teachingLocked` is kept so callers need not change.
 */
export function assignmentTypeGuideBackNavigation(
  _teachingLocked: boolean,
  assignmentTypePagePath: string,
  assignmentTypeTitle: string
) {
  return {
    backTo: assignmentTypePagePath,
    backLabel: `Back to ${assignmentTypeTitle}`,
  };
}
