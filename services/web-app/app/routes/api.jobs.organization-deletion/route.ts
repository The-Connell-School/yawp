import { createHash, timingSafeEqual } from 'node:crypto';
import type { ActionFunctionArgs } from 'react-router';
import { executeDueOrganizationDeletions } from '~/domain/organizations/data-lifecycle.server';

function tokenMatches(request: Request) {
  const expected = process.env.INTERNAL_COMMAND_TOKEN;
  const given = request.headers.get('x-internal-token');
  if (!expected || !given) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * Executes due organization deletions. Called by EventBridge (see infra/main.tf).
 * Header token only, never the query string.
 */
export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'POST' },
    });
  }
  if (!tokenMatches(request)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const result = await executeDueOrganizationDeletions();
  return Response.json({ status: 'done', ...result });
}

export function loader() {
  return new Response('Method Not Allowed', {
    status: 405,
    headers: { Allow: 'POST' },
  });
}
