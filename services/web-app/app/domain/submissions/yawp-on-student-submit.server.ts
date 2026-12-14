import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import { YAWP_ON_STUDENT_SUBMIT_FLAG } from '~/domain/feature-flags/feature-flags';
import {
  yawpOnStudentSubmit,
  type StudentSubmitYawp,
} from './yawp-on-student-submit';

/** Whether a school has the student-submit celebration (free tier always does). */
export async function isYawpOnStudentSubmitOn(organization: {
  id: string | null | undefined;
  plan: string | null | undefined;
}): Promise<boolean> {
  if (organization.plan === 'FREE_CLASSROOM') return true;
  if (!organization.id) return false;
  return isFeatureFlagEnabled(YAWP_ON_STUDENT_SUBMIT_FLAG, organization.id);
}

/**
 * What the submit-document response tells the student's browser to play.
 * Never throws: a failed flag read means no celebration, not a failed submit.
 */
export async function loadStudentSubmitYawp(input: {
  role: string;
  organizationId: string | null | undefined;
  plan: string | null | undefined;
  isTeacherPreview: boolean;
  celebrationSoundEnabled: boolean | null | undefined;
}): Promise<StudentSubmitYawp | null> {
  try {
    const schoolFlagOn = await isYawpOnStudentSubmitOn({
      id: input.organizationId,
      plan: input.plan,
    });
    return yawpOnStudentSubmit({ ...input, schoolFlagOn });
  } catch {
    return null;
  }
}
