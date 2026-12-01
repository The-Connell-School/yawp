/**
 * The page tour a free classroom teacher sees in place of a hands-on
 * orientation: a welcome card on each page they land on, and, if they take the
 * tour, a spotlight that walks through the page one element at a time.
 *
 * Mounted once in the app shell. It picks the tour from the URL; pages only
 * mark what a step points at with `data-tour="..."`. What each tour says lives
 * in app/domain/guided-tours/tours.ts.
 */
import * as PopoverPrimitive from '@radix-ui/react-popover';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CogIcon,
  Compass,
  FileText,
  House,
  Lightbulb,
  MonitorPlay,
  NotebookPen,
  School,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { Button } from '~/components/ui/button';
import {
  tourForPage,
  type TourAudience,
  type PageTour,
  type TourCardSide,
  type TourIcon,
  type TourId,
  type TourStatus,
  type TourStep,
} from '~/domain/guided-tours/tours';
import { cn } from '~/utils/misc';
import { readSkippedTours, writeSkippedTours } from './skipped-tours';

const ICONS: Record<TourIcon, typeof House> = {
  home: House,
  classes: Users,
  class: School,
  assignments: NotebookPen,
  documents: FileText,
  practice: BookOpen,
  lounge: MonitorPlay,
  planner: Lightbulb,
  organization: CogIcon,
  'assignment-type': NotebookPen,
  document: FileText,
  grading: ClipboardCheck,
};

/**
 * About how big the step card is, until it has rendered and can be measured,
 * to tell which side of an element it fits on.
 */
const STEP_CARD_HEIGHT = 240;
const STEP_CARD_WIDTH = 380;
/** Gap between the card and the element it points at. */
const STEP_CARD_OFFSET = 12;
/** Space kept between the card and the edge of the window. */
const STEP_CARD_EDGE = 16;
/** Room left around the spotlighted element, in pixels. */
const SPOTLIGHT_PADDING = 8;
/** Sent by the "Tour this page" item in the sidebar Settings menu. */
const START_EVENT = 'yawp:page-tour-start';
/** Sent by "Restart all tours" once the server has forgotten them. */
const RESET_EVENT = 'yawp:page-tour-reset';
/** Let the page draw before the welcome card slides in. */
const WELCOME_DELAY_MS = 400;

type Rect = { top: number; left: number; width: number; height: number };
type Size = { width: number; height: number };

type ActiveStep = {
  target: string | null;
  also: readonly string[];
  title: string;
  body: string;
  side?: TourCardSide;
  cardAt?: string;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'welcome' }
  | { kind: 'touring'; steps: ActiveStep[]; index: number };

function targetHasLayout(el: HTMLElement | null): el is HTMLElement {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) return true;
  // Nested rails and carousels sometimes report 0 getBoundingClientRect at
  // wide breakpoints while still occupying space in the layout tree.
  return el.offsetWidth > 0 && el.offsetHeight > 0;
}

/** Prefer a visible target when responsive layout renders duplicates (e.g. mobile + desktop rails). */
function findTarget(target: string | null) {
  if (!target || typeof document === 'undefined') return null;
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);
  for (const el of nodes) {
    if (targetHasLayout(el)) return el;
  }
  return nodes[0] ?? null;
}

/** On screen at all: not display:none, not slid off the side like the phone nav. */
function isShown(el: HTMLElement | null): el is HTMLElement {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  );
}

function sameRect(a: Rect | null, b: Rect | null) {
  return (
    a === b ||
    (!!a &&
      !!b &&
      a.top === b.top &&
      a.left === b.left &&
      a.width === b.width &&
      a.height === b.height)
  );
}

export type Placement = 'bottom' | 'top' | 'right' | 'left' | 'corner';

/**
 * The side of the element the step card goes on: the step's own side when the
 * whole card fits there, otherwise the first side it fits on. When it fits on
 * none (a section filling most of the screen), it sits in the bottom-right
 * corner over the page instead. A side is never kept just because a step asked
 * for it: a card past the edge of the window hides its words.
 */
