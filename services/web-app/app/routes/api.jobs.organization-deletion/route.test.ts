import { beforeEach, describe, expect, mock, test } from 'bun:test';

const executeDueOrganizationDeletions = mock();

mock.module('~/domain/organizations/data-lifecycle.server', () => ({
  executeDueOrganizationDeletions,
}));

const { action, loader } = await import('./route');

const url = 'https://example.com/api/jobs/organization-deletion';

function call(init: RequestInit & { path?: string } = {}) {
  const { path, ...rest } = init;
  return action({
    request: new Request(path ?? url, { method: 'POST', ...rest }),
  } as never) as Promise<Response>;
}

describe('api.jobs.organization-deletion', () => {
  beforeEach(() => {
    process.env.INTERNAL_COMMAND_TOKEN = 'job-token';
    executeDueOrganizationDeletions.mockReset();
    executeDueOrganizationDeletions.mockResolvedValue({
      executed: [],
      skipped: [],
      dueCount: 0,
    });
  });

  test('refuses a missing, wrong, or query-string token without executing', async () => {
    expect((await call()).status).toBe(401);
    expect(
      (await call({ headers: { 'x-internal-token': 'nope' } })).status
    ).toBe(401);
    expect((await call({ path: `${url}?token=job-token` })).status).toBe(401);
    expect(executeDueOrganizationDeletions).not.toHaveBeenCalled();
  });

  test('fails closed when the server has no token configured', async () => {
    process.env.INTERNAL_COMMAND_TOKEN = '';
    const response = await call({ headers: { 'x-internal-token': '' } });
    expect(response.status).toBe(401);
    expect(executeDueOrganizationDeletions).not.toHaveBeenCalled();
  });

  test('only accepts POST', async () => {
    const response = (await action({
      request: new Request(url, {
        method: 'PUT',
        headers: { 'x-internal-token': 'job-token' },
      }),
    } as never)) as Response;
    expect(response.status).toBe(405);
    expect((loader() as Response).status).toBe(405);
    expect(executeDueOrganizationDeletions).not.toHaveBeenCalled();
  });

  test('runs due deletions when the internal token matches', async () => {
    executeDueOrganizationDeletions.mockResolvedValue({
      executed: ['org-due'],
      skipped: [],
      dueCount: 1,
    });
    const response = await call({
      headers: { 'x-internal-token': 'job-token' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'done',
      executed: ['org-due'],
      skipped: [],
      dueCount: 1,
    });
    expect(executeDueOrganizationDeletions).toHaveBeenCalledTimes(1);
  });
});
