import './app-shell-nav.css';
import './app-teacher-shell.css';
import './free-account.css';
import { readFreeAccountUsage } from '~/domain/free-tier/inapp-usage.server';
import { AppNavNeedHelp } from '~/components/app-nav-need-help';
import { AppNavHeaderCollapseButton } from '~/components/app-nav-collapse-toggle';
import { UsageThisMonth } from '~/components/free-tier/free-tier-sidebar-usage';
import { usageMeterRows } from '~/domain/free-tier/usage-nav-meter';
import {
  freeTierNavMobileWarningDot,
  renderFreeTierNavRow,
  renderFreeTierNavTrailing,
} from '~/components/free-tier/free-tier-nav-usage';
import { canUseMockAdmin, requireMockAdmin } from '~/utils/mock-admin.server';
import {
  Form,
  Link,
  Outlet,
  data,
  useLocation,
  useMatches,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  useLoaderData,
  redirect,
  useFetcher,
  useRevalidator,
  useRouteLoaderData,
  useNavigation,
} from 'react-router';
import { Cog } from 'lucide-react';
import { appSidebarIcons } from '~/components/app-sidebar-icons';
import { useCallback, useEffect, useState, useRef, createContext } from 'react';
import { GeneralErrorBoundary } from '~/components/error-boundary';
import {
  DoubleArrowRightIcon,
  ExitIcon,
  HamburgerIcon,
  ReloadIcon,
  XIcon,
} from '~/components/icons';
import { Button } from '~/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover.js';
import { Tooltip } from '~/components/ui/tooltip';
import useBreakpoint from '~/hooks/useBreakpoint';
import { useFreeTierNavAutoCollapse } from '~/hooks/useFreeTierNavAutoCollapse';
import { useOnSwipe } from '~/hooks/useHorizontalSwipe';
import { useUser } from '~/hooks/useUser';
import { type BreadcrumbHandle } from '~/utils/breadcrumb';
import { cn } from '~/utils/misc';
import { NavStateSwitch, useNavState } from '../api.preferences.nav/route';
import {
  appShellNavExpanded,
  appShellUsesMobileDrawer,
} from './app-shell-layout';
import { ContrastPreferenceSwitch } from '../api.preferences.contrast/route';
import { Switch } from '~/components/ui/switch';
import { Check } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { useForm } from '@rvf/react-router';
import { FormInput } from '~/components/rvf-forms/form-input';
import { z } from 'zod';
import { NameSchema } from '~/utils/schemas/user';
import {
  isDocumentRoutePath,
  writeLastNonDocumentRoute,
} from '~/utils/document-exit';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import {
  resolveSchoolYearScopeForMembership,
  schoolYearsForMembership,
} from '~/utils/school-year-scope.server';
import { ALL_SCHOOL_YEARS } from '~/utils/school-year';
import { SchoolYearScopeSwitcher } from './school-year-scope';
import type { Route as RootRoute } from '../../+types/root';
import { FLAT_SIDEBAR_SECTIONS, SidebarNavLinks } from './sidebar-nav';
import { freeTierSidebarSections } from './free-tier-sidebar-nav';

import { prisma } from '~/utils/db.server';
import { shouldRedirectClasslessStudent } from '~/utils/classless-student-gate';
import { formatUserContactLabel } from '~/utils/user-display';
import {
  GuidedTour,
  RestartToursButton,
  TourThisPageButton,
} from '~/components/guided-tour/guided-tour';
import { loadGuidedTours } from '~/domain/guided-tours/guided-tours.server';
import { TeachingAccessProvider } from '~/components/free-tier/teaching-access-context';
import { AssignmentCreatedYawp } from '~/components/free-tier/assignment-created-yawp';
import { WelcomeVideoDialog } from '~/components/free-tier/welcome-video-dialog';
import type { TeachingAccessShellState } from '~/domain/free-tier/teaching-access-shell.server';
import { getMembershipId } from '~/cookies/membership-id.server';
import {
  appRouteDocumentTitle,
  resolveAppMobileTopBarTitle,
} from '~/utils/app-mobile-top-bar-title';

export const NavExpandedContext = createContext({
  isMobileNavOpen: false,
  setIsMobileNavOpen: (() => {}) as any,
});

export const handle: BreadcrumbHandle = { breadcrumb: 'Home' };