export function stepCardPlacement(
  rect: Rect | null,
  view: Size,
  card: Size,
  preferred?: TourCardSide
): Placement {
  if (!rect) return 'bottom';
  const needed = {
    bottom: card.height + STEP_CARD_OFFSET + STEP_CARD_EDGE,
    top: card.height + STEP_CARD_OFFSET + STEP_CARD_EDGE,
    right: card.width + STEP_CARD_OFFSET + STEP_CARD_EDGE,
    left: card.width + STEP_CARD_OFFSET + STEP_CARD_EDGE,
  };
  const room = {
    bottom: view.height - (rect.top + rect.height),
    top: rect.top,
    right: view.width - (rect.left + rect.width),
    left: rect.left,
  };
  const order: TourCardSide[] = ['bottom', 'top', 'right', 'left'];
  if (preferred) order.unshift(preferred);
  return order.find((side) => room[side] >= needed[side]) ?? 'corner';
}

/**
 * A card above or below an element in the right half of the window lines up
 * with the element's right edge, so it grows toward the middle of the page
 * instead of over whatever sits along the right side.
 */
export function stepCardAlign(
  rect: Rect | null,
  view: Size,
  placement: Placement
): 'start' | 'center' | 'end' {
  if (!rect) return 'center';
  if (placement === 'corner') return 'end';
  if (placement === 'left' || placement === 'right') return 'start';
  return rect.left + rect.width / 2 > view.width / 2 ? 'end' : 'start';
}

/** Where the step card is attached, in viewport pixels. */
function cardAnchorStyle(
  rect: Rect | null,
  placement: Placement
): React.CSSProperties {
  if (!rect) return { top: '35%', left: '50%', width: 0, height: 0 };
  if (placement === 'corner') {
    return { bottom: 16, right: 16, width: 0, height: 0 };
  }
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  };
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * On the page enough to point at. A box with a real rect has to be in the
 * viewport horizontally, so a phone's closed sidebar is skipped. A box that
 * reports no rect but still has layout (a carousel before it paints) still
 * counts.
 */
function isPresentForTour(el: HTMLElement | null): el is HTMLElement {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) return isShown(el);
  return el.offsetWidth > 0 && el.offsetHeight > 0;
}

function targetExistsInDom(target: string | null) {
  if (!target || typeof document === 'undefined') return false;
  return document.querySelector(`[data-tour="${target}"]`) !== null;
}

function stepTargets(step: Pick<TourStep, 'target' | 'also'>) {
  return [step.target, ...(step.also ?? [])];
}

function stepIsPresent(step: Pick<TourStep, 'target' | 'also'>) {
  return stepTargets(step).some((target) =>
    isPresentForTour(findTarget(target))
  );
}

function toActiveStep(step: TourStep): ActiveStep {
  const present = stepTargets(step).filter((target) =>
    isPresentForTour(findTarget(target))
  );
  return {
    target: present[0] ?? step.target,
    also: present.slice(1),
    title: step.title,
    body: step.body,
    side: step.side,
    cardAt: step.cardAt,
  };
}

/** Steps whose element is on this page right now; a centered card if none are. */
export function resolveSteps(tour: PageTour): ActiveStep[] {
  let shown = tour.steps.filter((step) => stepIsPresent(step));
  if (shown.length < 2 && tour.id === 'waiting-preview') {
    const inDom = tour.steps.filter(
      (step) => step.target && targetExistsInDom(step.target)
    );
    if (inDom.length >= 2) shown = inDom;
  }
  if (shown.length) return shown.map(toActiveStep);
  return [
    {
      target: null,
      also: [],
      title: tour.welcome.title,
      body: tour.welcome.body,
    },
  ];
}

function recordOutcome(tourId: TourId, status: TourStatus) {
  const body = new FormData();
  body.set('tourId', tourId);
  body.set('status', status);
  // A plain request rather than a fetcher: saving this must not reload the
  // page's data underneath the teacher.
  void fetch('/api/guided-tours', { method: 'POST', body }).catch(() => {
    // Not worth interrupting anyone over; the card shows again next visit.
  });
}

