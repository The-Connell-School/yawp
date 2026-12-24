import type { LoaderFunctionArgs } from 'react-router';
import { requireSuperAdmin } from '~/utils/auth.server';
import { exportOrganizationData } from '~/domain/organizations/data-lifecycle.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  const actor = await requireSuperAdmin(request);
  const organizationId = params.id;
  if (!organizationId) {
    throw new Response('Not Found', { status: 404 });
  }

  const payload = await exportOrganizationData({
    organizationId,
    actor: { id: actor.id, email: actor.email },
  });
  const filename = `yawp-organization-${organizationId}-export.json`;

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
