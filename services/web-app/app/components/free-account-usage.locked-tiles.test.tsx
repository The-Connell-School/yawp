import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

import { afterEach, expect, mock, test } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider, StaticRouter } from 'react-router';
import type { FreeAccountUsage } from '~/domain/free-tier/inapp-usage';

mock.module('~/components/student-invitation-dialog', () => ({
  StudentInvitationDialog: () => null,
}));

const { FreeAssignmentTiles } = await import('./free-account-usage');

let lockedTileRoot: Root | null = null;

afterEach(() => {
  act(() => lockedTileRoot?.unmount());
  lockedTileRoot = null;
  document.body.innerHTML = '';
});

const usage: FreeAccountUsage = {
  monthly: true,
  unlimitedFreeAssignmentTiles: true,
  students: { used: 0, total: 35, remaining: 35 },
  lessonPlans: { used: 0, total: 5, remaining: 5 },
  assignments: [
    {
      kind: 'class_starter',
      label: 'Class Starter',
      used: 0,
      total: 12,
      remaining: 12,
    },
    {
      kind: 'exit_ticket',
      label: 'Exit Ticket',
      used: 0,
      total: 3,
      remaining: 3,
    },
    {
      kind: 'five_paragraph_essay',
      label: '5-Paragraph Essay',
      used: 0,
      total: 3,
      remaining: 3,
    },
    {
      kind: 'prewriting',
      label: 'Pre-writing',
      used: 0,
      total: 3,
      remaining: 3,
    },
    {
      kind: 'thesis_statement',
      label: 'Thesis Builder',
      used: 0,
      total: 3,
      remaining: 3,
    },
    {
      kind: 'claim_evidence_reasoning',
      label: 'CER Paragraph',
      used: 0,
      total: 3,
      remaining: 3,
    },
  ],
  allAssignmentsUsed: false,
  warning: null,
  classId: 'class-1',
  checklist: {
    classReady: false,
    assignmentCreated: false,
    writingSubmitted: false,
    graded: false,
  },
  gradingPause: null,
};

test('FreeAssignmentTiles renders only entitled free assignment rows on the dashboard', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        types={[
          {
            id: 'starter',
            kind: 'class_starter',
            imageId: 'img-starter',
          },
          { id: 'exit', kind: 'exit_ticket', imageId: 'img-exit' },
          {
            id: 'five',
            kind: 'five_paragraph_essay',
            imageId: 'img-five',
          },
          { id: 'pre', kind: 'prewriting', imageId: 'img-pre' },
          {
            id: 'thesis',
            kind: 'thesis_statement',
            imageId: 'img-thesis',
          },
          {
            id: 'cer',
            kind: 'claim_evidence_reasoning',
            imageId: 'img-cer',
          },
        ]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).toContain('data-testid="teacher-assignments-grid"');
  expect(html.match(/data-testid="dashboard-assignment-tile"/g)).toHaveLength(6);
  expect(html).toContain('Class Starter');
  expect(html).toContain('Exit Ticket');
  expect(html).toContain('5-Paragraph Essay');
  expect(html).toContain('Pre-writing');
  expect(html).toContain('Thesis Builder');
  expect(html).toContain('CER Paragraph');
  expect(html).not.toContain('site-license-locked-assignment-tile');
  expect(html).not.toContain('Daily Pages');
  expect(html).toContain('/api/image/course/img-starter');
});

test('FreeAssignmentTiles renders assignment artwork when imageId is present', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        types={[{ id: 'starter', kind: 'class_starter', imageId: 'img-1' }]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).toContain('src="/api/image/course/img-1"');
});

test('FreeAssignmentTiles artwork shows no hover tooltip with the image description', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        types={[
          {
            id: 'starter',
            kind: 'class_starter',
            imageId: 'img-1',
            imageTitle: 'Scratchy ink drawing of a dog in a beret',
          },
        ]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).toContain('src="/api/image/course/img-1"');
  expect(html).toContain('alt=""');
  expect(html).not.toContain('title="Scratchy ink drawing of a dog in a beret"');
});

test('FreeAssignmentTiles hides quota meta for monthly free assignments', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        types={[{ id: 'starter', kind: 'class_starter' }]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).not.toContain('assignment-type-tile-meta');
  expect(html).not.toContain('Unlimited');
  expect(html).not.toContain('site-license-lock-button');
});

test('FreeAssignmentTiles unlocked tiles link to assignment type home', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        types={[
          {
            id: 'starter',
            kind: 'class_starter',
            imageId: 'img-starter',
          },
          { id: 'exit', kind: 'exit_ticket', imageId: 'img-exit' },
          {
            id: 'five',
            kind: 'five_paragraph_essay',
            imageId: 'img-five',
          },
          { id: 'pre', kind: 'prewriting', imageId: 'img-pre' },
          {
            id: 'thesis',
            kind: 'thesis_statement',
            imageId: 'img-thesis',
          },
          {
            id: 'cer',
            kind: 'claim_evidence_reasoning',
            imageId: 'img-cer',
          },
        ]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).toContain('href="/app/assignment-types/starter"');
  expect(html).toContain('href="/app/assignment-types/pre"');
  expect(html).toContain('href="/app/assignment-types/thesis"');
  expect(html).toContain('href="/app/assignment-types/cer"');
  expect(html.match(/data-testid="dashboard-assignment-tile"/g)).toHaveLength(6);
  expect(html).not.toMatch(
    /<button[^>]*data-testid="dashboard-assignment-tile"/
  );
});