/**
 * Everything here is position:fixed against the window, so it renders on
 * <body>: inside the app shell, a transformed ancestor would offset it.
 */
export function GuidedTour(props: {
  finishedTourIds: readonly string[];
  dismissedTourIds?: readonly string[];
  autoWelcomeSuppressed?: boolean;
  storageScope: string;
  /** Not yet approved: only the waiting tour, on the dashboard. */
  waitingForApproval?: boolean;
  audience?: TourAudience;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(<PageTourController {...props} />, document.body);
}

/**
 * The current page's tour. Most pages are known by their URL; a page whose URL
 * is not enough (an assignment type page) names itself with
 * `data-tour-variant`, read once the page has rendered.
 */
function usePageTour(
  waitingForApproval: boolean,
  audience: TourAudience = 'teacher'
) {
  const location = useLocation();
  const [variant, setVariant] = useState<string | null>(null);
  useEffect(() => {
    setVariant(
      document
        .querySelector('[data-tour-variant]')
        ?.getAttribute('data-tour-variant') ?? null
    );
  }, [location.pathname, location.key]);
  return tourForPage(location.pathname, variant, {
    waitingForApproval,
    audience,
  });
}

function recordSuppressAutoWelcome() {
  const body = new FormData();
  body.set('intent', 'suppress-auto-welcome');
  void fetch('/api/guided-tours', { method: 'POST', body }).catch(() => {
    // The card may reappear next visit if this fails.
  });
}

function PageTourController({
  finishedTourIds,
  dismissedTourIds = [],
  autoWelcomeSuppressed = false,
  storageScope,
  waitingForApproval = false,
  audience = 'teacher',
}: {
  finishedTourIds: readonly string[];
  dismissedTourIds?: readonly string[];
  autoWelcomeSuppressed?: boolean;
  storageScope: string;
  waitingForApproval?: boolean;
  audience?: TourAudience;
}) {
  const tour = usePageTour(waitingForApproval, audience);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  // Finished or skipped during this session, so a card stays closed before
  // the server's list catches up, and skips last until the next login.
  const [finishedHere, setFinishedHere] = useState<ReadonlySet<string>>(
    () => new Set(readSkippedTours(storageScope))
  );
  // After "Restart all tours" the server has no rows left, so the list this
  // page loaded with is out of date until the next full load.
  const [restarted, setRestarted] = useState(false);
  const [autoWelcomeOff, setAutoWelcomeOff] = useState(autoWelcomeSuppressed);
  const tourId = tour?.id ?? null;
  const finished =
    tourId !== null &&
    ((!restarted && finishedTourIds.includes(tourId)) ||
      finishedHere.has(tourId));
  const offerDontShowAgain =
    tourId !== null && dismissedTourIds.includes(tourId);

  useEffect(() => {
    setAutoWelcomeOff(autoWelcomeSuppressed);
  }, [autoWelcomeSuppressed]);

  useEffect(() => {
    setPhase({ kind: 'idle' });
    if (!tourId || finished || autoWelcomeOff) return;
    const timer = window.setTimeout(
      () => setPhase({ kind: 'welcome' }),
      WELCOME_DELAY_MS
    );
    return () => window.clearTimeout(timer);
    // Only a new page (or a first visit) opens the card.
  }, [tourId, finished, autoWelcomeOff]);

  const finish = useCallback(
    (status: TourStatus) => {
      if (!tour) return;
      setPhase({ kind: 'idle' });
      setFinishedHere((prev) => new Set(prev).add(tour.id));
      if (status === 'dismissed')
        writeSkippedTours(storageScope, [...readSkippedTours(storageScope), tour.id]);
      recordOutcome(tour.id, status);
    },
    [tour]
  );

  const start = useCallback(() => {
    if (!tour) return;
    let attempts = 0;
    const tryResolve = () => {
      const steps = resolveSteps(tour);
      const targetSteps = steps.filter((step) => step.target).length;
      if (targetSteps >= 2 || attempts >= 30) {
        setPhase({ kind: 'touring', steps, index: 0 });
        return;
      }
      attempts += 1;
      window.setTimeout(tryResolve, 200);
    };

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.setTimeout(tryResolve, 600);
      });
    });
  }, [tour]);

  useEffect(() => {
    window.addEventListener(START_EVENT, start);
    return () => window.removeEventListener(START_EVENT, start);
  }, [start]);

  useEffect(() => {
    const restart = () => {
      setRestarted(true);
      setFinishedHere(new Set());
      setAutoWelcomeOff(false);
      writeSkippedTours(storageScope, []);
      if (tourId) setPhase({ kind: 'welcome' });
    };
    window.addEventListener(RESET_EVENT, restart);
    return () => window.removeEventListener(RESET_EVENT, restart);
  }, [tourId]);

  const suppressAutoWelcome = useCallback(() => {
    setAutoWelcomeOff(true);
    setPhase({ kind: 'idle' });
    if (tourId) setFinishedHere((prev) => new Set(prev).add(tourId));
    recordSuppressAutoWelcome();
  }, [tourId]);

  if (!tour) return null;

  if (phase.kind === 'welcome') {
    return (
      <WelcomeCard
        tour={tour}
        onTakeTour={start}
        onSkip={() => finish('dismissed')}
        onDontShowAgain={offerDontShowAgain ? suppressAutoWelcome : undefined}
      />
    );
  }

  if (phase.kind === 'touring') {
    return (
      <TourSpotlight
        steps={phase.steps}
        index={phase.index}
        onIndexChange={(index) => setPhase({ ...phase, index })}
        // Closing partway is not skipping: nothing is recorded, so the
        // welcome card comes back next visit.
        onClose={() => setPhase({ kind: 'idle' })}
        onFinish={() => finish('completed')}
      />
    );
  }

  return null;
}

