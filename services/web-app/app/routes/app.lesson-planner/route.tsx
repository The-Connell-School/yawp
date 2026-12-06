import { SeeHowItWorksLink } from '~/components/how-it-works/guide';
import { MadeNotice } from '~/components/lesson-planner/made-notice';
import { DeckAskCard } from '~/components/lesson-planner/deck-ask-card';
import { useActiveTime } from '~/components/lesson-planner/use-active-time';
import { DeckPicturesProvider } from '~/components/lesson-planner/slide-picture';
import { picturedDecks, viewerDeckPictures } from '~/domain/lesson-planner/deck-pictures.server';
import {
  LessonPlannerMonthlyLimitNotice,
  lessonPlannerPausedPlaceholder,
  MonthlyUsageNotice,
  useFreeAccountUsage,
} from '~/components/free-account-usage';
import { previewLine } from '~/domain/lesson-planner/plain-preview';
import { replyTopScroll, transcriptScrollTarget } from '~/domain/lesson-planner/transcript-scroll';
import {
  SourceAttachButton,
  SourceChips,
  useSourceDocuments,
  type SourceDocumentsState,
  type SourceChip,
} from '~/components/lesson-planner/source-documents';
import { groupOptionParts } from '~/domain/lesson-planner/option-groups';
import type { ReplyPart } from '~/domain/lesson-planner/reply-parts';
import { OptionRow } from '~/components/ai-chat/option-row';
import { isLessonPlannerMonthlyExhausted, lessonPlannerMonthlyUsage } from '~/domain/free-tier/inapp-usage';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  Link,
  redirect,
  useFetcher,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
  type LoaderFunctionArgs,
} from 'react-router';
import { useTeachingAccess } from '~/components/free-tier/teaching-access-context';
import {
  FreeTierLockedPageHeader,
  useFreeTierLockedB2PageChrome,
} from '~/components/free-tier/free-tier-teacher-page-chrome';
import { TeachingAccessLessonPlannerSkeleton } from '~/components/free-tier/teaching-access-lesson-planner-skeleton';
import {
  ArrowUp,
  BookmarkCheck,
  BookmarkPlus,
  CornerDownRight,
  FileText,
  CirclePlay,
  Lightbulb,
  Loader2,
  ChevronDown,
  Plus,
  Printer,
  Send,
  CalendarRange,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  readStackPanelClosed,
  StackPanel,
  writeStackPanelClosed,
} from '~/components/lesson-planner/stack-panel';
import type { StackItem } from '~/domain/lesson-planner/stack-items';
import { Button } from '~/components/ui/button';
import { Textarea } from '~/components/ui/textarea';
import { cn } from '~/utils/misc';
import { prisma } from '~/utils/db.server';
import { getLessonPlannerAccess } from '~/utils/lesson-planner/lesson-planner-access.server';
import { getLessonPlannerReviewFlags } from '~/domain/feature-flags/feature-flags.server';
import { formatClassCardTitle } from '~/utils/class-display';
import { recommendedLessonPlannerPrompts } from '~/routes/api.domain.lesson-planner/build-system-prompt';
import { isExitTicketBuilderV3Enabled } from '~/domain/assignment-types/exit-ticket-builder-v3-gate.server';
import { parseAssistantMessage } from '~/components/ai-chat/parse-assistant-message';
import {
  LessonIntakeCard,
  type IntakeClass,
} from '~/components/ai-chat/lesson-intake-card';
import {
  LESSON_PLANNER_MARKDOWN_CLASS,
  MarkdownContent,
  printAssistantMessage,
} from '~/components/ai-chat/assistant-markdown';
import { SlideDeckCard } from '~/components/ai-chat/slide-deck-card';
import { hasSlideDeck, readSlideDeck, type Slide } from '~/domain/lesson-planner/slide-deck';
import { blockRef, createdFor, linksByToken, type PieceCreated } from '~/domain/lesson-planner/assignment-links';
import {
  DECK_SLOT,
  readLessonMaterials,
} from '~/domain/lesson-planner/lesson-material';
import { MaterialCard } from '~/components/ai-chat/material-card';
import { LessonAskCard } from '~/components/ai-chat/lesson-ask-card';
import {
  asksWorthShowing,
  readLessonAsks,
  plansSeveralDays,
} from '~/domain/lesson-planner/lesson-ask';
import {
  partsSummary,
  splitReplyParts,
} from '~/domain/lesson-planner/reply-parts';
import { linkMaterialTitles } from '~/domain/lesson-planner/lesson-material';
import { LessonResourceCard } from '~/components/ai-chat/lesson-resource-card';
import { DailyPagesCard } from '~/components/ai-chat/daily-pages-card';
import { ExitTicketCard } from '~/components/ai-chat/exit-ticket-card';
import { PracticeCard } from '~/components/ai-chat/practice-card';
import {
  loadPracticeContext,
  type PracticeContext,
} from '~/domain/lesson-planner/practice-context.server';
import { UnitPlanCard } from '~/components/ai-chat/unit-plan-card';
import { buildDayDisplay, buildDayRequest, readUnitPlan } from '~/domain/lesson-planner/unit-plan';
import { findWritingExerciseTypeIds } from '~/domain/lesson-planner/yawp-catalog.server';
import { hidePromptIds } from '~/domain/lesson-planner/prompt-ids';
import { teacherFacingMarkdown } from '~/domain/lesson-planner/step-type-tags';
import { overTime, planMinutes } from '~/domain/lesson-planner/plan-timing';
import { readPlanSteps, readStepHeading, splitAtStepHeadings, splitStepMoves } from '~/domain/lesson-planner/plan-steps';
import { outlineFromLesson } from '~/domain/lesson-planner/outline-from-lesson';
import { SegmentToggle } from '~/components/lesson-planner/segment-toggle';
import { TEMPLATE_DAYS, TEMPLATE_SLOTS, type LessonTemplate } from '~/domain/lesson-planner/lesson-templates';
import { TemplateChip, TemplateList } from './template-picker';
import { FULL_LESSON_FRAMING, stripPlanPreamble } from '~/domain/lesson-planner/plan-framing';
import { bulletTeacherMoves } from '~/domain/lesson-planner/teacher-moves-bullets';
import {
  isContextStep,
  needsDeckPicker,
  stepHandoutRequest,
  stepSlidesRequest,
  type DeckPickerStep,
} from '~/domain/lesson-planner/deck-pieces';
import { DeckPiecesDialog } from '~/components/lesson-planner/deck-pieces-dialog';
import { PlanQuickReference } from '~/components/lesson-planner/plan-quick-reference';
import { StepMakeActions } from '~/components/lesson-planner/step-make-actions';
import { announceStackChange, useStackChanges } from '~/components/lesson-planner/stack-channel';
import { DayLessonsCard } from '~/components/lesson-planner/day-lessons-card';
import { readPlanDays, readWeekFramework } from '~/domain/lesson-planner/plan-days';
import { keepAllPlan, segmentInStack, stepBlockKeys, stepSegments, stepsOfferingChoice } from '~/domain/lesson-planner/reply-pieces';
import {
  asksToSwapStarter,
  BUILD_FROM_STACK_REQUESTS,
  FOLLOW_ON_SUGGESTIONS,
  FROM_STACK_SUGGESTIONS,
  isDoneForToday,
  lectureSlidesRequest,
  isBuildFromStackRequest,
  isFileActionSuggestion,
  looksLikeLessonPlan,
  mentionsRoomPersonality,
  withStandardSuggestions,
} from '~/domain/lesson-planner/suggestions';
import { loadLessonSeed } from '~/domain/lesson-planner/lesson-seed.server';
import { LessonRail } from './lesson-rail';
import { PromptTiles } from './prompt-tiles';
import { useRotatingPlaceholder } from './rotating-placeholder';
import {
  PlanningProgressBar,
  type PlanningProgressState,
} from '~/components/ai-chat/planning-progress-bar';
import { LessonOutlineCard, type LessonOutlineView } from '~/components/ai-chat/lesson-outline-card';
import type { LivePicture } from '~/domain/lesson-planner/live-pictures';
import { LiveDeckStrip, withLivePicture, withLiveSlide, type LiveDeck } from '~/components/ai-chat/live-deck-strip';
import { PlanningFoundTicker } from '~/components/ai-chat/planning-found-ticker';
import { PLANNING_PROGRESS_START } from '~/domain/lesson-planner/planning-progress';
import { SHORT_TURN_GRACE_MS, showLoadingScreen } from '~/domain/lesson-planner/loading-screen';
import { cleanLessonTitle } from '~/domain/lesson-planner/lesson-title';

type PacketAudience = 'teacher' | 'student';

/** Shown when the turn never made it back — distinct from one the server refused. */
const PLANNER_UNREACHABLE =
  'That lesson did not come back. Please check your connection and try again.';
/** The planner answered, then stopped before the lesson was done. */
const PLANNER_UNFINISHED =
  'This lesson stopped before it reached you. It may still appear in your lessons in a minute; if not, please try again.';
/**
 * The planner answers at once (round 3, Nov 22): a request that has heard
 * nothing in this long never reached it, and is sent once more, with the same
 * request id, so it is never counted or built twice.
 */
const FIRST_LINE_MS = 30_000;

type ChatMessage = {
  /** 'stack': asked on the stack page, shown here as one compact line (run 3). */
  surface?: string | null;
  /** Absent only for an optimistic user turn that has not been written yet. */
  id?: string;
  role: 'user' | 'assistant';
  content: string;
  /** A button's turn shows this one line, with the request under Details (Kevin, Oct 25, note 5). */
  displayText?: string | null;
  /** Set when this reply is kept in the printable packet. */
  keptAudience?: PacketAudience | null;
};

type StackPieceRef = { materialId: string | null; created: PieceCreated | null };

