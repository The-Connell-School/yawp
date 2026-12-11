import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';

const requireUserId = mock();
const requireMembership = mock();
const assignmentTypeAvailableForTeacher = mock();
const isFeatureFlagEnabled = mock();

const prisma = {
  assignmentType: { findMany: mock() },
};

mock.module('~/utils/auth.server', () => ({ requireUserId, requireMembership }));
mock.module('~/utils/db.server', () => ({ prisma }));
mock.module('~/domain/assignment-types/available-for-teacher.server', () => ({
  assignmentTypeAvailableForTeacher,
}));
mock.module('~/domain/feature-flags/feature-flags.server', () => ({
  isFeatureFlagEnabled,
}));

const { loader } = await import('./route');

afterAll(() => {
  mock.restore();
});

const teacher = {
  id: 'teacher-1',
  role: 'TEACHER' as const,
  organization: { id: 'org-1', plan: 'SCHOOL' as const },
};

const rows = [
  { id: 'arg-1', title: 'AP Lang: Argument Essay', kind: 'ap_lang_argument' },
  { id: 'syn-1', title: 'AP Lang: Synthesis Essay', kind: 'ap_lang_synthesis' },
  { id: 'ra-1', title: 'AP Lang: Rhetorical Analysis Essay', kind: 'ap_lang_rhetorical_analysis' },
];

async function thrown(promise: Promise<unknown>): Promise<Response> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error('expected redirect');
}

function load() {
  return loader({
    request: new Request('http://localhost/app/ap-lang'),
    params: {},
    context: {},
  } as any) as Promise<any>;
}

beforeEach(() => {
  requireUserId.mockReset().mockResolvedValue('user-1');
  requireMembership.mockReset().mockResolvedValue(teacher);
  assignmentTypeAvailableForTeacher.mockReset().mockResolvedValue(true);
  isFeatureFlagEnabled.mockReset().mockResolvedValue(true);
  prisma.assignmentType.findMany.mockReset().mockResolvedValue(rows);
});

describe('AP Lang homepage loader', () => {
  test('lists the three essays in exam order, with one library for all three', async () => {
    const data = await load();
    expect(data.types.map((t: { kind: string }) => t.kind)).toEqual([
      'ap_lang_synthesis',
      'ap_lang_rhetorical_analysis',
      'ap_lang_argument',
    ]);
    const byKind = Object.fromEntries(
      data.library.map((section: { kind: string; entries: unknown[] }) => [
        section.kind,
        section.entries.length,
      ])
    );
    expect(byKind.ap_lang_synthesis).toBeGreaterThanOrEqual(3);
    expect(byKind.ap_lang_rhetorical_analysis).toBe(6);
    expect(byKind.ap_lang_argument).toBeGreaterThanOrEqual(10);
    const synthesis = data.library.find((s: { kind: string }) => s.kind === 'ap_lang_synthesis');
    // Use prompt opens the assignment builder on that packet (Brian, Dec 11:
    // it used to land on the Synthesis page instead).
    const synHref = new URL(synthesis.entries[0].href, 'https://x.test');
    expect(synHref.pathname).toBe('/app/assignments/new');
    expect(synHref.searchParams.get('assignmentTypeId')).toBe('syn-1');
    expect(synHref.searchParams.get('sourcePacketEntryId')).toBe(synthesis.entries[0].id);
    expect(synHref.searchParams.get('title')).toBe(synthesis.entries[0].title);
    expect(synHref.searchParams.get('prompt')).toBe(synthesis.entries[0].fullPrompt);
    expect(synHref.searchParams.get('exitTo')).toBe('/app/ap-lang');
    const argument = data.library.find((s: { kind: string }) => s.kind === 'ap_lang_argument');
    const argHref = new URL(argument.entries[0].href, 'https://x.test');
    expect(argHref.pathname).toBe('/app/assignments/new');
    expect(argHref.searchParams.get('assignmentTypeId')).toBe('arg-1');
    expect(argHref.searchParams.get('prompt')).toBe(argument.entries[0].fullPrompt);
    expect(argHref.searchParams.get('sourcePacketEntryId')).toBeNull();
    // Or write your own prompt: the builder for that essay, no prompt.
    const ownHref = new URL(data.types[0].newHref, 'https://x.test');
    expect(ownHref.pathname).toBe('/app/assignments/new');
    expect(ownHref.searchParams.get('assignmentTypeId')).toBe('syn-1');
    // The card's main button goes to that essay's prompts (Brian, Dec 10).
    expect(data.types.map((t: { promptsHref: string }) => t.promptsHref)).toEqual([
      '#prompts-ap_lang_synthesis',
      '#prompts-ap_lang_rhetorical_analysis',
      '#prompts-ap_lang_argument',
    ]);
  });

  test('only lists the essays this teacher has', async () => {
    assignmentTypeAvailableForTeacher.mockImplementation(
      async ({ assignmentTypeId }: { assignmentTypeId: string }) => assignmentTypeId !== 'arg-1'
    );
    const data = await load();
    expect(data.types.map((t: { id: string }) => t.id)).toEqual(['syn-1', 'ra-1']);
    expect(data.library.map((s: { kind: string }) => s.kind)).not.toContain('ap_lang_argument');
  });

  test('without the sources flag, the source libraries are left out', async () => {
    isFeatureFlagEnabled.mockImplementation(async (key: string) => key !== 'source_packets');
    const data = await load();
    expect(data.library.map((s: { kind: string }) => s.kind)).toEqual(['ap_lang_argument']);
    expect(data.types[0].promptsHref).toBeNull();
  });

  test('flag off, students, and teachers with no AP Lang essay go to the dashboard', async () => {
    isFeatureFlagEnabled.mockResolvedValueOnce(false);
    expect((await thrown(load())).headers.get('Location')).toBe('/app');

    requireMembership.mockResolvedValueOnce({ ...teacher, role: 'STUDENT' });
    expect((await thrown(load())).headers.get('Location')).toBe('/app');

    assignmentTypeAvailableForTeacher.mockResolvedValue(false);
    expect((await thrown(load())).headers.get('Location')).toBe('/app');
  });
});