async function loadYawpOnAssignmentCreate(profile: {
  role: string;
  organization: { id: string; plan: string | null };
}) {
  const { yawpOnAssignmentCreate } =
    await import('~/domain/assignments/yawp-on-assignment-create');
  if (profile.role !== 'TEACHER') return false;
  if (profile.organization.plan === 'FREE_CLASSROOM') return true;
  const { isFeatureFlagEnabled } =
    await import('~/domain/feature-flags/feature-flags.server');
  const { YAWP_ON_ASSIGNMENT_CREATE_FLAG } =
    await import('~/domain/feature-flags/feature-flags');
  return yawpOnAssignmentCreate({
    role: profile.role,
    plan: profile.organization.plan,
    schoolFlagOn: await isFeatureFlagEnabled(
      YAWP_ON_ASSIGNMENT_CREATE_FLAG,
      profile.organization.id
    ),
  });
}

/** Teachers whose students get the Yawp! on submit see the builders' Celebration sound switch. */
async function loadCelebrationSoundSwitch(profile: {
  role: string;
  organization: { id: string; plan: string | null };
}) {
  if (profile.role !== 'TEACHER') return false;
  const { isYawpOnStudentSubmitOn } =
    await import('~/domain/submissions/yawp-on-student-submit.server');
  return isYawpOnStudentSubmitOn(profile.organization).catch(() => false);
}

