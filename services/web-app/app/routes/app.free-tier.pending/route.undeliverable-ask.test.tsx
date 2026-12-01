import * as router from 'react-router';
import { afterAll, beforeEach, expect, mock, test } from 'bun:test';
import {
  mockCardPageChromeForSsr,
  renderWithCardPageChrome,
} from '~/components/card-page-chrome.ssr-test-setup';
mockCardPageChromeForSsr();

mock.module('~/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="pending-forward-dialog-open">{children}</div> : null,
  DialogContent: ({ children, ...props }: { children: React.ReactNode }) => (
    <div {...props}>{children}</div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: React.ReactNode }) => (
    <h2>{children}</h2>
  ),
  DialogDescription: ({ children }: { children: React.ReactNode }) => (
    <p>{children}</p>
  ),
}));
mock.module('~/utils/free-tier/free-tier-feature-gate.server', () => ({
  requireFreeTierEnabled: async () => {},
}));
mock.module('~/utils/auth.server', () => ({
  requireUserId: async () => 'owner',
}));
mock.module('~/domain/free-tier/approval-v2.server', () => ({
  isApprovalV2Enabled: async () => true,
  getApprovalWaitingDetails: async () => null,
  forwardApprovalRequest: async () => ({ ok: true, queued: true }),
}));
mock.module('~/domain/free-tier/approval-deny.server', () => ({
  loadTeacherDeniedSurface: async () => null,
}));
mock.module('~/domain/free-tier/approval-flow.server', () => ({
  resendFreeTierAdminApprovalReminder: async () => ({ ok: true }),
}));
mock.module('~/utils/db.server', () => ({ prisma: {} }));
mock.module('~/domain/free-tier/class-preparation.server', () => ({
  isClassPreparationEnabled: async () => false,
}));
mock.module('~/utils/rate-limit.server', () => ({
  enforceUnauthByIpAndTarget: async () => ({ allowed: true }),
}));
mock.module('~/domain/free-tier/locked-preview.server', () => ({
  userHasPendingFreeTierTeachingLock: async () => false,
}));

let status = 'SENT';
let askOpen = false;
let stopReason: string | null = null;
let fetcherData: unknown = undefined;

mock.module('react-router', () => ({
  ...router,
  useLoaderData: () => ({
    app: { status, name: 'Kelly Fields', schoolName: 'USD 377' },
    pending: { adminName: 'Brian Malm', adminEmail: 'malm.brain@usd377.org' },
    showExploreClassroom: false,
    approvalV2: {
      enabled: true,
      approval: {
        id: 'current',
        adminName: 'Brian Malm',
        adminEmail: 'malm.brain@usd377.org',
        adminRole: 'Principal',
        autoRemindersStopped: stopReason != null,
        stopReason,
      },
      firstSentAt: new Date('2026-12-01'),
    },
    teacherDenied: null,
    askOpen,
    additionalSentAdmin: null,
  }),
  useActionData: () => undefined,
  useFetcher: () => ({
    state: 'idle',
    data: fetcherData,
    submit: () => {},
    Form: ({ children, ...props }: any) => <form {...props}>{children}</form>,
  }),
  useRevalidator: () => ({ revalidate: () => {} }),
  useNavigation: () => ({ state: 'idle' }),
  Form: ({ children, ...props }: any) => <form {...props}>{children}</form>,
  Link: ({ children, ...props }: any) => <a {...props}>{children}</a>,
}));

const { default: Page } = await import('./route');
afterAll(() => mock.restore());
beforeEach(() => {
  status = 'SENT';
  askOpen = false;
  stopReason = null;
  fetcherData = undefined;
});

test('ask=1 opens the change-administrator dialog on a bounced request, prefilled', () => {
  askOpen = true;
  stopReason = 'admin_email_bounced';
  const html = renderWithCardPageChrome(<Page />);
  expect(html).toContain('pending-forward-dialog-open');
  expect(html).toContain('value="malm.brain@usd377.org"');
  expect(html).toContain('value="Brian Malm"');
  expect(html).toContain('value="Principal"');
});

test('ask=1 leaves the dialog closed on a request that did not bounce', () => {
  // The deny email and the forward form's own post also carry ask=1.
  askOpen = true;
  const html = renderWithCardPageChrome(<Page />);
  expect(html).not.toContain('pending-forward-dialog-open');
  expect(html).toContain('data-testid="pending-forward-disclosure"');
});

test('without ask the dialog is closed; a bounced request offers an update button', () => {
  stopReason = 'admin_email_bounced';
  const html = renderWithCardPageChrome(<Page />);
  expect(html).not.toContain('pending-forward-dialog-open');
  expect(html).toContain('data-testid="pending-undeliverable-update"');
  expect(html).toContain('Update administrator email');
  stopReason = null;
  expect(renderWithCardPageChrome(<Page />)).not.toContain(
    'pending-undeliverable-update'
  );
});

test('manual review ignores ask=1', () => {
  status = 'MANUAL_REVIEW';
  askOpen = true;
  stopReason = 'admin_email_bounced';
  const html = renderWithCardPageChrome(<Page />);
  expect(html).not.toContain('pending-forward-dialog-open');
  expect(html).not.toContain('pending-undeliverable-update');
});

test('a bounced address resubmitted shows the bounced copy', () => {
  askOpen = true;
  stopReason = 'admin_email_bounced';
  fetcherData = { ok: false, reason: 'bounced_address' };
  expect(renderWithCardPageChrome(<Page />)).toContain(
    'That address bounced, so it can&#x27;t receive your request. Enter a different email.'
  );
});

test('correction cap shows the support message', () => {
  askOpen = true;
  stopReason = 'admin_email_bounced';
  fetcherData = { ok: false, reason: 'correction_cap' };
  const html = renderWithCardPageChrome(<Page />);
  expect(html).toContain(
    'We still couldn&#x27;t reach your administrator. Email support@yawp.school and we&#x27;ll help you finish.'
  );
});
