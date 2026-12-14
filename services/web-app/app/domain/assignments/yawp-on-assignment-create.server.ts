import { yawpOnAssignmentCreate } from './yawp-on-assignment-create';

/** Whether this member gets the Yawp! celebration when they create an assignment or a sample document. */
export async function loadYawpOnAssignmentCreate(profile: {
  role: string;
  organization: { id: string; plan: string | null };
}): Promise<boolean> {
  if (profile.role !== 'TEACHER') return false;
  if (profile.organization.plan === 'FREE_CLASSROOM') return true;
  const { isFeatureFlagEnabled } = await import(
    '~/domain/feature-flags/feature-flags.server'
  );
  const { YAWP_ON_ASSIGNMENT_CREATE_FLAG } = await import(
    '~/domain/feature-flags/feature-flags'
  );
  return yawpOnAssignmentCreate({
    role: profile.role,
    plan: profile.organization.plan,
    schoolFlagOn: await isFeatureFlagEnabled(
      YAWP_ON_ASSIGNMENT_CREATE_FLAG,
      profile.organization.id
    ),
  });
}