export async function loader({ request }: LoaderFunctionArgs) {
  const pathname = new URL(request.url).pathname;
  if (
    pathname.startsWith('/app/tester/') &&
    pathname !== '/app/tester/feedback'
  ) {
    await requireMockAdmin(request);
    return data({
      mockAdminAvailable: true,
      freeAccountUsage: null,
      schoolYearScope: {
        selected: ALL_SCHOOL_YEARS,
        options: [] as string[],
        isStudent: false,
      },
        guidedTours: null,
        teachingAccess: { variant: 'none' } satisfies TeachingAccessShellState,
      });
  }
  const userId = await requireUserId(request);
  const mockAdminAvailable = await canUseMockAdmin(userId);
  const { isFreeTierEnabled } =
    await import('~/domain/feature-flags/feature-flags.server');
  const { isDevPanelRuntimeEnabled } =
    await import('~/dev-panel/dev-panel-runtime.server');
  const freeTierFeatureOn = await isFreeTierEnabled();
  const freeTierRouteOpen =
    freeTierFeatureOn || isDevPanelRuntimeEnabled();
  const { loadFreeTierGateApplication, enforceFreeTierTeacherGate } =
    await import('~/domain/free-tier/free-tier-gate.server');
  const freeTierApplication = freeTierRouteOpen
    ? await loadFreeTierGateApplication(userId)
    : null;

  if (freeTierApplication) {
    const { retryFreeClassroomProvisioningForUser } =
      await import('~/domain/free-tier/provision-free-classroom.server');
    const { ensureLockedPreviewClassroomForUserBestEffort } =
      await import('~/domain/free-tier/locked-preview.server');
    await ensureLockedPreviewClassroomForUserBestEffort(userId);
    try {
      await retryFreeClassroomProvisioningForUser(userId);
    } catch (error) {
      const { buildSafeErrorForLog } = await import('~/utils/server-error-request-context.server');
      console.error('free_tier_classroom_provision_retry_failed', {
        userId,
        error: buildSafeErrorForLog(error),
      });
    }
    await enforceFreeTierTeacherGate({
      userId,
      pathname,
      organizationPlan: 'FREE_CLASSROOM',
      application: freeTierApplication,
    });
    if (pathname.startsWith('/app/free-tier')) {
      return data({
        mockAdminAvailable,
        freeAccountUsage: null,
        schoolYearScope: {
          selected: ALL_SCHOOL_YEARS,
          options: [],
          isStudent: false,
        },
        guidedTours: null,
        teachingAccess: { variant: 'none' } satisfies TeachingAccessShellState,
      });
    }
  }

  const profile = await requireMembership(request, userId);
  if (freeTierRouteOpen && profile.role === 'TEACHER') {
    await enforceFreeTierTeacherGate({
      userId,
      pathname,
      organizationPlan: profile.organization.plan,
      application: freeTierApplication,
    });
  }

  if (profile.role === 'STUDENT' && !profile.isOrgOwner) {
    const classCount =
      (
        await prisma.orgMembership.findUnique({
          where: { id: profile.id },
          select: { _count: { select: { classesAsStudent: true } } },
        })
      )?._count.classesAsStudent ?? 0;

    if (
      shouldRedirectClasslessStudent({
        role: profile.role,
        isOrgOwner: profile.isOrgOwner,
        classCount,
        pathname: new URL(request.url).pathname,
      })
    ) {
      throw redirect('/app');
    }
  }

  const [selected, options] = await Promise.all([
    resolveSchoolYearScopeForMembership(request, profile),
    schoolYearsForMembership(profile),
  ]);

  // The selected year always has to be on the list, or the control renders
  // blank and a student who landed on a year through the shared cookie has no
  // way to read what they are looking at, let alone change it.
  const selectableOptions =
    selected === ALL_SCHOOL_YEARS || options.includes(selected)
      ? options
      : [selected, ...options].sort((a, b) => b.localeCompare(a));

  // Free classroom teachers get page tours instead of a hands-on orientation.
  const guidedTours = await loadGuidedTours(userId, profile, request);
  const { loadTeachingAccessShellState } =
    await import('~/domain/free-tier/teaching-access-shell.server');
  const teachingAccess = freeTierRouteOpen
    ? await loadTeachingAccessShellState({
        userId,
        membershipId: await getMembershipId(request),
        role: profile.role,
        organizationPlan: profile.organization.plan,
        organizationId: profile.organization.id,
      })
    : ({ variant: 'none' } satisfies TeachingAccessShellState);
  // Brian's welcome video: opens once for a free classroom teacher, then
  // stays in Help. Waiting teachers have a free tier application to check.
  const { loadWelcomeVideo } =
    await import('~/domain/free-tier/welcome-video.server');
  const welcomeVideo = freeTierRouteOpen
    ? await loadWelcomeVideo({
        userId,
        membershipId: await getMembershipId(request),
        membership: profile,
        checkWaiting: freeTierApplication != null,
      })
    : null;
  // The sidebar hides Teacher's Lounge unless told to show it: the Lounge is
  // on for this teacher's school, or they are on its access list.
  const { isTeacherLoungeNavVisibleForMember } =
    await import('~/domain/teacher-lounge/teacher-lounge-temporary-disable.server');
  const teacherLoungeNavVisible = await isTeacherLoungeNavVisibleForMember({
    userId,
    role: profile.role,
    orgId: profile.organization.id,
  });
  return data({
    mockAdminAvailable,
    // The Yawp! celebration when an assignment is created: free-tier teachers,
    // and school teachers where the yawp-on-assignment-create flag is on.
    yawpOnAssignmentCreate: await loadYawpOnAssignmentCreate(profile),
    // The assignment builders' Celebration sound switch (Brian, Dec 14):
    // shown where students get the Yawp! on submit.
    celebrationSoundSwitch: await loadCelebrationSoundSwitch(profile),
    freeAccountUsage: await readFreeAccountUsage(
      profile,
      freeTierRouteOpen,
      userId
    ),
    schoolYearScope: {
      selected,
      options: selectableOptions,
      isStudent: profile.role === 'STUDENT',
    },
    guidedTours,
    teachingAccess,
    teacherLoungeNavVisible,
    welcomeVideo,
  });
}

const EditNameSchema = z.object({
  name: NameSchema,
});