function WelcomeCard({
  tour,
  onTakeTour,
  onSkip,
  onDontShowAgain,
}: {
  tour: PageTour;
  onTakeTour: () => void;
  onSkip: () => void;
  onDontShowAgain?: () => void;
}) {
  const Icon = ICONS[tour.welcome.icon];
  const titleId = `guided-tour-welcome-${tour.id}`;
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onSkip(); } }}
      data-testid="guided-tour-welcome"
      className="fixed inset-x-4 bottom-4 z-50 rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg animate-in fade-in-0 slide-in-from-bottom-4 duration-300 motion-reduce:animate-none print:hidden sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[400px]"
    >
      <div className="flex gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon size={20} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 id={titleId} className="text-base font-semibold">
              {tour.welcome.title}
            </h2>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Close"
              className="-mr-1 -mt-1 rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <X size={18} />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {tour.welcome.body}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={onTakeTour}>
              Take a tour
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onSkip}>
              Skip
            </Button>
            {onDontShowAgain ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onDontShowAgain}
                data-testid="guided-tour-dont-show-again"
              >
                Don't show again
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Opens the current page's tour, for pages with their own menu instead of the sidebar. */
export function startPageTour() {
  window.dispatchEvent(new Event(START_EVENT));
}

/**
 * Replays the current page's tour. Lives in the sidebar so it never covers
 * page content; renders nothing on pages without a tour.
 */
export function TourThisPageButton({
  navExpanded,
  onClick,
  waitingForApproval = false,
  audience = 'teacher',
  variant = 'sidebar',
  className,
}: {
  navExpanded: boolean;
  onClick?: () => void;
  waitingForApproval?: boolean;
  audience?: TourAudience;
  /** "menu" renders a row for the Settings menu instead of a sidebar row. */
  variant?: 'sidebar' | 'menu';
  className?: string;
}) {
  const tour = usePageTour(waitingForApproval, audience);
  if (!tour) return null;
  const start = () => {
    onClick?.();
    window.dispatchEvent(new Event(START_EVENT));
  };
  if (variant === 'menu') {
    return (
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-label="Tour this page"
        data-testid="app-nav-tour-this-page"
        className={className}
        onClick={start}
      >
        <Compass size={16} aria-hidden="true" />
        Tour this page
      </Button>
    );
  }
  return (
    <button
      type="button"
      aria-label="Tour this page"
      onClick={start}
      className="app-nav-footer-action flex w-full items-center gap-2 text-left transition"
    >
      <Compass size={18} aria-hidden="true" />
      {navExpanded ? <span>Tour this page</span> : null}
    </button>
  );
}