export async function loader({ request }: LoaderFunctionArgs) {
  const access = await getLessonPlannerAccess(request);
  if (!access.allowed) {
    // Keep the feature invisible for orgs without it / non-teachers.
    throw redirect('/app');
  }

  const url = new URL(request.url);
  const selectedId = url.searchParams.get('c');

  const conversations = await prisma.lessonPlanConversation.findMany({
    where: { membershipId: access.membership.id, deletedAt: null },
    // packetTitle when the teacher named the lesson: naming it on the packet
    // should rename it everywhere, not just on that page.
    select: {
      id: true,
      title: true,
      packetTitle: true,
      updatedAt: true,
      publishedAt: true,
      // Whether this lesson has a stack to open onto. A published lesson opens
      // on the stack rather than the conversation, and one with nothing kept
      // would open on a page saying so.
      _count: {
        select: {
          messages: { where: { keptAt: { not: null } } },
          materials: true,
        },
      },
    },
    orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    take: 30,
  });

  const selected =
    selectedId != null
      ? await prisma.lessonPlanConversation.findFirst({
          where: {
            id: selectedId,
            membershipId: access.membership.id,
            deletedAt: null,
          },
          select: {
            id: true,
            title: true,
            unitId: true,
            unitDay: true,
            periodMinutes: true,
            messages: {
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                role: true,
                content: true,
                keptAudience: true,
                surface: true,
                displayText: true,
              },
            },
            materials: {
              select: {
                id: true,
                sourceMessageId: true,
                blockKey: true,
                kind: true,
                slot: true,
                editedAt: true,
                content: true,
                yawpHref: true,
                yawpCreatedAt: true,
              },
            },
            assignmentLinks: {
              select: { sourceMessageId: true, blockKey: true, yawpHref: true, createdFrom: true },
            },
            uploads: {
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                name: true,
                truncated: true,
                // A deck kept whole (Nov 1): its pictures and the teacher's choice.
                keptDeck: true,
                mode: true,
                _count: { select: { pictures: true } },
              },
            },
          },
        })
      : null;

  // Opened from a Class Summary next step: rebuild the opening ask on the
  // server from the stored insight, so the URL carries ids rather than text a
  // client could rewrite.
  const seed = selected
    ? null
    : await loadLessonSeed({
        membershipId: access.membership.id,
        classAssignmentId: url.searchParams.get('from'),
        stepIndex: url.searchParams.get('step'),
      });

  // Which days of this unit already have a lesson, so the board offers a way
  // back into a built day rather than building it a second time — and where
  // the map itself lives, so a day has a way home.
  const builtDays: Record<number, string> = {};
  let unitMapConversation: string | null = null;
  // The reply a week's day lessons were made from (Brian's run 5, round 2).
  let daysSourceMessageId: string | null = null;
  if (selected?.unitId) {
    const unit = await prisma.lessonPlanUnit.findFirst({
      where: { id: selected.unitId, deletedAt: null },
      select: { framework: true },
    });
    daysSourceMessageId = readWeekFramework(unit?.framework)?.sourceMessageId ?? null;
    const siblings = await prisma.lessonPlanConversation.findMany({
      where: { unitId: selected.unitId, deletedAt: null },
      select: { id: true, unitDay: true },
    });
    for (const sibling of siblings) {
      if (sibling.unitDay === null) unitMapConversation = sibling.id;
      else builtDays[sibling.unitDay] = sibling.id;
    }
  }
  // The unit this chat planned, saved in the library (Kevin, Oct 25, note 4).
  const savedUnit =
    selected?.unitId && selected.unitDay === null
      ? await prisma.lessonPlanUnit.findFirst({
          where: { id: selected.unitId, deletedAt: null },
          select: { id: true, title: true },
        })
      : null;

  // Needed to turn what the planner wrote into real assignments: the warm-up at
  // one end of the lesson and the check for understanding at the other. A class
  // starter has to reach its own sheet rather than Daily Pages, which grades
  // for depth a three-minute starter never asked for. Any of the three being
  // null for an org just means no button on that offer.
  const {
    dailyPages: dailyPagesTypeId,
    classStarter: classStarterTypeId,
    exitTicket: exitTicketTypeId,
  } = await findWritingExerciseTypeIds({
    membershipId: access.membership.id,
    organizationId: access.membership.organization.id,
  });
  // Writing Fundamentals practice the planner hands over becomes an assignment
  // from inside the lesson; the classes are only loaded where that is possible.
  const practice = await loadPracticeContext({
    request,
    membershipId: access.membership.id,
    writingPracticeEnabled: true,
  });

  // Brian's review: each change ships behind its own flag (see
  // docs/plans/2026-10-11-lesson-planner-brian-review.md).
  const reviewFlags = await getLessonPlannerReviewFlags(
    access.membership.organization.id
  );
  // The v3 exit ticket starter tile, under the same condition as the planner's
  // v3 hand-off: the school has the Exit Ticket type and the v3 builder.
  const exitTicketBuilderV3 =
    Boolean(exitTicketTypeId) &&
    (await isExitTicketBuilderV3Enabled(access.membership.organization.id));

  // Intake v2 (A1): the classes come from the teacher's real class list, not
  // from whatever the model guessed. Same scope as list_classes.
  const teacherClasses = reviewFlags.intakeV2
    ? (
        await prisma.class.findMany({
          where: {
            isArchived: false,
            teachers: { some: { id: access.membership.id } },
            school: { organizationId: access.membership.organization.id },
          },
          select: {
            id: true,
            title: true,
            grade: true,
            period: true,
            periodMinutes: true,
          },
          orderBy: [{ schoolYear: 'desc' }, { period: 'asc' }],
          take: 100,
        })
      ).map((klass) => ({
        id: klass.id,
        title: formatClassCardTitle(klass),
        periodMinutes: klass.periodMinutes,
      }))
    : [];

  // The teacher's lesson shapes, for "Build from my templates" (run 3).
  const templates: LessonTemplate[] = reviewFlags.templates
    ? (
        await prisma.lessonPlanTemplate.findMany({
          where: { membershipId: access.membership.id, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 30,
          select: { id: true, name: true, slots: true, periodMinutes: true, days: true },
        })
      ).flatMap((row) => {
        const slots = TEMPLATE_SLOTS.safeParse(row.slots);
        const days = row.days ? TEMPLATE_DAYS.safeParse(row.days) : null;
        return slots.success
          ? [{ id: row.id, name: row.name, slots: slots.data, periodMinutes: row.periodMinutes, days: days?.success ? days.data : null }]
          : [];
      })
    : [];

  return {
    reviewFlags,
    // The teacher's own pictures on this lesson's decks (Nov 1).
    deckPictures: selected
      ? await viewerDeckPictures(
          request,
          picturedDecks(selected.messages.map((message) => message.content))
        )
      : {},
    templates,
    teacherClasses,
    practice,
    dailyPagesTypeId,
    classStarterTypeId,
    exitTicketTypeId,
    conversations: conversations.map((conversation) => ({
      id: conversation.id,
      title: cleanLessonTitle(conversation.packetTitle?.trim() || conversation.title),
      published: Boolean(conversation.publishedAt),
      sectionCount:
        conversation._count.messages + conversation._count.materials,
    })),
    builtDays,
    daysSourceMessageId,
    unitMapConversation,
    savedUnit,
    selectedConversation: selected
      ? {
          id: selected.id,
          title: selected.title,
          unitId: selected.unitId,
          unitDay: selected.unitDay,
          // How long the lesson is, once the teacher said (Brian's run 2, B1).
          periodMinutes: selected.periodMinutes,
          messages: selected.messages as ChatMessage[],
          // "<messageId>:<blockKey>" for every material already in the packet,
          // so each card knows whether it has been added.
          addedMaterials: selected.materials.map(
            (material) => `${material.sourceMessageId}:${material.blockKey}`
          ),
          // Each filed piece by its card's token: its id, so creating it in
          // Yawp! can be remembered, and where to open it once it has been
          // (Brian's run 3, item 4).
          // The teacher's own documents for this lesson (Oct 21).
          uploads: reviewFlags.uploads
            ? selected.uploads.map(
                (upload): SourceChip => ({
                  id: upload.id,
                  name: upload.name,
                  truncated: upload.truncated,
                  deck:
                    upload.keptDeck && reviewFlags.uploadPictures
                      ? {
                          pictures: upload._count.pictures,
                          mode: upload.mode === 'teach' || upload.mode === 'refresh' ? upload.mode : null,
                        }
                      : null,
                })
              )
            : [],
          // Every piece with an assignment, filed or not, from the one record
          // the stack reads too (Oct 24 handoff, task 1).
          stackPieces: (() => {
            const links = linksByToken(selected.assignmentLinks);
            const pieces: Record<string, StackPieceRef> = {};
            for (const [token, created] of links) pieces[token] = { materialId: null, created };
            for (const material of selected.materials) {
              pieces[`${material.sourceMessageId}:${material.blockKey}`] = {
                materialId: material.id,
                created: createdFor(links, material),
              };
            }
            return pieces;
          })(),
          // A deck the teacher edited by hand (Brian's review, E2), which the
          // chat shows in place of the planner's.
          editedDeck: (() => {
            const deck = selected.materials.find(
              (material) => material.slot === DECK_SLOT && material.editedAt
            );
            return deck
              ? {
                  materialId: deck.id,
                  sourceMessageId: deck.sourceMessageId,
                  content: deck.content,
                }
              : null;
          })(),
          // What the lesson already holds, so the planner is not offered to
          // build something it has.
          lessonHas: {
            deck: selected.materials.some(
              (material) => material.kind === 'slides'
            ),
            handout: selected.materials.some((material) =>
              ['handout', 'sample', 'exit-ticket'].includes(material.kind)
            ),
          },
        }
      : null,
    recommendedPrompts: recommendedLessonPlannerPrompts({ exitTicketBuilderV3 }),
    seed,
  };
}

type LessonPlannerActionData = {
  conversationId?: string;
  messageId?: string;
  reply?: string;
  isNewConversation?: boolean;
  error?: string;
  unitId?: string | null;
  /** Set when the turn was a "build this day" click. */
  unitDay?: number | null;
  openedNewDay?: boolean;
  /** Pieces the turn filed into the stack itself: an uploaded deck's deck (Nov 4). */
  filed?: string[];
};

