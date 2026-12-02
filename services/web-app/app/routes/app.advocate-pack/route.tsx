import { redirect, type LoaderFunctionArgs } from 'react-router';
import { requireUserId, requireMembership } from '~/utils/auth.server';
import { monthlyFreeTierPolicy } from '~/domain/free-tier/monthly-policy.server';
import { AdvocatePackPage } from './advocate-pack-page';

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMembership(request, await requireUserId(request));
  if (
    member.role !== 'TEACHER' ||
    !(await monthlyFreeTierPolicy(member.organization)).enabled
  )
    throw redirect('/app');
  return null;
}

export default function AdvocatePack() {
  return <AdvocatePackPage />;
}