function normalizePathname(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function isAppNavLinkActive(linkTo: string, pathname: string) {
  const normalized = normalizePathname(pathname);

  if (linkTo === '/app') {
    return normalized === '/app';
  }

  return normalized === linkTo || normalized.startsWith(`${linkTo}/`);
}

export default function Route() {
  const navigation = useNavigation();
  const location = useLocation();
  const user = useUser();
  const shellData = useLoaderData<typeof loader>();
  const { schoolYearScope, guidedTours, mockAdminAvailable, teachingAccess } =
    shellData;
  const freeAccountUsage =
    'freeAccountUsage' in shellData ? shellData.freeAccountUsage : null;
  const yawpOnAssignmentCreate =
    'yawpOnAssignmentCreate' in shellData && shellData.yawpOnAssignmentCreate;
  // Missing on the early free-tier and mock-admin returns: hidden there.
  const teacherLoungeNavVisible =
    'teacherLoungeNavVisible' in shellData
      ? shellData.teacherLoungeNavVisible
      : false;
  const teachingLockedNav =
    teachingAccess.variant === 'locked' ||
    teachingAccess.variant === 'loading';
  const usageNavLoading =
    navigation.state === 'loading' && Boolean(freeAccountUsage);
  const rootData =
    useRouteLoaderData<RootRoute.ComponentProps['loaderData']>('root');
  const isReadOnlyImpersonation = rootData?.impersonation?.isReadOnly ?? false;
  const welcomeVideo =
    'welcomeVideo' in shellData ? shellData.welcomeVideo : null;
  const welcomeVideoAutoOpen =
    Boolean(welcomeVideo?.autoOpen) && !isReadOnlyImpersonation;
  const [isWelcomeVideoOpen, setIsWelcomeVideoOpen] =
    useState(welcomeVideoAutoOpen);
  // Page tours wait until the welcome video that opened on its own is closed,
  // so the two never show at once; the tour's welcome card comes next.
  const [holdToursForWelcomeVideo, setHoldToursForWelcomeVideo] =
    useState(welcomeVideoAutoOpen);
  const welcomeVideoRecorded = useRef(false);
  useEffect(() => {
    if (!welcomeVideoAutoOpen || welcomeVideoRecorded.current) return;
    welcomeVideoRecorded.current = true;
    void fetch('/api/free-tier/welcome-video', {
      method: 'POST',
      body: new FormData(),
    }).catch(() => {});
  }, [welcomeVideoAutoOpen]);
  const mobileNavTrigger = useRef<HTMLButtonElement>(null);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState(false);

  const matches = useMatches();
  const isInAssistants = !!matches.find((m) => m.id.includes('app.assistants'));

  const navState = useNavState();
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint === 'base' || breakpoint === 'sm';
  useFreeTierNavAutoCollapse(Boolean(freeAccountUsage) && !isMobile);
  const navPrefExpanded = navState === 'expanded';
  const navExpanded = appShellNavExpanded({
    isMobile,
    mobileNavOpen: isMobileNavOpen,
    navPrefExpanded,
  });
  const mobileDrawer = appShellUsesMobileDrawer(isMobile);
  const freeUsageRows = freeAccountUsage
    ? usageMeterRows(freeAccountUsage, {
        lessonPlannerAvailable: rootData?.lessonPlannerEnabled ?? false,
      })
    : [];

  const mobileTopBarTitle = resolveAppMobileTopBarTitle(
    matches,
    location.pathname
  );

  useEffect(() => {
    if (!isMobile) return;
    document.title = appRouteDocumentTitle(mobileTopBarTitle);
  }, [isMobile, mobileTopBarTitle]);

  const onSwipe = useCallback(
    (direction: 'left' | 'right') => {
      if (direction === 'right' && !isMobileNavOpen) {
        setIsMobileNavOpen(true);
      } else if (direction === 'left' && isMobileNavOpen) {
        setIsMobileNavOpen(false);
      }
    },
    [isMobileNavOpen]
  );

  const swipeEvents = useOnSwipe({ onSwipe });

  // Close the navigation bar when the route changes
  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [location]);

  useEffect(() => {
    if (isDocumentRoutePath(location.pathname)) return;
    writeLastNonDocumentRoute(
      `${location.pathname}${location.search}${location.hash}`
    );
  }, [location.hash, location.pathname, location.search]);

  const isClassDetailRoute = /^\/app\/my-classes\/[^/]+/.test(
    location.pathname
  );

  const isFreeTierOnboardingShell =
    location.pathname.startsWith('/app/free-tier');

  if (isFreeTierOnboardingShell) {
    return (
      <main data-app-shell className="min-h-screen bg-background">
        <Outlet key={location.pathname} />
      </main>
    );
  }

  return (
    <main
      data-app-shell
      className={cn(
        'flex h-screen min-h-screen overflow-hidden bg-background',
        {
          'overflow-hidden': isMobileNavOpen,
        }
      )}
    >
      {/* Left navigation panel */}
      <nav
        data-tour="app-nav"
        className={cn(
          'z-20 flex h-full min-h-0 -translate-x-full transform flex-col border-r transition-all duration-300 ease-in-out max-sm:fixed max-sm:inset-y-0 max-sm:left-0 sm:static sm:translate-x-0',
          {
            'translate-x-0': isMobileNavOpen,
            'max-sm:pointer-events-none': mobileDrawer && !isMobileNavOpen,
            'max-sm:pointer-events-auto': mobileDrawer && isMobileNavOpen,
            'w-[56px] min-w-0 items-center': !navExpanded && !mobileDrawer,
          }
        )}
      >
        <div
          data-testid="app-nav-header"
          className={cn('mt-1 flex py-2', {
            'mx-2 justify-between p-3': navExpanded,
            'justify-center': !navExpanded,
          })}
        >
          {navExpanded ? (
            <>
              <Link to=".">
                <img
                  src="/img/logo_for_light_mode.png"
                  alt="Logo"
                  className="app-nav-expanded-logo h-auto w-24 rounded object-cover py-2"
                />
              </Link>
              <NavStateSwitch>
                {({ fetcher }) => (
                  <AppNavHeaderCollapseButton
                    disabled={['submitting', 'loading'].includes(fetcher.state)}
                  />
                )}
              </NavStateSwitch>
            </>
          ) : (
            <NavStateSwitch>
              {({ fetcher }) => (
                <div className="app-nav-collapsed-logo-swap group relative hidden size-11 shrink-0 sm:block">
                  <Link
                    to="."
                    className="absolute inset-0 flex items-center justify-center rounded-xl transition-opacity group-hover:pointer-events-none group-hover:opacity-0 group-focus-within:pointer-events-none group-focus-within:opacity-0"
                  >
                    <img
                      src="/img/logo_for_light_mode.png"
                      alt="Logo"
                      className="app-nav-collapsed-logo size-10 object-contain"
                    />
                  </Link>
                  <Button
                    type="submit"
                    size="icon-sm"
                    variant="ghost"
                    className="absolute inset-0 size-11 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                    aria-label="Expand app navigation"
                    disabled={['submitting', 'loading'].includes(fetcher.state)}
                  >
                    <DoubleArrowRightIcon />
                  </Button>
                </div>
              )}
            </NavStateSwitch>
          )}
          <Button
            variant="outline"
            size="icon-sm"
            className={cn({ 'sm:hidden': navExpanded, hidden: !navExpanded })}
            aria-label="Close app navigation"
            onClick={() => setIsMobileNavOpen(false)}
          >
            <XIcon />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {mockAdminAvailable && (
            <Link
              to="/app/tester/waitlist"
              aria-label="Tester queues"
              title="Tester queues"
              className="flex items-center gap-2 rounded p-2"
            >
              {appSidebarIcons.settings}
              {navExpanded && 'Tester queues'}
            </Link>
          )}
          <SidebarNavLinks
            sections={
              freeAccountUsage ? freeTierSidebarSections() : FLAT_SIDEBAR_SECTIONS
            }
            user={user}
            teacherLoungeNavVisible={teacherLoungeNavVisible}
            navExpanded={navExpanded}
            pathname={location.pathname}
            isAppNavLinkActive={isAppNavLinkActive}
            forceFullNavigation={isClassDetailRoute}
            renderLinkTrailing={
              freeAccountUsage
                ? (link) =>
                    renderFreeTierNavTrailing({
                      link,
                      usage: freeAccountUsage,
                      loading: usageNavLoading,
                      navExpanded,
                      isMobile,
                    })
                : undefined
            }
            renderNavRow={
              freeAccountUsage
                ? ({ link, isActive, rowClassName, linkClassName, icon }) =>
                    renderFreeTierNavRow({
                      link,
                      usage: freeAccountUsage,
                      loading: usageNavLoading,
                      navExpanded,
                      isMobile,
                      isActive,
                      rowClassName,
                      linkClassName,
                      forceFullNavigation: isClassDetailRoute,
                      icon,
                    })
                : undefined
            }
          />
        </div>
        <div className="flex shrink-0 flex-col justify-end">
          {guidedTours && !isReadOnlyImpersonation ? (
            <TourThisPageButton
              navExpanded={navExpanded}
              onClick={() => setIsMobileNavOpen(false)}
              waitingForApproval={guidedTours.waitingForApproval}
              audience={guidedTours.audience}
            />
          ) : null}
          <AppNavNeedHelp
            navExpanded={navExpanded}
            isStudent={schoolYearScope.isStudent}
            onOpenWelcomeVideo={
              welcomeVideo
                ? () => {
                    setIsMobileNavOpen(false);
                    setIsWelcomeVideoOpen(true);
                  }
                : undefined
            }
          />
          <Popover open={isSettingsMenuOpen} onOpenChange={setIsSettingsMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Settings"
                className="block w-full border-0 bg-transparent p-0 text-inherit"
              >
                <div
                  data-testid="app-nav-settings"
                  className="flex items-center gap-2 transition"
                >
                  {appSidebarIcons.settings}
                  {navExpanded ? <p className="">Settings</p> : null}
                </div>
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="right"
              align="end"
              sideOffset={18}
              collisionPadding={8}
              className="max-h-[var(--radix-popover-content-available-height)] w-72 overflow-y-auto p-0"
            >
              <div className="flex items-start justify-between gap-2 border-b p-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-sm font-bold">{user.name}</p>
                  <p className="break-words text-sm text-muted-foreground">
                    {formatUserContactLabel(user)}
                  </p>
                </div>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="shrink-0 opacity-40 hover:opacity-100"
                  aria-label="User settings"
                  disabled={isReadOnlyImpersonation}
                  title={
                    isReadOnlyImpersonation
                      ? 'Read-only impersonation active'
                      : 'User settings'
                  }
                  onClick={() => setIsSettingsOpen(true)}
                >
                  <Cog size={18} />
                </Button>
              </div>
              {/* Organization / Membership selector */}
              {user.memberships?.length ? (
                <div className="max-h-64 overflow-auto p-1 border-b space-y-1">
                  {user.memberships.map((m) => {
                    const isSelected = user.selectedMembership
                      ? user.selectedMembership?.id === m.id
                      : user.memberships?.[0]?.id === m.id;
                    return (
                      <Form
                        method="POST"
                        action="/api/membership-id"
                        key={m.id}
                      >
                        <input
                          type="hidden"
                          name="intent"
                          value="switch-membership"
                        />
                        <input type="hidden" name="membershipId" value={m.id} />
                        <Button
                          type="submit"
                          size="sm"
                          variant={isSelected ? 'secondary' : 'ghost'}
                          className="w-full justify-between rounded-lg px-3 py-2 disabled:opacity-100 disabled:bg-foreground/10 disabled:font-bold"
                          disabled={isSelected}
                        >
                          <span className="flex min-w-0 flex-col text-left">
                            <span className="truncate">
                              {m.organization?.name ?? 'Organization'}
                            </span>
                          </span>
                          {isSelected ? <Check size={16} /> : null}
                        </Button>
                      </Form>
                    );
                  })}
                </div>
              ) : null}
              {schoolYearScope ? (
                <div className="space-y-1.5 border-b p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    School year
                  </p>
                  <SchoolYearScopeSwitcher scope={schoolYearScope} />
                  <p className="text-xs text-muted-foreground">
                    {schoolYearScope.isStudent
                      ? 'Shows the classes and work from this year. Switch back any time — nothing is ever removed.'
                      : 'Shows only this year’s classes and grading. Students always keep their earlier work.'}
                  </p>
                </div>
              ) : null}
              {freeAccountUsage && freeUsageRows.length > 0 ? (
                <div
                  className="border-b p-3"
                  data-testid="app-nav-settings-usage"
                >
                  <UsageThisMonth
                    rows={freeUsageRows}
                    renewsAtIso={freeAccountUsage.renewsAt}
                  />
                </div>
              ) : null}
              {/* Reset is refused until approval: only the waiting tour is saved. */}
              {guidedTours &&
              !guidedTours.waitingForApproval &&
              !isReadOnlyImpersonation ? (
                <div className="border-b p-1">
                  <RestartToursButton className="w-full justify-start gap-2 rounded-lg" />
                </div>
              ) : null}
              <Form action="/auth/logout" method="POST" className="p-1">
                <Button
                  type="submit"
                  size="sm"
                  variant="ghost"
                  className="text-destructive rounded-lg w-full justify-start gap-2 transition hover:text-destructive hover:bg-destructive/10"
                >
                  <ExitIcon />
                  Log out
                </Button>
              </Form>
            </PopoverContent>
          </Popover>
        </div>
      </nav>
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-all duration-300 ease-in-out sm:min-w-0',
          {
            'opacity-50': !isInAssistants && isMobileNavOpen,
          }
        )}
        onClick={
          isMobileNavOpen && !isInAssistants
            ? () => setIsMobileNavOpen(false)
            : undefined
        }
        {...swipeEvents}
      >
        {isReadOnlyImpersonation ? (
          <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900">
            Read-only impersonation active. You can navigate the app, but
            creates, edits, and deletes are disabled.
          </div>
        ) : null}
        {/* Mobile top menu */}
        <div
          className={cn(
            'flex items-center justify-between border-b bg-background p-2 sm:hidden',
            { 'opacity-50': !isInAssistants && isMobileNavOpen }
          )}
        >
          <Button
            variant="outline"
            size="icon"
            ref={mobileNavTrigger}
            aria-label={freeAccountUsage ? 'Open app navigation' : undefined}
            onClick={() => setIsMobileNavOpen(true)}
            className="relative"
          >
            <HamburgerIcon />
            {freeAccountUsage &&
            freeTierNavMobileWarningDot(freeAccountUsage, usageNavLoading) ? (
              <span
                className="absolute right-1 top-1 size-2 rounded-full bg-primary"
                aria-hidden
              />
            ) : null}
          </Button>
          <div className="flex items-center">
            <span className="px-3 text-sm font-medium">{mobileTopBarTitle}</span>
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => window.location.reload()}
          >
            <ReloadIcon />
          </Button>
        </div>
        {/*
          min-h-0 lets the Outlet shrink to the space actually left after the
          banners and mobile menu above, instead of the browser giving it
          height:100% of this whole column (which double-counts that chrome
          and pushes fixed-height app shells like the Reporter off-screen).
        */}
        <TeachingAccessProvider
          state={
            teachingAccess ?? ({ variant: 'none' } satisfies TeachingAccessShellState)
          }
        >
          <NavExpandedContext.Provider
            value={{ isMobileNavOpen, setIsMobileNavOpen }}
          >
            <div className="min-h-0 flex-1">
              <Outlet key={location.pathname} />
            </div>
          </NavExpandedContext.Provider>
        </TeachingAccessProvider>
        {guidedTours && !isReadOnlyImpersonation && !holdToursForWelcomeVideo ? (
          <GuidedTour {...guidedTours} />
        ) : null}
        {yawpOnAssignmentCreate && !isReadOnlyImpersonation ? (
          <AssignmentCreatedYawp />
        ) : null}
      </div>
      {welcomeVideo ? (
        <WelcomeVideoDialog
          open={isWelcomeVideoOpen}
          onOpenChange={(open) => {
            setIsWelcomeVideoOpen(open);
            if (!open) setHoldToursForWelcomeVideo(false);
          }}
        />
      ) : null}
      <UserSettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        currentName={user.name || ''}
        readOnly={isReadOnlyImpersonation}
      />
    </main>
  );
}