export default function LessonPlannerRoute() {
  const navigation = useNavigation();
  const { locked: teachingLocked, loading: teachingLoading } =
    useTeachingAccess();
  const freeTierB2 = useFreeTierLockedB2PageChrome();
  const freeUsage = useFreeAccountUsage();
  const {
    conversations,
    selectedConversation,
    recommendedPrompts,
    seed,
    dailyPagesTypeId,
    classStarterTypeId,
    exitTicketTypeId,
    practice,
    builtDays,
    daysSourceMessageId,
    unitMapConversation,
    savedUnit,
    reviewFlags,
    deckPictures,
    teacherClasses,
    templates,
  } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const fetcher = useFetcher<LessonPlannerActionData>();
  const revalidator = useRevalidator();
  // The streamed turn's result and its milestones. The turn is sent with a raw
  // fetch rather than the fetcher, because a fetcher cannot read a response as
  // it arrives.
  const [streamed, setStreamed] = useState<LessonPlannerActionData | null>(
    null
  );
  const [progress, setProgress] = useState<PlanningProgressState | null>(null);
  // Something to see while it writes (Dec 1): what it found, and the outline,
  // from which the teacher opens the full lesson when it is ready.
  const [foundItems, setFoundItems] = useState<string[]>([]);
  const [outline, setOutline] = useState<{ view: LessonOutlineView; messageId: string | null; open: boolean } | null>(null);
  // The slides as they are written, drawn small while it loads (Dec 2).
  const [liveDeck, setLiveDeck] = useState<LiveDeck | null>(null);
  // The loading screen only when the wait is long (Dec 2): what the server
  // said about this turn, and whether a quick one has run past its grace.
  const [expectLong, setExpectLong] = useState<boolean | null>(null);
  const [graceOver, setGraceOver] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(
    selectedConversation?.messages ?? []
  );
  // A Class Summary hand-off pre-fills the composer instead of auto-sending, so
  // the teacher can add their class's context before spending a turn.
  const [input, setInput] = useState(seed?.prompt ?? '');
  // The conversation created by the last send, until the URL/loader catch up.
  // Without it, a quick follow-up message would start a second conversation.
  const [pendingConversationId, setPendingConversationId] = useState<
    string | null
  >(null);
  // The turn currently in flight and which conversation it belongs to, so a
  // reply can never be appended to a different transcript.
  const [pendingSubmission, setPendingSubmission] = useState<{
    message: string;
    conversationKey: string;
    displayText?: string | null;
  } | null>(null);
  // The template a new lesson is being built from (run 3).
  const [activeTemplate, setActiveTemplate] = useState<LessonTemplate | null>(null);
  const [addedMaterials, setAddedMaterials] = useState<Set<string>>(
    () => new Set(selectedConversation?.addedMaterials ?? [])
  );
  const conversationId = selectedConversation?.id ?? pendingConversationId;
  const conversationKey = conversationId ?? 'new';
  // The teacher's own documents (Oct 21).
  const sources = useSourceDocuments({
    conversationId,
    saved: selectedConversation?.uploads ?? [],
    enabled: reviewFlags.uploads,
    deckChoices: { teach: reviewFlags.teachMySlides, refresh: reviewFlags.refreshMyDeck },
  });
  const transcriptRef = useRef<HTMLDivElement>(null);
  // Track the last fetcher result we merged so switching conversations (which
  // re-runs this effect with the same stale data) can't re-append a reply.
  const processedData = useRef<LessonPlannerActionData | null>(null);

  // A streamed turn is in flight exactly while there is a bar to draw.
  const isSending = fetcher.state !== 'idle' || progress !== null;
  // "Planned in" is working time (Nov 3): this page counts it.
  useActiveTime({ conversationId, enabled: reviewFlags.activeTime, waiting: isSending });
  // Whichever path answered. Only one runs per turn.
  const result = streamed ?? (fetcher.state === 'idle' ? fetcher.data : null);

  // Reset the local transcript when switching between saved conversations.
  useEffect(() => {
    setPendingConversationId(null);
    const persisted = selectedConversation?.messages ?? [];
    // Keep an in-flight question visible if it belongs to this conversation
    // (e.g. the loader refresh after the first turn created the conversation).
    setMessages(
      pendingSubmission &&
        pendingSubmission.conversationKey ===
          (selectedConversation?.id ?? 'new')
        ? [...persisted, { role: 'user', content: pendingSubmission.message, displayText: pendingSubmission.displayText ?? null }]
        : persisted
    );
    setAddedMaterials(new Set(selectedConversation?.addedMaterials ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConversation?.id]);

  // Merge the assistant reply back in once the action resolves.
  useEffect(() => {
    if (!result) return;
    if (processedData.current === result) return;
    processedData.current = result;
    const submission = pendingSubmission;
    const submittedHere = submission?.conversationKey === conversationKey;
    setPendingSubmission(null);

    if (result.error) {
      if (submittedHere) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: result!.error! },
        ]);
      }
      return;
    }
    if (result.filed?.length) {
      setAddedMaterials((prev) => new Set([...prev, ...result.filed!]));
    }
    if (result.reply) {
      // A "build this day" turn is written into that day's own conversation.
      // Move the teacher into it rather than appending a reply that belongs to
      // a different lesson — the map thread stays the map.
      const landedElsewhere =
        result.unitDay != null &&
        result.conversationId &&
        result.conversationId !== conversationId;
      if (landedElsewhere) {
        const next = new URLSearchParams(searchParams);
        next.set('c', result.conversationId!);
        setPendingConversationId(null);
        setSearchParams(next);
        return;
      }
      // If the teacher switched conversations while this turn was in flight,
      // don't append the reply here — the turn is persisted and will be there
      // when they reopen that lesson.
      if (!submittedHere) return;
      setMessages((prev) => [
        ...prev,
        {
          id: result!.messageId,
          role: 'assistant',
          content: result!.reply!,
        },
      ]);
      if (result.conversationId && !conversationId) {
        setPendingConversationId(result.conversationId);
        const next = new URLSearchParams(searchParams);
        next.set('c', result.conversationId);
        // The seed has been consumed by the first turn; drop it from the URL so
        // a refresh doesn't re-prefill the composer.
        next.delete('from');
        next.delete('step');
        // Replace so the browser back button doesn't bounce between states.
        setSearchParams(next, { replace: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  useEffect(() => {
    // The opening page is a page: scrolling it down puts its own heading and
    // box above the fold. While waiting, the bottom (the question and the
    // progress); once a reply is in, its top, to read down from (Kevin, Oct 22).
    const container = transcriptRef.current;
    const target = transcriptScrollTarget(messages, isSending);
    if (!container || !target) return;
    const replies = container.querySelectorAll<HTMLElement>('[data-role="assistant"]');
    const reply = target === 'reply-top' ? replies[replies.length - 1] : undefined;
    container.scrollTo({
      top: reply
        ? replyTopScroll({
            containerTop: container.getBoundingClientRect().top,
            scrollTop: container.scrollTop,
            replyTop: reply.getBoundingClientRect().top,
          })
        : container.scrollHeight,
      behavior: 'smooth',
    });
    // The count and the sending state, not every re-render of the messages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, isSending]);

  function startNewLesson() {
    // Clear immediately: the loader refresh only resets the transcript when the
    // selected conversation actually changes.
    setPendingConversationId(null);
    setMessages([]);
    setInput('');
    const next = new URLSearchParams(searchParams);
    next.delete('c');
    next.delete('from');
    next.delete('step');
    setSearchParams(next);
  }

  // Packet edits get their own fetcher so keeping a section never blocks — or
  // is blocked by — a chat turn in flight.
  const packetFetcher = useFetcher();
  // What the in-flight add-material submission was for, so a conflict
  // response can be resolved and, if the teacher confirms, resubmitted with
  // the same identifiers plus the override.
  const pendingMaterialRef = useRef<{
    messageId: string;
    materialKey: string;
    intent?: 'add-material' | 'replace-material';
  } | null>(null);

  function setKept(messageId: string, audience: PacketAudience | null) {
    if (!conversationId) return;
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId
          ? { ...message, keptAudience: audience }
          : message
      )
    );
    packetFetcher.submit(
      {
        intent: audience ? 'keep' : 'drop',
        conversationId,
        messageId,
        ...(audience ? { audience } : {}),
      },
      { method: 'post', action: '/api/domain/lesson-planner/packet' }
    );
  }

  // Filing a revision replaces the version it supersedes, so the card for the
  // older one has to stop claiming to be in the packet. And a slot the
  // teacher hand-edited refuses the same filing instead — ask before a
  // click in the chat erases an edit made in the stack.
  useEffect(() => {
    const data = packetFetcher.data as
      | { replaced?: string; conflict?: boolean }
      | undefined;
    if (!data) return;

    if (data.conflict) {
      const pending = pendingMaterialRef.current;
      pendingMaterialRef.current = null;
      if (!pending || !conversationId) return;
      const token = `${pending.messageId}:${pending.materialKey}`;
      // The optimistic add never actually happened — take the pill back off
      // while the teacher decides.
      setAddedMaterials((prev) => {
        if (!prev.has(token)) return prev;
        const next = new Set(prev);
        next.delete(token);
        return next;
      });
      const replace = window.confirm(
        // Plainer words (Brian's run 2): the teacher's edits, and what happens.
        'You edited this in your lesson. Replace your edits with this version?'
      );
      if (!replace) return;
      setAddedMaterials((prev) => new Set(prev).add(token));
      packetFetcher.submit(
        {
          intent: pending.intent ?? 'add-material',
          conversationId,
          messageId: pending.messageId,
          materialKey: pending.materialKey,
          confirmReplace: '1',
        },
        { method: 'post', action: '/api/domain/lesson-planner/packet' }
      );
      return;
    }

    // Whatever this filing took the place of stops claiming to be filed: one
    // revision (`replaced`), or every class starter a swap replaced.
    const gone = [
      ...(data.replaced ? [data.replaced] : []),
      ...((data as { replacedTokens?: string[] }).replacedTokens ?? []),
    ];
    if (!gone.length) return;
    setAddedMaterials((prev) => {
      if (!gone.some((token) => prev.has(token))) return prev;
      const next = new Set(prev);
      for (const token of gone) next.delete(token);
      return next;
    });
  }, [packetFetcher.data, conversationId]);

  // Brian's run 2 (A7): the stack beside the chat reloads whenever something
  // was filed or taken out from the chat.
  const [stackVersion, setStackVersion] = useState(0);
  useEffect(() => {
    if (packetFetcher.state === 'idle' && packetFetcher.data) {
      setStackVersion((version) => version + 1);
    }
  }, [packetFetcher.state, packetFetcher.data]);
  // After every change made here: tell other tabs, and settle on what the
  // server has (Brian's run 3, item 2).
  useEffect(() => {
    if (!stackVersion) return;
    announceStackChange(selectedConversation?.id);
    refreshStackTokens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stackVersion]);

  // "Add everything to the lesson" (Brian's run 2, A4): one piece per step and
  // block, so each can be refined in the stack. Shown as in at once; the
  // answer says which, if any, were left alone because they were hand-edited.
  const keepAllFetcher = useFetcher<{ added?: string[]; skipped?: string[] }>();
  const pendingKeepAll = useRef<string[]>([]);
  function keepAll(messageId: string, keys: string[], onlyThese = false) {
    if (!conversationId) return;
    const tokens = keys.map((key) => `${messageId}:${key}`);
    pendingKeepAll.current = tokens;
    setAddedMaterials((prev) => {
      const next = new Set(prev);
      for (const token of tokens) next.add(token);
      return next;
    });
    keepAllFetcher.submit(
      {
        intent: 'keep-all',
        conversationId,
        messageId,
        // One segment of the plan, not the whole reply (Brian's run 3).
        ...(onlyThese ? { materialKeys: keys.join(',') } : {}),
      },
      { method: 'post', action: '/api/domain/lesson-planner/packet' }
    );
  }

  // A whole-lesson deck is built from the lesson's parts (Kevin, Dec 6): the
  // parts the teacher picked go in the stack first, and the deck is asked for
  // once the stack has them, so the build reads the lesson it is for.
  const sendAfterFiling = useRef<string | null>(null);
  // A day built from a unit has a way home: the header, and the wrap-up.
  const goToUnitMap = () => {
    if (!unitMapConversation) return;
    const next = new URLSearchParams(searchParams);
    next.set('c', unitMapConversation);
    setSearchParams(next);
  };
  const dayOfUnit =
    selectedConversation?.unitDay != null && unitMapConversation ? selectedConversation.unitDay : null;
  function fileThenSend(messageId: string, keys: string[], message: string) {
    if (!keys.length || !conversationId) {
      send(message);
      return;
    }
    sendAfterFiling.current = message;
    keepAll(messageId, keys, true);
  }
  useEffect(() => {
    if (keepAllFetcher.state !== 'idle' || !sendAfterFiling.current) return;
    const message = sendAfterFiling.current;
    sendAfterFiling.current = null;
    send(message);
    // send is stable enough for a one-shot once the filing has landed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepAllFetcher.state]);

  // One segment that files as several pieces ("Framing" over three notes)
  // goes in or out as one (Brian's run 3, items 1, 2).
  function toggleSegmentPieces(messageId: string, keys: string[], add: boolean) {
    if (!conversationId) return;
    if (add) {
      keepAll(messageId, keys, true);
      return;
    }
    setAddedMaterials((prev) => {
      const next = new Set(prev);
      for (const key of keys) next.delete(`${messageId}:${key}`);
      return next;
    });
    packetFetcher.submit(
      { intent: 'remove-material', conversationId, messageId, materialKeys: keys.join(',') },
      { method: 'post', action: '/api/domain/lesson-planner/packet' }
    );
  }

  // Every "In your lesson" matches the stack, however it changed: here, on the
  // stack page, in the panel, or in another tab (Brian's run 3, item 2).
  const tokensFetcher = useFetcher<{ conversationId: string; tokens: string[] }>();
  const savedConversationId = selectedConversation?.id ?? null;
  function refreshStackTokens() {
    if (!reviewFlags.stackV2 || !savedConversationId) return;
    if (packetFetcher.state !== 'idle' || keepAllFetcher.state !== 'idle') return;
    tokensFetcher.load(
      `/api/domain/lesson-planner/packet?conversationId=${encodeURIComponent(savedConversationId)}&view=tokens`
    );
  }
  useStackChanges(reviewFlags.stackV2 ? savedConversationId : null, refreshStackTokens);
  useEffect(() => {
    const data = tokensFetcher.data;
    if (!data || data.conversationId !== savedConversationId) return;
    if (packetFetcher.state !== 'idle' || keepAllFetcher.state !== 'idle') return;
    setAddedMaterials(new Set(data.tokens));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokensFetcher.data]);
  useEffect(() => {
    const data = keepAllFetcher.data;
    if (!data?.added) return;
    const filed = new Set(data.added);
    const notFiled = pendingKeepAll.current.filter((token) => !filed.has(token));
    pendingKeepAll.current = [];
    if (notFiled.length) {
      setAddedMaterials((prev) => {
        const next = new Set(prev);
        for (const token of notFiled) next.delete(token);
        return next;
      });
    }
    if (data.skipped?.length) {
      toast(
        `Left your edited ${data.skipped.length === 1 ? 'piece' : 'pieces'} alone: ${data.skipped.join(', ')}.`
      );
    }
    setStackVersion((version) => version + 1);
  }, [keepAllFetcher.data]);

  // "Replace existing class starter with this one" (Brian's run 2, E1).
  function replaceMaterial(messageId: string, materialKey: string) {
    if (!conversationId) return;
    setAddedMaterials((prev) => new Set(prev).add(`${messageId}:${materialKey}`));
    pendingMaterialRef.current = { messageId, materialKey, intent: 'replace-material' };
    packetFetcher.submit(
      { intent: 'replace-material', conversationId, messageId, materialKey },
      { method: 'post', action: '/api/domain/lesson-planner/packet' }
    );
  }

  // A material goes into the packet on its own — the teacher wanted the
  // handout, not the whole lesson plan wrapped around it.
  function setMaterialAdded(
    messageId: string,
    materialKey: string,
    added: boolean
  ) {
    if (!conversationId) return;
    const token = `${messageId}:${materialKey}`;
    setAddedMaterials((prev) => {
      const next = new Set(prev);
      if (added) next.add(token);
      else next.delete(token);
      return next;
    });
    if (added) pendingMaterialRef.current = { messageId, materialKey };
    packetFetcher.submit(
      {
        intent: added ? 'add-material' : 'remove-material',
        conversationId,
        messageId,
        materialKey,
      },
      { method: 'post', action: '/api/domain/lesson-planner/packet' }
    );
  }

  // The panel opens on its own once there is something in the stack, unless
  // the teacher closed it (remembered on this device).
  const [panelClosed, setPanelClosed] = useState(true);
  useEffect(() => {
    setPanelClosed(readStackPanelClosed());
  }, []);
  function removedFromPanel(piece: StackItem) {
    if (piece.token) {
      setAddedMaterials((prev) => {
        if (!prev.has(piece.token!)) return prev;
        const next = new Set(prev);
        next.delete(piece.token!);
        return next;
      });
    } else if (piece.origin === 'reply') {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === piece.id ? { ...message, keptAudience: null } : message
        )
      );
    }
  }

  // Everything in the packet, however it got there. Counting only kept replies
  // left a teacher who filed a handout with no way to reach their own packet.
  const keptCount =
    messages.filter((message) => message.keptAudience).length +
    addedMaterials.size;

  // Brian's review (B6): "Slide deck from this stack" on the stack screen
  // lands here with ?build=deck and asks once. The parameter is dropped as it
  // is used, so a reload does not ask a second time.
  // "Rework it in the planner" from the stack page (run 3): the step is named
  // in the box, ready for the teacher to say what to change.
  // "Change" beside a unit's "Built for" (I4, F4; Nov 30): the purpose in the box, ready to edit and rebuild.
  const purposeToChange = searchParams.get('purpose');
  useEffect(() => {
    if (purposeToChange === null) return;
    setInput(`Rebuild this unit for: ${purposeToChange.slice(0, 200)}`);
    const next = new URLSearchParams(searchParams);
    next.delete('purpose');
    setSearchParams(next, { replace: true, preventScrollReset: true });
    // Once per click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purposeToChange]);
  const reworkStep = searchParams.get('rework');
  useEffect(() => {
    if (!reworkStep) return;
    setInput(`Rework “${reworkStep.slice(0, 120)}”: `);
    const next = new URLSearchParams(searchParams);
    next.delete('rework');
    setSearchParams(next, { replace: true });
    // Once per arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reworkStep]);

  // "Build this day" on the library's unit page lands here as ?buildDay=N
  // and builds that day from this chat's map, once (Kevin, Oct 25, note 4).
  const buildDayParam = searchParams.get('buildDay');
  const buildDayAsked = useRef(false);
  useEffect(() => {
    if (buildDayAsked.current || !buildDayParam || !conversationId || isSending) return;
    const dayNumber = Number(buildDayParam);
    const map = [...messages]
      .reverse()
      .map((message) => (message.role === 'assistant' ? readUnitPlan(message.content) : null))
      .find((outcome) => outcome?.kind === 'unit');
    const next = new URLSearchParams(searchParams);
    next.delete('buildDay');
    if (!map || map.kind !== 'unit') {
      setSearchParams(next, { replace: true });
      return;
    }
    const day = map.unit.days.find((candidate) => candidate.day === dayNumber);
    buildDayAsked.current = true;
    setSearchParams(next, { replace: true });
    if (!day || builtDays[day.day]) return;
    // After mount settles: the conversation's own reset runs on mount too, and
    // would otherwise clear the turn this just sent.
    setTimeout(() => send(buildDayRequest(map.unit, day), { day: day.day, title: day.title, display: buildDayDisplay(map.unit, day) }), 0);
    // Once per arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildDayParam, conversationId, messages.length]);

  const buildRequest = searchParams.get('build');
  const buildAsked = useRef(false);
  useEffect(() => {
    if (buildAsked.current || !reviewFlags.stackV2 || !conversationId) return;
    // "Build slides for this lecture" on the stack page names its step.
    const lecture = buildRequest === 'lecture' ? searchParams.get('step')?.trim() : null;
    if (!lecture && !isBuildFromStackRequest(buildRequest)) return;
    buildAsked.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete('build');
    next.delete('step');
    next.delete('deck');
    setSearchParams(next, { replace: true });
    send(
      lecture
        ? lectureSlidesRequest(lecture, { hasDeck: searchParams.get('deck') === '1' })
        : BUILD_FROM_STACK_REQUESTS[buildRequest as keyof typeof BUILD_FROM_STACK_REQUESTS]
    );
    // Runs once per arrival; send is stable enough for a one-shot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildRequest, conversationId, reviewFlags.stackV2]);

  function send(
    message: string,
    /**
     * Set by "Build this day". The lesson is written into that day's own
     * conversation, so the reply comes back from somewhere other than here.
     */
    unitDay?: { day: number; title: string; display?: string }
  ) {
    const trimmed = message.trim();
    if (!trimmed || isSending) return;
    setMessages((prev) => [...prev, { role: 'user', content: trimmed, displayText: unitDay?.display ?? null }]);
    setPendingSubmission({ message: trimmed, conversationKey, displayText: unitDay?.display ?? null });
    setInput('');
    // The documents went with this message: they leave the message bar (Brian, Nov 4).
    sources.markSent();
    setStreamed(null);
    void sendStreaming(trimmed, unitDay);
  }

  /**
   * Send the turn and read the answer as it arrives.
   *
   * A raw fetch rather than the fetcher, because a fetcher resolves once and
   * cannot surface the milestones that arrive in between — which is the whole
   * point. The cost is that react-router no longer revalidates the loader for
   * us, so the turn does it itself once the lesson has landed.
   */
  async function sendStreaming(
    message: string,
    unitDay?: { day: number; title: string; display?: string }
  ) {
    const requestId = crypto.randomUUID();
    const body = new URLSearchParams({
      intent: 'chat',
      message,
      stream: '1',
      requestId,
      ...(conversationId ? { conversationId } : {}),
      ...(!conversationId && seed
        ? { originClassAssignmentId: seed.classAssignmentId }
        : {}),
      ...(unitDay
        ? { unitDay: String(unitDay.day), unitDayTitle: unitDay.title }
        : {}),
      ...(unitDay?.display ? { displayText: unitDay.display } : {}),
      // A lesson started from a template keeps its shape (run 3).
      ...(activeTemplate ? { templateId: activeTemplate.id } : {}),
      // Documents added before the first message go with it (Oct 21).
      ...(sources.pendingIds.length ? { uploadIds: sources.pendingIds.join(',') } : {}),
    });

    setProgress(PLANNING_PROGRESS_START);
    setFoundItems([]);
    setOutline(null);
    setLiveDeck(null);
    setExpectLong(null);
    setGraceOver(false);
    const grace = setTimeout(() => setGraceOver(true), SHORT_TURN_GRACE_MS);
    let landed: LessonPlannerActionData | null = null;
    let heard = false;
    try {
      let response: Response | null = null;
      for (let attempt = 1; attempt <= 2 && !response; attempt += 1) {
        const controller = new AbortController();
        const silence = setTimeout(() => controller.abort(), FIRST_LINE_MS);
        try {
          const sent = await fetch('/api/domain/lesson-planner', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
            signal: controller.signal,
          });
          if (!sent.body) throw new Error('no stream');
          // The first line, or nothing: only then is the wait handed to the stream.
          const reader = sent.body.getReader();
          const first = await reader.read();
          clearTimeout(silence);
          heard = true;
          response = new Response(
            new ReadableStream<Uint8Array>({
              start(c) {
                if (first.value) c.enqueue(first.value);
                if (first.done) c.close();
              },
              async pull(c) {
                const next = await reader.read();
                if (next.done) c.close();
                else c.enqueue(next.value);
              },
            })
          );
        } catch (error) {
          clearTimeout(silence);
          // Nothing heard: the request never reached the planner (it answers
          // at once), so sending it again cannot build the lesson twice.
          if (attempt === 2) throw error;
          setProgress({ label: 'Reaching the planner again…', fraction: PLANNING_PROGRESS_START.fraction });
        }
      }
      if (!response?.body) throw new Error('no stream');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffered = '';
      // Events are newline-delimited, and a chunk boundary can land anywhere —
      // including mid-line — so only whole lines are parsed.
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffered += decoder.decode(value, { stream: true });
        const lines = buffered.split('\n');
        buffered = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let event: any;
          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }
          if (event.type === 'progress') {
            setProgress({ label: event.label, fraction: event.fraction });
          } else if (event.type === 'found' && typeof event.text === 'string') {
            const text: string = event.text;
            setFoundItems((items) => [...items, text]);
          } else if (event.type === 'outline' && event.outline && Array.isArray(event.outline.steps)) {
            setOutline({ view: event.outline as LessonOutlineView, messageId: null, open: false });
          } else if (event.type === 'slide' && typeof event.index === 'number' && event.slide && event.deck) {
            const next = event as { index: number; slide: Slide; deck: LiveDeck['deck'] };
            setLiveDeck((current) => withLiveSlide(current, next));
          } else if (event.type === 'slide-picture' && typeof event.key === 'string' && typeof event.picture?.url === 'string') {
            const found = { key: event.key as string, picture: event.picture as LivePicture };
            setLiveDeck((current) => withLivePicture(current, found));
          } else if (event.type === 'expect' && typeof event.long === 'boolean') {
            setExpectLong(event.long);
          } else if (event.type === 'done') {
            landed = event.payload as LessonPlannerActionData;
          }
        }
      }
    } catch {
      // A dropped connection, a proxy timeout, a closed laptop. The teacher
      // gets a sentence rather than a bar that never finishes.
      landed = { error: PLANNER_UNREACHABLE };
    } finally {
      clearTimeout(grace);
      setProgress(null);
      setLiveDeck(null);
    }

    // The outline opens the lesson it previewed; a reply that is a question
    // card, or no lesson at all, leaves no outline behind (Dec 1).
    const outlined = landed?.reply && landed.messageId && !/```yawp-ask\b/.test(landed.reply) ? landed.messageId : null;
    // The sketch becomes the lesson's own title and steps, so each step opens
    // exactly that step.
    const reply = landed?.reply ?? '';
    setOutline((current) => (current && outlined ? { ...current, view: outlineFromLesson(current.view, reply), messageId: outlined } : null));
    // Heard from, then no lesson: the planner stopped, not the connection.
    setStreamed(landed ?? { error: heard ? PLANNER_UNFINISHED : PLANNER_UNREACHABLE });
    // The loader owns the lesson list and which unit days are built, and the
    // fetcher would have refreshed both for us.
    if (landed?.reply || landed?.conversationId) revalidator.revalidate();
  }

  /**
   * Open the lesson the outline previewed, at a step when one is given: the
   * first heading in the lesson that starts like the step's title, or the top.
   */
  function openFromOutline(messageId: string, step?: string) {
    setOutline((current) => (current ? { ...current, open: true } : current));
    const words = (step ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((word) => word.length > 2).slice(0, 3);
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        const box = document.getElementById(`lp-message-${messageId}`);
        if (!box) return;
        // The step's own heading (the outline takes the lesson's step titles
        // when it lands), then a heading with its words, then anything bold.
        const wanted = (step ?? '').trim().toLowerCase();
        const exact = wanted
          ? Array.from(box.querySelectorAll('h2, h3, [data-testid="unit-day-title"]')).find((heading) => (heading.textContent ?? '').trim().toLowerCase() === wanted)
          : undefined;
        const find = (selector: string) =>
          Array.from(box.querySelectorAll(selector)).find((heading) => {
            const text = (heading.textContent ?? '').toLowerCase();
            return words.every((word) => text.includes(word));
          });
        const match = exact ?? (words.length ? (find('h2, h3') ?? find('h1, h4, strong')) : null);
        const target = (match ?? box.firstElementChild) as HTMLElement | null;
        // Pictures and cards above the step settle after the lesson opens and
        // push it down, so the scroll is set again once they have.
        // Never once the teacher scrolls for themselves.
        let moved = false;
        const stop = () => {
          moved = true;
        };
        for (const kind of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(kind, stop, { once: true, passive: true });
        const go = () => {
          if (!moved) target?.scrollIntoView({ block: 'start' });
        };
        go();
        window.setTimeout(go, 400);
        window.setTimeout(() => {
          go();
          for (const kind of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(kind, stop);
        }, 1_200);
      })
    );
  }

  const hasMessages = messages.length > 0;
  // Whether the room's temperament is on the table at all is the teacher's
  // call, not the planner's. Until they raise it, it stays out of the options.
  const teacherRaisedRoomPersonality = mentionsRoomPersonality(
    messages
      .filter((message) => message.role === 'user')
      .map((message) => message.content)
  );
  const firstAssistantIndex = messages.findIndex(
    (message) => message.role === 'assistant'
  );

  if (
    (teachingLocked || teachingLoading) &&
    navigation.state === 'loading'
  ) {
    return <TeachingAccessLessonPlannerSkeleton />;
  }

  return (
    <DeckPicturesProvider pictures={deckPictures}>
    <section className="lesson-planner-chat flex h-full w-full">
      <LessonRail
        lessons={conversations}
        activeId={conversationId ?? null}
        onNewLesson={startNewLesson}
        onSelect={(id) => {
          const next = new URLSearchParams(searchParams);
          next.set('c', id);
          next.delete('from');
          next.delete('step');
          setSearchParams(next);
        }}
      />

      {/* Chat */}
      <div className="lp-chat-column flex h-full min-w-0 flex-1 flex-col">
        {freeTierB2 ? (
          <div className="free-tier-b2-page-shell shrink-0 !pb-0 !pt-4">
            <FreeTierLockedPageHeader
              title="Lesson Planner"
              actions={
                <>
                  <SeeHowItWorksLink to="/app/lesson-planner/how-it-works" data-tour="planner-guide" />
                  <div className="flex shrink-0 items-center gap-2 md:hidden">
                    <label
                      className="sr-only"
                      htmlFor="lesson-planner-mobile-history"
                    >
                      Switch lesson
                    </label>
                    <select
                      id="lesson-planner-mobile-history"
                      aria-label="Switch lesson"
                      value={selectedConversation?.id ?? ''}
                      onChange={(event) => {
                        if (!event.target.value) return;
                        const next = new URLSearchParams(searchParams);
                        next.set('c', event.target.value);
                        next.delete('from');
                        next.delete('step');
                        setSearchParams(next);
                      }}
                      className="h-9 max-w-32 rounded-md border bg-background px-2 text-sm"
                    >
                      <option value="">Switch lesson</option>
                      {conversations.map((conversation) => (
                        <option
                          key={conversation.id}
                          value={conversation.id}
                        >
                          {conversation.title}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="New lesson"
                      onClick={startNewLesson}
                    >
                      <Plus size={16} />
                    </Button>
                  </div>
                </>
              }
            />
            {selectedConversation?.unitDay != null && unitMapConversation ? (
              <p
                className="mt-1 truncate text-sm text-muted-foreground"
                data-testid="unit-day-breadcrumb"
              >
                Day {selectedConversation.unitDay} ·{' '}
                <button
                  type="button"
                  data-testid="back-to-unit-map"
                  onClick={goToUnitMap}
                  className="text-link underline hover:text-link-hover"
                >
                  Back to the unit map
                </button>
              </p>
            ) : null}
          </div>
        ) : (
        <div className="lp-chat-header">
          <div className="mx-auto flex w-full max-w-[1000px] flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="leading-none">Lesson Planner</h1>
              {/* A day opened out of a unit is one lesson inside a larger arc,
                  and the way back to the map has to be visible from inside it —
                  otherwise a teacher lands in day 3 with no way home. */}
              {selectedConversation?.unitDay != null && unitMapConversation ? (
                <p
                  className="truncate text-sm text-muted-foreground"
                  data-testid="unit-day-breadcrumb"
                >
                  Day {selectedConversation.unitDay} ·{' '}
                  <button
                    type="button"
                    data-testid="back-to-unit-map"
                    onClick={goToUnitMap}
                    className="text-link underline hover:text-link-hover"
                  >
                    Back to the unit map
                  </button>
                </p>
              ) : null}
            </div>
            <SeeHowItWorksLink to="/app/lesson-planner/how-it-works" data-tour="planner-guide" />
            <div className="flex shrink-0 items-center gap-2 md:hidden">
              {/* "Switch lesson", not "Your lessons": the rail's link to the
                  full list is called "All your lessons", and one accessible
                  name containing another makes both ambiguous to anything
                  selecting by name — a screen reader included. It is also the
                  truer name, since this picker switches between lessons. */}
              <label
                className="sr-only"
                htmlFor="lesson-planner-mobile-history"
              >
                Switch lesson
              </label>
              <select
                id="lesson-planner-mobile-history"
                aria-label="Switch lesson"
                value={selectedConversation?.id ?? ''}
                onChange={(event) => {
                  if (!event.target.value) return;
                  const next = new URLSearchParams(searchParams);
                  next.set('c', event.target.value);
                  next.delete('from');
                  next.delete('step');
                  setSearchParams(next);
                }}
                className="h-9 max-w-32 rounded-md border bg-background px-2 text-sm"
              >
                <option value="">Switch lesson</option>
                {conversations.map((conversation) => (
                  <option key={conversation.id} value={conversation.id}>
                    {conversation.title}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label="New lesson"
                onClick={startNewLesson}
              >
                <Plus size={16} />
              </Button>
            </div>
          </div>
        </div>
        )}

        <div
          ref={transcriptRef}
          className="lp-transcript no-scrollbar flex-1 overflow-y-auto"
        >
          <div
            className={cn(
              'lp-transcript-inner mx-auto flex w-full flex-col',
              !hasMessages && 'max-w-4xl py-6 sm:py-10'
            )}
          >
            {freeUsage?.monthly && freeUsage.reporter ? (
              <MonthlyUsageNotice usage={freeUsage} feature="lesson-planner" />
            ) : null}
            {!hasMessages ? (
              <LessonPlannerEmptyState
                prompts={recommendedPrompts}
                seedContext={seed?.context ?? null}
                onPick={send}
                disabled={isSending}
                input={input}
                onInput={setInput}
                onSend={() => send(input)}
                templates={reviewFlags.templates ? templates : null}
                template={activeTemplate}
                onTemplate={setActiveTemplate}
                sources={sources}
              />
            ) : (
              messages.map((message, index) =>
                // The lesson that just landed waits behind its outline until the teacher opens it (Dec 1).
                reviewFlags.progressive && outline && !outline.open && message.id && outline.messageId === message.id ? (
                  <LessonOutlineCard key={message.id} outline={outline.view} ready onOpen={() => openFromOutline(message.id!)} />
                ) : (
                <div key={message.id ?? index} id={message.id ? `lp-message-${message.id}` : undefined} className="contents">
                <MessageBubble
                  message={message}
                  isLast={index === messages.length - 1}
                  isOpeningReply={index === firstAssistantIndex}
                  teacherRaisedRoomPersonality={teacherRaisedRoomPersonality}
                  addedMaterials={addedMaterials}
                  onMaterial={setMaterialAdded}
                  lessonHas={selectedConversation?.lessonHas ?? {}}
                  dailyPagesTypeId={dailyPagesTypeId}
                  classStarterTypeId={classStarterTypeId}
                  exitTicketTypeId={exitTicketTypeId}
                  practice={practice}
                  conversationId={conversationId}
                  builtDays={builtDays}
                  savedUnit={reviewFlags.libraryV2 ? savedUnit : null}
                  daysOn={reviewFlags.stackV3}
                  daysSourceMessageId={daysSourceMessageId}
                  frameworksOn={reviewFlags.templates}
                  onSuggestion={send}
                  onKeep={setKept}
                  stackV2={reviewFlags.stackV2}
                  foldSteps={reviewFlags.progressive}
                  intakeV2={reviewFlags.intakeV2}
                  deckV2={reviewFlags.deckV2}
                  deckGallery={reviewFlags.deckGallery}
                  deckKitV4={reviewFlags.deckKitV4}
                  deckKitV41={reviewFlags.deckKitV41}
                  editedDeck={selectedConversation?.editedDeck ?? null}
                  periodMinutes={selectedConversation?.periodMinutes ?? null}
                  previousUserText={
                    messages[index - 1]?.role === 'user'
                      ? messages[index - 1]!.content
                      : null
                  }
                  onReplaceMaterial={replaceMaterial}
                  onKeepAll={keepAll}
                  onSegment={toggleSegmentPieces}
                  onFileThenSend={fileThenSend}
                  onBackToUnitMap={dayOfUnit !== null ? goToUnitMap : null}
                  unitDayNumber={dayOfUnit}
                  stackPieces={selectedConversation?.stackPieces ?? {}}
                  teacherClasses={teacherClasses}
                  stackHasPieces={keptCount > 0}
                  disabled={isSending}
                />
                </div>
                )
              )
            )}
            {/* "Rework it, or keep it as is?" for an uploaded deck, in the
                conversation under the planner's reply (Brian, Nov 4). */}
            {hasMessages && !isSending && messages[messages.length - 1]?.role === 'assistant' ? (
              <DeckAskCard
                decks={sources.allDocs.filter((doc) => doc.deck && !doc.deck.mode)}
                choices={sources.deckChoices}
                disabled={isSending}
                onChoose={async (deck, mode, message) => {
                  await sources.choose(deck.id, mode);
                  send(message);
                }}
              />
            ) : null}
            {isSending &&
            pendingSubmission?.conversationKey === conversationKey ? (
              progress &&
              (!reviewFlags.progressive ||
                showLoadingScreen({ expectLong, hasOutline: Boolean(outline) || Boolean(liveDeck), graceOver })) ? (
                <div className="flex w-full flex-col gap-3">
                  <PlanningProgressBar progress={progress} />
                  {reviewFlags.progressive ? <PlanningFoundTicker items={foundItems} /> : null}
                  {reviewFlags.progressive && outline ? <LessonOutlineCard outline={outline.view} ready={false} /> : null}
                  {reviewFlags.progressive && liveDeck ? (
                    <LiveDeckStrip
                      live={liveDeck}
                      deckGallery={Boolean(reviewFlags.deckGallery)}
                      deckKitV4={Boolean(reviewFlags.deckKitV4)}
                      deckKitV41={Boolean(reviewFlags.deckKitV41)}
                    />
                  ) : null}
                </div>
              ) : (
                <div
                  className="lp-status-planning flex items-center"
                  role="status"
                  aria-live="polite"
                >
                  <Loader2 size={18} className="animate-spin text-[#1F4A39]" />
                  {/* A quick turn says so quietly (Dec 2). */}
                  {reviewFlags.progressive ? 'Thinking…' : 'Planning the lesson…'}
                </div>
              )
            ) : null}
          </div>
        </div>

        {keptCount > 0 && conversationId ? (
          <div
            className="lp-packet-bar border-t px-4 py-2"
            data-testid="lesson-packet-bar"
          >
            <div className="mx-auto flex w-full max-w-[1000px] flex-wrap items-center gap-x-3 gap-y-1">
              <FileText size={16} className="shrink-0 text-primary" />
              <p className="text-sm">
                <strong>
                  {keptCount} {keptCount === 1 ? 'piece' : 'pieces'}
                </strong>{' '}
                in this lesson's stack
              </p>
              {reviewFlags.stackPanel && panelClosed ? (
                <button
                  type="button"
                  onClick={() => {
                    writeStackPanelClosed(false);
                    setPanelClosed(false);
                  }}
                  className="ml-auto hidden text-sm font-medium text-link hover:text-link-hover hover:underline lg:inline"
                >
                  Show the stack here
                </button>
              ) : null}
              <Link
                to={`/app/lesson-planner/${conversationId}/packet`}
                className={cn(
                  'text-sm font-medium text-link hover:text-link-hover hover:underline',
                  !(reviewFlags.stackPanel && panelClosed) && 'ml-auto'
                )}
              >
                Open the stack
              </Link>
            </div>
          </div>
        ) : null}

        {/* Once there is a transcript the box belongs under it. Before that it
            is rendered inside the empty state, in the middle of the page. */}
        {hasMessages ? (
          <div className="lp-composer-dock">
            <div className="mx-auto w-full">
              <MadeNotice className="mb-2" />
              <LessonComposer
                value={input}
                onChange={setInput}
                onSend={() => send(input)}
                disabled={isSending}
                sources={sources}
              />
            </div>
          </div>
        ) : null}
      </div>

      {reviewFlags.stackPanel && conversationId && keptCount > 0 && !panelClosed ? (
        <StackPanel
          conversationId={conversationId}
          version={stackVersion}
          onRemoved={removedFromPanel}
          onClose={() => {
            writeStackPanelClosed(true);
            setPanelClosed(true);
          }}
        />
      ) : null}
    </section>
    </DeckPicturesProvider>
  );
}

/**
 * The one box a teacher types into. It renders in two places — in the middle
 * of an empty page and docked under a transcript — and is the same control in
 * both, so the thing you started typing into is the thing you keep using.
 */
function LessonComposer({
  value,
  onChange,
  onSend,
  disabled,
  hero,
  chip = null,
  placeholder = null,
  sources = null,
  placeholderOverride,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  /** The teacher's own documents (Oct 21); null with uploads off. */
  sources?: SourceDocumentsState | null;
  /** Centred on an empty page: taller, and the examples cycle inside it. */
  hero?: boolean;
  /** Shown inside the box, above the text: the template in use (run 3). */
  chip?: React.ReactNode;
  placeholder?: string | null;
  placeholderOverride?: string;
}) {
  const rotating = useRotatingPlaceholder(value.length > 0);

  return (
    <form
      data-tour="planner-composer"
      className={cn(
        'lp-composer flex w-full items-end gap-2',
        hero && 'lp-composer--hero'
      )}
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      {sources ? <SourceAttachButton state={sources} disabled={disabled} /> : null}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
      {chip ? <div className="px-3 pt-2">{chip}</div> : null}
      {sources ? <SourceChips state={sources} /> : null}
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSend();
          }
        }}
        rows={hero ? 2 : 1}
        placeholder={
          placeholderOverride ??
          placeholder ??
          (hero ? rotating : 'Describe the lesson and your class…')
        }
        aria-label="Message the Lesson Planner"
        className={cn(
          'lp-composer-input w-full flex-1 resize-none max-sm:text-base',
          hero
            ? 'max-h-56 min-h-[76px] border-0 bg-transparent shadow-none focus-visible:ring-0'
            : 'max-h-40 min-h-[3.5rem]'
        )}
        disabled={disabled}
      />
      </div>
      <Button
        type="submit"
        size="icon"
        disabled={disabled || value.trim().length === 0}
        aria-label="Send message"
        className={cn('lp-composer-send', hero && 'mb-0.5 mr-0.5')}
      >
        <Send size={20} />
      </Button>
    </form>
  );
}

function LessonPlannerEmptyState({
  prompts,
  seedContext,
  onPick,
  disabled,
  input,
  onInput,
  onSend,
  templates = null,
  template = null,
  onTemplate,
  sources = null,
}: {
  prompts: Array<{ id: string; label: string; prompt: string }>;
  seedContext: string | null;
  onPick: (prompt: string) => void;
  disabled: boolean;
  input: string;
  onInput: (value: string) => void;
  onSend: () => void;
  /** The teacher's templates, with templates on (run 3); null when off. */
  templates?: LessonTemplate[] | null;
  template?: LessonTemplate | null;
  onTemplate?: (template: LessonTemplate | null) => void;
  sources?: SourceDocumentsState | null;
}) {
  const [showTemplates, setShowTemplates] = useState(false);
  const freeUsage = useFreeAccountUsage();
  const monthlyLpUsage =
    freeUsage &&
    (freeUsage.monthly || freeUsage.lessonPlannerMonthlyMetering)
      ? lessonPlannerMonthlyUsage(freeUsage)
      : null;
  const exhausted =
    monthlyLpUsage != null
      ? monthlyLpUsage.remaining === 0
      : Boolean(freeUsage && isLessonPlannerMonthlyExhausted(freeUsage));
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="flex w-full max-w-3xl flex-col items-center gap-5 text-center">
        <h3 className="lp-empty-title text-center">
          What are we teaching?
        </h3>
        <p className="max-w-lg text-sm text-muted-foreground">
          Say it the way you'd say it to a colleague in the hallway. The planner
          {freeUsage
            ? ' builds the lesson around the room you actually teach.'
            : ' builds the lesson — slides, activities, handouts, exit tickets — around the room you actually teach.'}
        </p>
        <LessonComposer
          hero
          value={input}
          onChange={onInput}
          onSend={onSend}
          disabled={disabled || Boolean(exhausted)}
          {...(exhausted && freeUsage
            ? {
                placeholderOverride: lessonPlannerPausedPlaceholder(freeUsage),
              }
            : {})}
          sources={sources}
          chip={
            template && onTemplate ? (
              <TemplateChip name={template.name} onClear={() => onTemplate(null)} />
            ) : null
          }
          placeholder={
            template ? 'What are we reading? e.g. Ninth grade, Chapter 2 of The Things They Carried' : null
          }
        />
        {templates && showTemplates && onTemplate ? (
          <TemplateList
            templates={templates}
            selectedId={template?.id ?? null}
            onPick={(picked) => onTemplate(picked)}
          />
        ) : null}
        {freeUsage ? (
          <LessonPlannerMonthlyLimitNotice usage={freeUsage} />
        ) : null}
        {freeUsage &&
        !freeUsage.lessonPlannerMonthlyMetering &&
        !freeUsage.monthly ? (
          <div
            className="text-sm text-muted-foreground"
            data-testid="free-lesson-remaining"
          >
            {exhausted ? (
              <>
                <p>
                  You have used all {freeUsage.lessonPlans.total} lesson plans.
                  Delete one to plan another.
                </p>
                <Link
                  className="mt-2 inline-block text-link underline"
                  to="/app/free-tier/status"
                >
                  Need more? Talk to us
                </Link>
              </>
            ) : (
              `${freeUsage.lessonPlans.remaining} of ${freeUsage.lessonPlans.total} lesson plans left`
            )}
          </div>
        ) : null}
      </div>
      {seedContext ? (
        <div
          className="w-full max-w-2xl rounded-xl border border-primary/30 bg-primary/5 p-4 text-left"
          data-testid="lesson-planner-seed"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            From your class summary
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{seedContext}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            We started the message for you above — add anything about this class
            before you send it.
          </p>
        </div>
      ) : null}
      <div className="flex w-full flex-col gap-3" data-tour="planner-starters">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Or start from one of these
        </p>
        <PromptTiles
          prompts={prompts}
          onPick={onPick}
          disabled={disabled || Boolean(exhausted)}
          templateTile={
            templates
              ? { active: showTemplates, onClick: () => setShowTemplates((open) => !open) }
              : null
          }
        />
      </div>
    </div>
  );
}

function MessageBubble({
  message,
  isLast,
  isOpeningReply,
  teacherRaisedRoomPersonality,
  addedMaterials,
  onMaterial,
  lessonHas,
  dailyPagesTypeId,
  classStarterTypeId,
  exitTicketTypeId,
  practice,
  conversationId,
  builtDays,
  savedUnit = null,
  onSuggestion,
  onKeep,
  stackV2 = false,
  foldSteps = false,
  stackHasPieces = false,
  intakeV2 = false,
  teacherClasses = [],
  deckV2 = false,
  deckGallery = false,
  deckKitV4 = false,
  deckKitV41 = false,
  editedDeck = null,
  periodMinutes = null,
  previousUserText = null,
  onReplaceMaterial = null,
  onKeepAll = null,
  onSegment = null,
  onFileThenSend = null,
  onBackToUnitMap = null,
  unitDayNumber = null,
  stackPieces = {},
  daysOn = false,
  daysSourceMessageId = null,
  frameworksOn = false,
  disabled,
}: {
  message: ChatMessage;
  isLast: boolean;
  /** The planner's first reply in this lesson. */
  isOpeningReply: boolean;
  teacherRaisedRoomPersonality: boolean;
  /** "<messageId>:<blockKey>" for every material already in the packet. */
  addedMaterials: Set<string>;
  onMaterial: (messageId: string, materialKey: string, added: boolean) => void;
  /** What the lesson's packet already holds, so it is not offered again. */
  lessonHas: { deck?: boolean; handout?: boolean };
  /** Where a written warm-up becomes a real assignment; null without the type. */
  dailyPagesTypeId: string | null;
  /** The same for a class starter, which most orgs do not have as a type. */
  classStarterTypeId: string | null;
  /** Where the lesson's check becomes a real assignment; null without the type. */
  exitTicketTypeId: string | null;
  /** Writing Fundamentals lessons, and the classes practice can go to. */
  practice: PracticeContext;
  conversationId: string | null;
  /** Day number → the conversation each already-built day lives in. */
  builtDays: Record<number, string>;
  /** The unit this chat planned, in the library (note 4). */
  savedUnit?: { id: string; title: string } | null;
  /** Brian's run 5: a multi-day reply makes each day its own lesson. */
  daysOn?: boolean;
  /** The reply the unit's day lessons were made from, once they are. */
  daysSourceMessageId?: string | null;
  /** Templates on: a week can be saved as a framework. */
  frameworksOn?: boolean;
  onSuggestion: (
    text: string,
    unitDay?: { day: number; title: string }
  ) => void;
  onKeep: (messageId: string, audience: PacketAudience | null) => void;
  /**
   * Stack v2 (Brian's review, B4 + C6): the whole-reply button only appears
   * under a delivered plan, there is no "Add all as a handout" in the chat,
   * and a plan says plainly that the teacher can take just the pieces.
   */
  stackV2?: boolean;
  /** Each step's teacher moves in a drop-down, its options below (Dec 2). */
  foldSteps?: boolean;
  /** Something is filed in this lesson's stack. */
  stackHasPieces?: boolean;
  /**
   * Intake v2 (Brian's review, A1–A3): one decision per step, classes from the
   * teacher's real list, no pre-filled length.
   */
  intakeV2?: boolean;
  teacherClasses?: IntakeClass[];
  /** Deck v2 (E2): Edit on the deck card, and an edited deck shown in place. */
  deckV2?: boolean;
  /** Lesson Deck Kit: gallery slide previews on the deck card. */
  deckGallery?: boolean;
  /** Lesson Deck Kit v4: the deck card's slides in spec v4. */
  deckKitV4?: boolean;
  /** The Lesson Deck Kit, spec v4.1; needs deckKitV4. */
  deckKitV41?: boolean;
  editedDeck?: {
    materialId: string;
    sourceMessageId: string;
    content: string;
  } | null;
  /** The lesson's length, for the over-time flags (Brian's run 2, B2). */
  periodMinutes?: number | null;
  /** What the teacher said just before this reply. */
  previousUserText?: string | null;
  /** "Replace existing class starter with this one" (Brian's run 2, E1). */
  onReplaceMaterial?: ((messageId: string, materialKey: string) => void) | null;
  /** "Add everything to the lesson", as separate pieces (Brian's run 2, A4). */
  onKeepAll?: ((messageId: string, keys: string[]) => void) | null;
  /** One segment of the plan in or out, however many pieces it files as (run 3). */
  onSegment?: ((messageId: string, keys: string[], add: boolean) => void) | null;
  /** File these pieces, then send this message once they are in (Dec 6). */
  onFileThenSend?: ((messageId: string, keys: string[], message: string) => void) | null;
  /** This lesson is a day of a unit: the way back to its map (Dec 6). */
  onBackToUnitMap?: (() => void) | null;
  /** Which day of the unit this lesson is. */
  unitDayNumber?: number | null;
  /** Filed pieces by card token, for "Created in Yawp!" (run 3, item 4). */
  stackPieces?: Record<string, StackPieceRef>;
  disabled: boolean;
}) {
  // What a whole-lesson deck is built from, asked when it is not settled (Dec 6).
  const [deckPickerOpen, setDeckPickerOpen] = useState(false);
  if (message.surface === 'stack') {
    // A change asked for on the stack page (Brian's run 3, item 7): one
    // compact line here, never a full reply.
    const line = (
      <div
        data-testid="stack-turn"
        data-role={message.role}
        className="flex items-center gap-2 text-xs text-muted-foreground"
      >
        <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
          {message.role === 'user'
            ? 'In your lesson'
            : hasSlideDeck(message.content)
              ? 'Deck built in your lesson'
              : 'Stack change'}
        </span>
        <span className="truncate">
          {message.displayText ?? previewLine(message.content, 200)}
        </span>
      </div>
    );
    // A deck built on the stack is one click away here too (Kevin's note,
    // Oct 24): present it, or add it, without building it again.
    const stackDeck = message.role === 'assistant' ? readSlideDeck(message.content) : null;
    if (stackDeck?.kind !== 'deck' || !message.id || !conversationId) return line;
    const added = addedMaterials.has(`${message.id}:${DECK_SLOT}`);
    return (
      <div className="space-y-2">
        {line}
        <SlideDeckCard
          deck={stackDeck.deck}
          presentHref={`/present/${conversationId}/${message.id}?from=chat`}
          downloadHref={`/present/${conversationId}/${message.id}.pptx`}
          editHref={deckV2 ? `/app/lesson-planner/${conversationId}/deck/${message.id}?from=chat` : null}
          added={added}
          onToggle={(next) => onMaterial(message.id!, DECK_SLOT, next)}
          disabled={disabled}
        />
      </div>
    );
  }

  if (message.role === 'user') {
    return (
      <div className="flex justify-end" data-role="user">
        <div className="lp-user-bubble whitespace-pre-wrap">
          {message.displayText ? (
            <>
              <span data-testid="user-display">{message.displayText}</span>
              <details className="mt-1 text-xs text-primary-foreground/80">
                <summary data-testid="user-details" className="cursor-pointer select-none">
                  Details
                </summary>
                <span className="mt-1 block whitespace-pre-line">{message.content}</span>
              </details>
            </>
          ) : (
            message.content
          )}
        </div>
      </div>
    );
  }

  const { body: withDeck, suggestions: modelSuggestions } =
    parseAssistantMessage(message.content);
  // A deck is rendered as a deck. A deck that failed to build still gets its
  // JSON stripped — a teacher should never be shown the machinery.
  const deckOutcome = readSlideDeck(withDeck);
  const withoutDeck = deckOutcome.kind === 'none' ? withDeck : deckOutcome.body;
  // A unit map is a board with a way into every day, not a table of prose.
  // Like a deck, a map that failed the schema still gets its JSON stripped.
  const unitOutcome = readUnitPlan(withoutDeck);
  // The map where the reply put it (rules test, Nov 23: the reply led with the
  // map, and the page still drew it under every paragraph). A short lead-in,
  // then the map, then the rest; a reply with its prose first keeps that order.
  const unitAt = unitOutcome.kind === 'unit' ? withoutDeck.indexOf(unitOutcome.block) : -1;
  const unitLead = unitAt > 0 ? withoutDeck.slice(0, unitAt) : '';
  const unitFirst =
    unitOutcome.kind === 'unit' &&
    unitAt >= 0 &&
    unitLead.trim().length <= 400 &&
    unitOutcome.body.startsWith(unitLead);
  const withMaterials =
    unitOutcome.kind === 'none' ? withoutDeck : unitFirst ? unitOutcome.body.slice(unitLead.length).trim() : unitOutcome.body;
  // A period length and a set of activities are a slider and a checklist, not a
  // sentence the teacher has to type between classes.
  const { asks: requestedAsks, body: withParts } =
    readLessonAsks(withMaterials);
  // Everything the reply hands over, kept in the order it was written: a
  // warm-up prompt belongs at the warm-up, not in a pile below the plan.
  const parts = splitReplyParts(withParts);
  const { materials } = partsSummary(parts);
  // What the prose says, for the reply-level judgements below.
  const body = parts
    .filter((part) => part.kind === 'markdown')
    .map((part) => (part.kind === 'markdown' ? part.text : ''))
    .join('\n\n');
  // Only offer print/PDF on substantial replies (a lesson), not one-liners.
  const isArtifact = /(^|\n)#{1,3}\s/.test(body) || /\n\|.*\|/.test(body);
  // The opening turn always offers the data-driven route, and a delivered plan
  // always offers the two artifacts that come next — in the app's own words,
  // rather than whatever the model happened to think of this run.
  const deliveredPlan = looksLikeLessonPlan(body, { boldSteps: stackV2 });
  // Brian's run 2 (E1): the reply to "Swap out the class starter prompt"
  // offers each prompt with three choices, one of them "Replace existing".
  const isSwapReply = stackV2 && asksToSwapStarter(previousUserText);
  const offersStarter = parts.some(
    (part) => part.kind === 'daily-pages' && part.exercise.kind === 'class-starter'
  );
  const planOverBy =
    stackV2 && deliveredPlan ? overTime(planMinutes(body), periodMinutes) : null;
  // Brian's run 2 (A3, A4): the plan's steps, each a piece of its own, and
  // everything the reply hands over, for "Add everything to the lesson".
  // Brian's run 3 (items 1, 2): every step, including one that is only its
  // blocks, with the pieces it files as, so its button and its status are
  // the same wherever it appears.
  // Several days in one reply are lessons of their own, never steps of one
  // (Brian's run 5, items 1 and 3): no per-step Add, no Add everything.
  const planDays = daysOn && message.id ? readPlanDays(message.content) : [];
  const multiDay = planDays.length >= 2;
  const planSteps =
    stackV2 && deliveredPlan && message.id && !multiDay ? readPlanSteps(message.content) : [];
  const segments = planSteps.length ? stepSegments(message.content) : {};
  const stepBlocks = planSteps.length ? stepBlockKeys(message.content) : {};
  // A step offering options (three class starters) has no button of its own:
  // each option has its Add, and the step cannot know which is meant.
  const choiceSteps = planSteps.length ? stepsOfferingChoice(message.content) : new Set<string>();
  const segmentKeys = (stepKey: string) => segments[stepKey] ?? [stepKey];
  // The options under a choice step, for whether one of them is in.
  const optionKeysUnder = (stepKey: string) => stepBlocks[stepKey] ?? [];
  const toggleSegment = (keys: string[], add: boolean) => {
    if (!message.id || !keys.length) return;
    if (keys.length === 1 || !onSegment) {
      for (const key of keys) onMaterial(message.id, key, add);
    } else onSegment(message.id, keys, add);
  };
  // Every step as the deck picker and the quick reference see it (Kevin, Dec 6).
  const optionLabels = optionLabelsOf(parts);
  const deckSteps: DeckPickerStep[] = message.id
    ? planSteps
        .filter((step) => segmentKeys(step.key).length > 0)
        .map((step) => {
          const options = choiceSteps.has(step.key)
            ? optionKeysUnder(step.key).map((key) => ({ key, label: optionLabels[key] ?? key }))
            : null;
          return {
            key: step.key,
            title: step.title,
            minutes: step.minutes,
            segmentKeys: segmentKeys(step.key),
            isIn: segmentInStack(message.id!, segmentKeys(step.key), addedMaterials),
            options,
            chosenOption: options?.find((option) => addedMaterials.has(`${message.id}:${option.key}`))?.key ?? null,
          };
        })
    : [];
  const deckFromStack = lessonHas.deck ? BUILD_FROM_STACK_REQUESTS['rebuild-deck'] : FROM_STACK_SUGGESTIONS.deck;
  // A whole-lesson deck goes through the lesson's parts: straight to the
  // build when they are settled, through the picker when they are not.
  const buildWholeLessonDeck = () => {
    if (!deckSteps.length) {
      onSuggestion(FOLLOW_ON_SUGGESTIONS.deck);
      return;
    }
    if (needsDeckPicker(deckSteps)) setDeckPickerOpen(true);
    else onSuggestion(deckFromStack);
  };
  const isWholeDeckChip = (suggestion: string) =>
    deckSteps.length > 0 && (suggestion === FOLLOW_ON_SUGGESTIONS.deck || suggestion === FROM_STACK_SUGGESTIONS.deck);
  const jumpToStep = (stepKey: string) =>
    document
      .getElementById(`lp-message-${message.id}`)
      ?.querySelector(`[data-step-key="${CSS.escape(stepKey)}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // A context step's own handout and slides, at the end of what the step
  // hands over (Kevin, Dec 6). Set at its heading, shown before the next one.
  let pendingStepActions: number | null = null;
  const stepActions = (stepIndex: number) => {
    const step = planSteps[stepIndex]!;
    return (
      <StepMakeActions
        key={`actions:${step.key}`}
        title={step.title}
        disabled={disabled}
        onHandout={() => onSuggestion(stepHandoutRequest(step.title))}
        onSlidesThisPart={() => onSuggestion(stepSlidesRequest(step.title))}
        onSlidesWholeLesson={buildWholeLessonDeck}
      />
    );
  };
  const flushStepActions = () => {
    if (pendingStepActions === null) return null;
    const at = pendingStepActions;
    pendingStepActions = null;
    return stepActions(at);
  };
  // Inline buttons go on the plan's own headings, matched in reply order.
  let stepCursor = 0;
  // Inside a step: the text that follows is its teacher moves (Dec 2).
  let inStep = false;
  const framePlan = stackV2 && deliveredPlan && Boolean(message.id);
  const replyPieceKeys =
    // What "Add everything" files: one option per choice, one exit ticket (Nov 22).
    stackV2 && deliveredPlan && !multiDay ? keepAllPlan(message.content).keys : [];
  const everythingIn =
    Boolean(message.id) &&
    replyPieceKeys.length > 0 &&
    replyPieceKeys.every((key) => addedMaterials.has(`${message.id}:${key}`));
  // The slider belongs in the intake batch and nowhere else: not on the
  // opening reply, where the subject is still open, and not under a finished
  // plan, where every step has already been timed.
  const asks = asksWorthShowing(requestedAsks, {
    topicSettled: !isOpeningReply,
    planAlreadyWritten: deliveredPlan,
  });
  // The answer to "I'm done for today" (Kevin, Dec 6).
  const wrappedUp = isDoneForToday(previousUserText);
  // Library prompt ids never reach a teacher (Brian's run 2, item 21).
  const suggestions = withStandardSuggestions(modelSuggestions.map(hidePromptIds), {
    isOpeningReply,
    teacherRaisedRoomPersonality,
    deliveredPlan,
    produced: {
      deck: deckOutcome.kind !== 'none',
      handout: partsSummary(parts).hasHandout,
    },
    inPacket: lessonHas,
    asksForMinutes: asks.some((ask) => ask.kind === 'minutes'),
    offerDone: stackV2,
    stackHasPieces: stackV2 && stackHasPieces,
    offerStarterSwap: stackV2 && offersStarter && !isSwapReply,
    wrappedUp,
  });

  const unitCard =
    unitOutcome.kind === 'unit' ? (
      <div className="mt-3">
              <UnitPlanCard
                unit={unitOutcome.unit}
                onBuildDay={onSuggestion}
                builtDays={builtDays}
                disabled={disabled}
              />
              {savedUnit ? (
                <p data-testid="unit-saved" className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                  <span>
                    Saved to your library as <strong className="font-semibold text-foreground">{savedUnit.title}</strong>. Build the days
                    whenever you're ready.
                  </span>
                  <Link to={`/app/lesson-planner/library/unit/${savedUnit.id}`} className="font-medium text-link underline underline-offset-2">
                    Open the unit
                  </Link>
                </p>
              ) : null}
            </div>
    ) : null;

  const renderPart = (
    part: ReplyPart,
    index: number,
    { optionCard = false }: { optionCard?: boolean } = {}
  ) => {
    const key = `${message.id ?? 'pending'}:${index}`;
    if (part.kind === 'markdown') {
      const raw = teacherFacingMarkdown(linkMaterialTitles(part.text, materials));
      // No "I have everything I need" above a plan (Brian's run 3).
      // Nor what it checked in the Lounge on the way (Kevin, Dec 6).
      const text = deliveredPlan && index === 0 ? stripPlanPreamble(raw) : raw;
      if (!planSteps.length) {
        return (
          <div key={key} className={index > 0 ? 'mt-3' : undefined}>
            <MarkdownContent
              content={text}
              codeAsText
              markdownClassName={LESSON_PLANNER_MARKDOWN_CLASS}
            />
          </div>
        );
      }
      // Brian's run 3 (item 1): Add to lesson on the hook, the
      // discussion, the exit ticket… right on each step's heading.
      const { chunks, next } = splitAtStepHeadings(text, planSteps, stepCursor);
      stepCursor = next;
      return (
        <div key={key} className={index > 0 ? 'mt-3' : undefined}>
          {chunks.map((chunk, chunkIndex) => {
            if (chunk.kind === 'markdown') {
              const plain = (content: string, at: string | number = chunkIndex) => (
                <MarkdownContent
                  key={at}
                  content={content}
                  codeAsText
                  markdownClassName={LESSON_PLANNER_MARKDOWN_CLASS}
                />
              );
              if (!foldSteps || !inStep) return plain(chunk.text);
              // The step's activity is its heading; what the teacher does is
              // one click away, and its options show below (Kevin, Dec 2).
              const { moves, rest } = splitStepMoves(chunk.text);
              if (rest.trim()) inStep = false;
              return (
                <div key={chunkIndex}>
                  {moves ? (
                    <details data-testid="step-moves" className="lp-step-moves">
                      <summary className="cursor-pointer select-none text-sm font-medium text-primary">Teacher moves</summary>
                      {plain(bulletTeacherMoves(moves), 'moves')}
                    </details>
                  ) : null}
                  {rest.trim() ? plain(rest, 'rest') : null}
                </div>
              );
            }
            inStep = true;
            const step = planSteps[chunk.index]!;
            const keys = segmentKeys(step.key);
            const before = flushStepActions();
            if (isContextStep(step)) pendingStepActions = chunk.index;
            return (
              <Fragment key={chunkIndex}>
              {before}
              <div
                data-testid="plan-segment"
                data-step-key={step.key}
                // Each step its own section, easy to find at a glance (Kevin's
                // notes): a number, a title that reads as a heading, the time.
                className="lp-plan-segment flex"
              >
                <StepHeading line={chunk.heading} number={chunk.index + 1} />
                {keys.length && !choiceSteps.has(step.key) ? (
                  <SegmentToggle
                    letterpress
                    isIn={segmentInStack(message.id!, keys, addedMaterials)}
                    disabled={disabled}
                    onToggle={(add) => toggleSegment(keys, add)}
                  />
                ) : choiceSteps.has(step.key) ? (
                  // Every numbered step says where it stands (Brian's run 4):
                  // a choice is added by picking one of its options below.
                  <span data-testid="segment-choice" className="lp-segment-choice">
                    {[...addedMaterials].some((token) =>
                      optionKeysUnder(step.key).some((key) => token === `${message.id}:${key}`)
                    )
                      ? 'In your lesson'
                      : 'Pick one below to add it'}
                  </span>
                ) : null}
              </div>
              </Fragment>
            );
          })}
        </div>
      );
    }
    if (part.kind === 'daily-pages') {
      return (
        <DailyPagesCard
          key={key}
          exercise={part.exercise}
          assignmentTypeId={dailyPagesTypeId}
          classStarterTypeId={classStarterTypeId}
          conversationId={conversationId}
          created={stackPieces[`${message.id}:${part.blockKey}`]?.created ?? null}
          pieceRef={message.id ? blockRef(message.id, part.blockKey) : null}
          added={
            message.id
              ? addedMaterials.has(`${message.id}:${part.blockKey}`)
              : false
          }
          onToggle={
            stackV2 && message.id
              ? (next) => onMaterial(message.id!, part.blockKey, next)
              : undefined
          }
          onReplace={
            isSwapReply && message.id && onReplaceMaterial
              ? () => onReplaceMaterial(message.id!, part.blockKey)
              : null
          }
          disabled={disabled}
          optionCard={optionCard}
        />
      );
    }
    if (part.kind === 'exit-ticket') {
      return (
        <ExitTicketCard
          key={key}
          ticket={part.ticket}
          assignmentTypeId={exitTicketTypeId}
          conversationId={conversationId}
          created={stackPieces[`${message.id}:${part.blockKey}`]?.created ?? null}
          pieceRef={message.id ? blockRef(message.id, part.blockKey) : null}
          added={
            !!message.id &&
            addedMaterials.has(`${message.id}:${part.blockKey}`)
          }
          onToggle={
            message.id
              ? (added) => onMaterial(message.id!, part.blockKey, added)
              : null
          }
          disabled={disabled}
        />
      );
    }
    if (part.kind === 'resource') {
      return <LessonResourceCard key={key} resource={part.resource} />;
    }
    if (part.kind === 'practice') {
      return (
        <PracticeCard
          key={key}
          practice={part.practice}
          lessons={practice.lessons}
          classes={practice.classes}
          added={
            message.id
              ? addedMaterials.has(`${message.id}:${part.blockKey}`)
              : false
          }
          onToggle={
            stackV2 && message.id
              ? (next) => onMaterial(message.id!, part.blockKey, next)
              : null
          }
          disabled={disabled}
        />
      );
    }
    return (
      <div key={key} className="mt-3">
        <MaterialCard
          material={{
            ...part.material,
            content: hidePromptIds(part.material.content),
          }}
          added={
            !!message.id &&
            addedMaterials.has(`${message.id}:${part.material.key}`)
          }
          onToggle={
            message.id
              ? (added) =>
                  onMaterial(message.id!, part.material.key, added)
              : null
          }
          disabled={disabled}
        />
      </div>
    );
  };

  return (
    <div className="lp-assistant-row flex" data-role="assistant">
      <div
        className="lp-avatar flex shrink-0 items-center justify-center"
        aria-hidden
      >
        <Lightbulb size={22} strokeWidth={2} />
      </div>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'lp-assistant-sheet',
            framePlan && 'lp-assistant-sheet--plan'
          )}
        >
          {framePlan ? (
            // Brian's run 3 (item 3): a full lesson says what to do with it.
            <p data-testid="plan-framing" className="lp-plan-framing">
              {FULL_LESSON_FRAMING}
            </p>
          ) : null}
          {/* The reply in its own order: a step, then the thing that step
              hands over, then the next step. Everything used to be lifted out
              and stacked below the plan, so the button to assign a warm-up sat
              inches away from the warm-up. */}
          {unitFirst ? (
            <>
              {unitLead.trim() ? (
                <MarkdownContent content={teacherFacingMarkdown(unitLead.trim())} codeAsText markdownClassName={LESSON_PLANNER_MARKDOWN_CLASS} />
              ) : null}
              {unitCard}
            </>
          ) : null}
          {framePlan && deckSteps.length ? (
            // The steps at a glance, folded until wanted (Kevin, Dec 6).
            <PlanQuickReference
              steps={deckSteps.map((step) => ({
                key: step.key,
                title: step.title,
                minutes: step.minutes,
                inLesson: step.options ? step.chosenOption !== null : step.isIn,
              }))}
              onJump={jumpToStep}
            />
          ) : null}
          {groupOptionParts(parts).map((group) =>
            group.kind === 'single' ? (
              renderPart(parts[group.index]!, group.index)
            ) : (
              // Options in a row, one mostly in view, paged with arrows (Kevin's notes; Nov 21)
              <OptionRow
                key={`${message.id ?? 'pending'}:options:${group.indexes[0]}`}
                label={group.label}
                layout="carousel"
              >
                {group.indexes.map((index) =>
                  renderPart(parts[index]!, index, { optionCard: true })
                )}
              </OptionRow>
            )
          )}
          {flushStepActions()}
          {multiDay && conversationId ? (
            <DayLessonsCard
              conversationId={conversationId}
              messageId={message.id!}
              days={planDays}
              builtDays={builtDays}
              sourceMessageId={daysSourceMessageId}
              isLast={isLast}
              frameworksOn={frameworksOn}
              disabled={disabled}
            />
          ) : null}
          {unitOutcome.kind === 'unit' && !unitFirst ? unitCard : null}
          {unitOutcome.kind === 'unreadable' ? (
            <p
              className={cn('text-sm text-muted-foreground', body && 'mt-3')}
              data-testid="unit-unreadable"
            >
              This unit map didn’t build. Ask for it again — say “write the unit
              map again, one short line per day” and it usually comes through.
            </p>
          ) : null}
          {deckOutcome.kind === 'deck' ? (
            <div className="mt-3">
              {(() => {
                // Deck v2 (Brian's review, E2): a deck the teacher edited
                // replaces the planner's in the chat, rather than sitting
                // beside it. Present and PowerPoint follow the edit.
                const edited =
                  deckV2 && editedDeck && editedDeck.sourceMessageId === message.id
                    ? editedDeck
                    : null;
                const editedParse = edited ? readSlideDeck(edited.content) : null;
                const shown =
                  editedParse?.kind === 'deck' ? editedParse.deck : deckOutcome.deck;
                const deckId = edited ? edited.materialId : message.id;
                return (
                  <SlideDeckCard
                    deck={shown}
                    edited={Boolean(edited)}
                    added={
                      !!message.id &&
                      addedMaterials.has(`${message.id}:${DECK_SLOT}`)
                    }
                    onToggle={
                      message.id
                        ? (added) => {
                            if (
                              !added &&
                              edited &&
                              !window.confirm(
                                'Taking this deck out of your lesson also discards your edits to it.'
                              )
                            ) {
                              return;
                            }
                            onMaterial(message.id!, DECK_SLOT, added);
                          }
                        : null
                    }
                    disabled={disabled}
                    presentHref={
                      deckId && conversationId
                        ? `/present/${conversationId}/${deckId}?from=chat`
                        : null
                    }
                    downloadHref={
                      deckId && conversationId
                        ? `/present/${conversationId}/${deckId}.pptx`
                        : null
                    }
                    editHref={
                      deckV2 && deckId && conversationId
                        ? `/app/lesson-planner/${conversationId}/deck/${deckId}?from=chat`
                        : null
                    }
                    periodMinutes={deckV2 ? periodMinutes : null}
                    deckGallery={deckGallery}
                    deckKitV4={deckKitV4}
                    deckKitV41={deckKitV41}
                    onFit={
                      deckV2 && periodMinutes
                        ? () =>
                            onSuggestion(
                              `Fit the slide deck to ${periodMinutes} minutes, and tell me what you cut.`
                            )
                        : null
                    }
                  />
                );
              })()}
            </div>
          ) : null}
          {deckOutcome.kind === 'unreadable' ? (
            <p
              className={cn('text-sm text-muted-foreground', body && 'mt-3')}
              data-testid="deck-unreadable"
            >
              This deck didn’t build. Ask for it again — say “rebuild the slide
              deck, shorter” and it usually comes through.
            </p>
          ) : null}
        </div>
        {stackV2 && deliveredPlan && message.id ? (
          <p
            className="mt-2 text-sm text-muted-foreground"
            data-testid="plan-stack-invite"
          >
            You don't have to use all of these. Add the pieces you want to the
            stack, or add the whole lesson.
          </p>
        ) : null}
        {planSteps.length > 0 ? (
          // Brian's run 2 (A3): every step — a reading, a pair talk, a quick
          // write — can go in the stack, not only the writing assignments.
          <div
            data-testid="plan-steps"
            className="lp-plan-steps-summary mt-2 rounded-xl border px-3 py-2"
          >
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Quick reference
            </p>
            <ul className="flex flex-col">
              {planSteps.map((step) => {
                const keys = segmentKeys(step.key);
                if (!keys.length) return null;
                const isIn = segmentInStack(message.id!, keys, addedMaterials);
                const choice = choiceSteps.has(step.key);
                return (
                  <li
                    key={step.key}
                    data-testid="plan-step"
                    className="flex items-center gap-2 py-1 text-sm"
                  >
                    <span className="min-w-0 flex-1 truncate">{step.title}</span>
                    {step.minutes !== null ? (
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {step.minutes} min
                      </span>
                    ) : null}
                    {choice ? (
                      // This list sits under the whole lesson, so the options
                      // are above it: the button goes to them (Kevin, Dec 3).
                      [...addedMaterials].some((token) =>
                        optionKeysUnder(step.key).some((key) => token === `${message.id}:${key}`)
                      ) ? (
                        <span
                          data-testid="plan-step-choice"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                        >
                          <BookmarkCheck size={12} />
                          In your lesson
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid="plan-step-choice"
                          onClick={() => jumpToStep(step.key)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-primary/40 px-2 py-0.5 text-xs font-medium text-primary transition hover:bg-primary/5"
                        >
                          <ArrowUp size={12} />
                          Choose one above
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={disabled}
                        data-testid="plan-step-toggle"
                        title={isIn ? 'Click to remove from stack' : undefined}
                        onClick={() => toggleSegment(keys, !isIn)}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition disabled:opacity-50',
                          isIn
                            ? 'bg-primary/10 text-primary hover:bg-primary/15'
                            : 'border border-primary/40 text-primary hover:bg-primary/5'
                        )}
                      >
                        {isIn ? <BookmarkCheck size={12} /> : <BookmarkPlus size={12} />}
                        {isIn ? 'In your lesson' : 'Add to lesson'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {planOverBy !== null && periodMinutes ? (
          // Brian's run 2 (B2): "too much stuff for a 50-minute class".
          <p
            data-testid="plan-over-time"
            className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <span>
              This plan runs {periodMinutes + planOverBy} minutes; the period is{' '}
              {periodMinutes}.
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                onSuggestion(
                  `Trim this plan to fit ${periodMinutes} minutes, and tell me what you cut.`
                )
              }
              className="rounded-md border border-amber-300 bg-background px-2 py-0.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 dark:text-amber-200"
            >
              Trim it to {periodMinutes} minutes
            </button>
          </p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {message.id && !multiDay && (!stackV2 || deliveredPlan || message.keptAudience) ? (
            message.keptAudience ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                  <BookmarkCheck size={13} />
                  {message.keptAudience === 'student'
                    ? 'In your lesson · handout'
                    : 'In your lesson'}
                </span>
                <button
                  type="button"
                  onClick={() => onKeep(message.id!, null)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground"
                >
                  Remove from stack
                </button>
              </>
            ) : (
              <>
                {stackV2 && everythingIn ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                    <BookmarkCheck size={13} />
                    Everything is in your lesson
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      stackV2 && onKeepAll
                        ? onKeepAll(message.id!, replyPieceKeys)
                        : onKeep(message.id!, 'teacher')
                    }
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground disabled:opacity-50"
                  >
                    <BookmarkPlus size={13} />
                    {stackV2 ? 'Add everything to the lesson' : 'Add all of this'}
                  </button>
                )}
                {stackV2 ? null : (
                  <button
                    type="button"
                    onClick={() => onKeep(message.id!, 'student')}
                    className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground"
                  >
                    Add all as a handout
                  </button>
                )}
              </>
            )
          ) : null}
          {isArtifact ? (
            <button
              type="button"
              onClick={() =>
                printAssistantMessage(teacherFacingMarkdown(body), 'Yawp! Lesson Planner')
              }
              className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-foreground/5 hover:text-foreground"
            >
              <Printer size={13} />
              Print this reply
            </button>
          ) : null}
        </div>
        {asks.length > 0 && isLast && intakeV2 ? (
          // The card's own steps are the choices. The model's free-text chips
          // paired a grade with a scope; they are not shown beside it.
          <LessonIntakeCard
            asks={asks}
            teacherClasses={teacherClasses}
            severalDays={plansSeveralDays(previousUserText)}
            onSend={onSuggestion}
            disabled={disabled}
          />
        ) : asks.length > 0 && isLast ? (
          <LessonAskCard
            asks={asks}
            suggestions={suggestions}
            onSend={onSuggestion}
            disabled={disabled}
          />
        ) : null}
        {/* The planner offered a file ("Save Lesson Plan as PDF"). Its chip is
            gone — sending those words does nothing — and the stack, where the
            real downloads are, is offered instead (Brian's run 2, S2). */}
        {isLast && conversationId && modelSuggestions.some(isFileActionSuggestion) ? (
          <Button asChild size="sm" variant="outline-primary" className="mt-2 rounded-full">
            <Link
              to={`/app/lesson-planner/${conversationId}/packet`}
              data-testid="open-stack-for-files"
            >
              <FileText size={13} className="opacity-70" />
              Open the stack to download the lesson plan
            </Link>
          </Button>
        ) : null}
        {/* The chips move inside the card when there is one, so a turn never
            has two send buttons racing to consume it. */}
        {suggestions.length > 0 && isLast && asks.length === 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <Button
                key={suggestion}
                type="button"
                size="sm"
                variant="outline-primary"
                className="rounded-full"
                disabled={disabled}
                onClick={() => (isWholeDeckChip(suggestion) ? buildWholeLessonDeck() : onSuggestion(suggestion))}
              >
                <CornerDownRight size={13} className="opacity-60" />
                {suggestion}
              </Button>
            ))}
          </div>
        ) : null}
        {wrappedUp && isLast && onBackToUnitMap ? (
          // A day of a unit, wrapped up: the next move is the map (Kevin, Dec 6).
          <Button
            type="button"
            size="sm"
            variant="outline-primary"
            className="mt-2 rounded-full"
            data-testid="wrapup-back-to-unit-map"
            disabled={disabled}
            onClick={onBackToUnitMap}
          >
            <CalendarRange size={13} className="opacity-70" />
            {unitDayNumber !== null ? `Day ${unitDayNumber} is done · ` : ''}Back to the unit map
          </Button>
        ) : null}
        {deckSteps.length && message.id ? (
          <DeckPiecesDialog
            open={deckPickerOpen}
            onOpenChange={setDeckPickerOpen}
            steps={deckSteps}
            disabled={disabled}
            onBuild={(keys) => {
              setDeckPickerOpen(false);
              if (onFileThenSend) onFileThenSend(message.id!, keys, deckFromStack);
              else {
                if (keys.length) toggleSegment(keys, true);
                onSuggestion(deckFromStack);
              }
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** What each option under a choice step is called, by its block key. */
function optionLabelsOf(parts: ReplyPart[]): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const part of parts) {
    if (part.kind === 'daily-pages') labels[part.blockKey] = part.exercise.prompt;
    else if (part.kind === 'exit-ticket') labels[part.blockKey] = part.ticket.title || part.ticket.prompt;
    else if (part.kind === 'practice') labels[part.blockKey] = part.practice.title ?? 'Practice';
    else if (part.kind === 'material') labels[part.material.key] = part.material.title;
  }
  return labels;
}

/** A plan step's heading in the chat: its number, its title and its time. */
function StepHeading({ line, number }: { line: string; number: number }) {
  const { level, title, minutes } = readStepHeading(line);
  const Tag = level === 3 ? 'h3' : 'h2';
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <span aria-hidden className="lp-step-number inline-flex items-center justify-center">
        {number}
      </span>
      <Tag data-testid="plan-step-title" className="lp-step-title min-w-0 leading-snug">
        {title}
      </Tag>
      {minutes ? (
        <span data-testid="plan-step-minutes" className="lp-step-minutes shrink-0 tabular-nums">
          {minutes} min
        </span>
      ) : null}
    </div>
  );
}