test('FreeAssignmentTiles locked tiles open every assignment homepage (Brian, Nov 28)', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        teachingLocked
        types={[
          { id: 'starter', kind: 'class_starter', imageId: 'img-1' },
          { id: 'exit', kind: 'exit_ticket', imageId: 'img-exit' },
          { id: 'five', kind: 'five_paragraph_essay', imageId: 'img-five' },
          { id: 'pre', kind: 'prewriting', imageId: 'img-2' },
          { id: 'thesis', kind: 'thesis_statement', imageId: 'img-3' },
          { id: 'cer', kind: 'claim_evidence_reasoning', imageId: 'img-cer' },
        ]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  for (const id of ['starter', 'exit', 'five', 'pre', 'thesis', 'cer']) {
    expect(html).toContain(`href="/app/assignment-types/${id}"`);
  }
  expect(html).not.toContain('/how-it-works');
  expect(html).not.toContain('cursor-default');
  expect(html).not.toMatch(
    /<button[^>]*data-testid="dashboard-assignment-tile"/
  );
});

test('pending teachers see site-license tiles grayed out, opening the assignment homepage', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        teachingLocked
        siteLicenseLockedAssignmentTiles={[
          {
            key: 'thesis_driven_essay',
            label: 'Thesis-Driven Essay',
            assignmentTypeId: 'type-thesis-essay',
            imageId: null,
          },
        ]}
        types={[]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).toContain('data-testid="site-license-locked-assignment-tile"');
  expect(html).toContain('href="/app/assignment-types/type-thesis-essay"');
  expect(html).not.toContain('/how-it-works');
  expect(html).toContain('saturate-[0.6]');
  expect(html).toContain('Comes with a school site license.');
});

test('FreeAssignmentTiles locked pending keeps the illustrated cards and hides create', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        teachingLocked
        types={[
          { id: 'starter', kind: 'class_starter', imageId: 'img-1' },
          { id: 'pre', kind: 'prewriting', imageId: 'img-2' },
          { id: 'thesis', kind: 'thesis_statement', imageId: 'img-3' },
        ]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).not.toContain('preview-assignment-creation-disabled');
  expect(html).not.toContain('Create assignment');
  expect(html).not.toContain('data-testid="dashboard-assignment-tile-create"');
  expect(html).toContain('src="/api/image/course/img-1"');
  expect(html).toContain('src="/api/image/course/img-2"');
  expect(html).toContain('src="/api/image/course/img-3"');
  expect(html).toContain('aria-label="Locked"');
  expect(html).toContain('aria-label="New Class Starter assignment"');
  expect(html).toContain('data-testid="assignment-type-tile-name"');
  expect(html).not.toContain('data-testid="assignment-type-tile-meta"');
  expect(html).not.toContain('Unlimited');
  expect(html).not.toMatch(/\d+ of \d+ left/);
});

test('approved free teachers open a site-license tile on its assignment type page', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeAssignmentTiles
        usage={usage}
        siteLicenseLockedAssignmentTiles={[
          {
            key: 'thesis_driven_essay',
            label: 'Thesis-Driven Essay',
            assignmentTypeId: 'type-thesis-essay',
            imageId: null,
          },
        ]}
        types={[]}
        onCreate={() => {}}
      />
    </StaticRouter>
  );
  expect(html).toContain(
    'href="/app/assignment-types/type-thesis-essay"'
  );
  expect(html).not.toContain(
    'href="/app/assignment-types/type-thesis-essay/how-it-works"'
  );
  expect(html).toContain('Comes with a school site license.');
});

test('FreeAccountRail is empty while teaching is locked', async () => {
  mock.module('~/components/free-tier/teaching-access-context', () => ({
    useTeachingAccess: () => ({
      locked: true,
      loading: false,
      state: {
        variant: 'locked',
        adminName: 'Dr. Patel',
        schoolName: 'Test School',
        sentAt: new Date('2026-01-01T12:00:00Z'),
      },
    }),
  }));
  const { FreeAccountRail } = await import('./free-account-usage');
  const container = document.createElement('div');
  document.body.appendChild(container);
  lockedTileRoot = createRoot(container);
  const router = createMemoryRouter(
    [{ path: '/', element: <FreeAccountRail usage={usage} /> }],
    { initialEntries: ['/'] }
  );
  await act(async () => {
    lockedTileRoot!.render(<RouterProvider router={router} />);
  });
  expect(container.innerHTML).not.toContain('free-account-rail');
  expect(container.innerHTML).not.toContain('free-account-checklist');
  mock.restore();
});
