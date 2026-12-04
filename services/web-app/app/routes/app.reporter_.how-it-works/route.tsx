/**
 * "See how it works": a short, teacher-facing tour of Yawp Reporter, behind
 * the same check as the Reporter page, so a free-tier teacher who sees the
 * locked Reporter card can open it too. The page itself is reporter-guide.tsx.
 */
import { redirect, type LoaderFunctionArgs } from 'react-router';
import { getReporterAccess } from '~/utils/reporter/reporter-access.server';
import { getReporterPreviewState } from '~/utils/reporter/reporter-preview.server';
import { ReporterGuide } from './reporter-guide';

export async function loader({ request }: LoaderFunctionArgs) {
  const access = await getReporterAccess(request);
  // Free-tier teachers who can't run reports yet may still take the tour.
  const preview = await getReporterPreviewState(access);
  if (preview.kind === 'hidden') throw redirect('/app');
  return null;
}

export default function ReporterHowItWorksRoute() {
  return <ReporterGuide />;
}