/**
 * Forgets every tour the teacher finished or skipped, so each page greets
 * them again, starting with this one. Lives in the Settings menu.
 */
export function RestartToursButton({ className }: { className?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={pending}
      className={className}
      onClick={async () => {
        setPending(true);
        const body = new FormData();
        body.set('intent', 'reset');
        try {
          const response = await fetch('/api/guided-tours', {
            method: 'POST',
            body,
          });
          if (response.ok) window.dispatchEvent(new Event(RESET_EVENT));
        } catch {
          // Keep existing progress if the request fails; the teacher can retry.
        } finally {
          setPending(false);
        }
      }}
    >
      <Compass size={16} aria-hidden="true" />
      Restart all tours
    </Button>
  );
}

function TourSpotlight({
  steps,
  index,
  onIndexChange,
  onClose,
  onFinish,
}: {
  steps: ActiveStep[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onFinish: () => void;
}) {
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const [rects, setRects] = useState<Rect[]>([]);
  // The card's real size once drawn; a long step needs more room than a short one.
  const [cardSize, setCardSize] = useState<Size>({
    width: STEP_CARD_WIDTH,
    height: STEP_CARD_HEIGHT,
  });
  const [viewSize, setViewSize] = useState<Size>(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  );
  const titleId = 'guided-tour-step-title';

  // Bring the step's element into view and mark it, so it can be styled or
  // checked while it is the one being explained.
  const highlightTargets = [step.target, ...step.also].filter(
    (target): target is string => Boolean(target)
  );
  // The card attaches to the first highlighted box unless the step names one.
  const cardTarget =
    step.cardAt && highlightTargets.includes(step.cardAt)
      ? step.cardAt
      : highlightTargets[0];

  useEffect(() => {
    const nodes = highlightTargets
      .map((target) => findTarget(target))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!nodes.length) {
      setRects([]);
      return;
    }
    for (const el of nodes) el.setAttribute('data-tour-active', 'true');
    nodes[0]?.scrollIntoView({
      block: 'center',
      inline: 'nearest',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    return () => {
      for (const el of nodes) el.removeAttribute('data-tour-active');
    };
  }, [highlightTargets.join('|')]);

  // Follow the element while the page scrolls, resizes, or animates in.
  useEffect(() => {
    if (!highlightTargets.length) return;
    let frame = 0;
    const measure = () => {
      setViewSize((prev) =>
        prev.width === window.innerWidth && prev.height === window.innerHeight
          ? prev
          : { width: window.innerWidth, height: window.innerHeight }
      );
      // The card's box comes first, so the card can be placed against it.
      const ordered = [
        cardTarget,
        ...highlightTargets.filter((target) => target !== cardTarget),
      ];
      const next = ordered.flatMap((target) => {
        const box = findTarget(target)?.getBoundingClientRect();
        if (!box || box.width <= 0 || box.height <= 0) return [];
        return [
          {
            top: box.top - SPOTLIGHT_PADDING,
            left: box.left - SPOTLIGHT_PADDING,
            width: box.width + SPOTLIGHT_PADDING * 2,
            height: box.height + SPOTLIGHT_PADDING * 2,
          },
        ];
      });
      setRects((prev) =>
        prev.length === next.length &&
        prev.every((rect, index) => sameRect(rect, next[index] ?? null))
          ? prev
          : next
      );
      frame = window.requestAnimationFrame(measure);
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const target of highlightTargets) {
      const el = findTarget(target);
      if (el) ro.observe(el);
    }
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('resize', measure);
    visualViewport?.addEventListener('scroll', measure);
  window.addEventListener('scroll', measure, { passive: true, capture: true });
    return () => {
      window.cancelAnimationFrame(frame);
      ro.disconnect();
      visualViewport?.removeEventListener('resize', measure);
      visualViewport?.removeEventListener('scroll', measure);
      window.removeEventListener('scroll', measure, { capture: true });
    };
  }, [highlightTargets.join('|'), cardTarget]);

  // Text wraps differently from step to step, so measure the card as drawn.
  // A plain ref, not a callback ref kept in state: Radix hands the content a
  // new composed ref on each render, which would set state on every render.
  useEffect(() => {
    const cardNode = cardRef.current;
    if (!cardNode) return;
    const read = () => {
      const width = cardNode.offsetWidth;
      const height = cardNode.offsetHeight;
      if (!width || !height) return;
      setCardSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height }
      );
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(cardNode);
    return () => ro.disconnect();
  }, []);

  const anchor = rects[0] ?? null;
  const placement = stepCardPlacement(anchor, viewSize, cardSize, step.side);
  const align = stepCardAlign(anchor, viewSize, placement);

  return (
    <PopoverPrimitive.Root
      open
      modal
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {/* Dims the page and keeps clicks off it while the tour is open. */}
      <div
        aria-hidden="true"
        className={cn(
          'fixed inset-0 z-40 print:hidden',
          !anchor && 'bg-black/45'
        )}
      />
      {rects.map((rect, index) => (
        <div
          key={`${rect.top}-${rect.left}-${rect.width}-${index}`}
          aria-hidden="true"
          data-testid="guided-tour-spotlight"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
          className={cn(
            'pointer-events-none fixed z-40 rounded-xl ring-2 ring-primary transition-all duration-200 motion-reduce:transition-none print:hidden',
            index === 0 && 'shadow-[0_0_0_9999px_rgb(0_0_0/0.45)]'
          )}
        />
      ))}
      <PopoverPrimitive.Anchor asChild>
        <div
          aria-hidden="true"
          style={cardAnchorStyle(anchor, placement)}
          className="pointer-events-none fixed"
        />
      </PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          ref={cardRef}
          data-testid="guided-tour-step"
          aria-labelledby={titleId}
          side={placement === 'corner' ? 'top' : placement}
          align={align}
          sideOffset={placement === 'corner' ? 0 : STEP_CARD_OFFSET}
          collisionPadding={STEP_CARD_EDGE}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            nextRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnFocusRef.current?.isConnected) returnFocusRef.current.focus();
            else document.querySelector<HTMLElement>('[aria-label="Tour this page"], button[aria-label="Settings"], [data-testid="document-actions-menu"]')?.focus();
          }}
          onInteractOutside={(event) => event.preventDefault()}
          className="z-50 w-[min(380px,calc(100vw-32px))] rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg outline-none animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none print:hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold">
                {step.title}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Step {index + 1} of {steps.length}
              </p>
            </div>
            <PopoverPrimitive.Close
              aria-label="Close tour"
              className="-mr-1 -mt-1 rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <X size={18} />
            </PopoverPrimitive.Close>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{step.body}</p>
          <div className="mt-5 flex items-center justify-between gap-3">
            <ProgressPills count={steps.length} index={index} />
            <div className="flex items-center gap-2">
              {index > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label="Previous step"
                  onClick={() => onIndexChange(index - 1)}
                >
                  <ChevronLeft size={16} />
                </Button>
              ) : null}
              <Button
                ref={nextRef}
                type="button"
                size="sm"
                onClick={() => (isLast ? onFinish() : onIndexChange(index + 1))}
              >
                {isLast ? 'Finish' : 'Next'}
                {isLast ? null : (
                  <ChevronRight size={16} className="ml-1" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function ProgressPills({ count, index }: { count: number; index: number }) {
  if (count < 2) return <span />;
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 rounded-full transition-all motion-reduce:transition-none',
            i === index
              ? 'w-6 bg-primary'
              : i < index
                ? 'w-4 bg-primary/40'
                : 'w-4 bg-muted'
          )}
        />
      ))}
    </div>
  );
}