function UserSettingsDialog({
  open,
  onOpenChange,
  currentName,
  readOnly,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  readOnly: boolean;
}) {
  const fetcher = useFetcher();
  const revalidator = useRevalidator();
  const [wasSubmitting, setWasSubmitting] = useState(false);
  const isLoading = fetcher.state !== 'idle';

  const form = useForm({
    fetcher,
    schema: EditNameSchema,
    method: 'POST',
    action: '/api/user/name',
    defaultValues: {
      name: currentName,
    },
  });

  useEffect(() => {
    if (open) {
      form.resetForm({ name: currentName });
      setWasSubmitting(false);
    }
  }, [open, currentName]);

  useEffect(() => {
    if (fetcher.state === 'submitting' || fetcher.state === 'loading') {
      setWasSubmitting(true);
    }
  }, [fetcher.state]);

  useEffect(() => {
    if (fetcher.state === 'idle' && wasSubmitting) {
      revalidator.revalidate();
      setWasSubmitting(false);
    }
  }, [fetcher.state, wasSubmitting, revalidator]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Manage your display name and accessibility preferences.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          <fetcher.Form {...form.getFormProps()} className="space-y-3">
            <FormInput
              scope={form.scope('name')}
              type="text"
              label="Display name"
              autoComplete="name"
              disabled={readOnly}
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={isLoading || readOnly}>
                Save name
              </Button>
            </div>
          </fetcher.Form>
          <div className="border-t pt-6">
            <ContrastPreferenceSwitch>
              {({ fetcher: contrastFetcher, highContrast, setPreference }) => (
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">High contrast</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Darken text and controls for stronger contrast. Off by
                      default.
                    </p>
                  </div>
                  <Switch
                    aria-label="High contrast"
                    checked={highContrast}
                    disabled={contrastFetcher.state !== 'idle'}
                    onCheckedChange={(checked) =>
                      setPreference(checked ? 'high' : 'standard')
                    }
                  />
                </div>
              )}
            </ContrastPreferenceSwitch>
          </div>
        </div>
        <DialogFooter className="mt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}
