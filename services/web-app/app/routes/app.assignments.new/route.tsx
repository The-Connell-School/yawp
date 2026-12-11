import { redirect, useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { AssignmentBuilderV3 } from '~/components/assignments/assignment-builder-v3';
import { loadAssignmentBuilderV3Data } from '~/components/assignments/assignment-builder-v3-loader.server';
import {
  freeTierStandardPageBodyClassName,
  freeTierStandardPageShellClassName,
} from '~/components/free-tier/free-tier-teacher-page-chrome';
import { metaLabelForFreeAssignmentTile } from '~/components/assignments/new-assignment-type-picker-grid';
import { CLASS_STARTER_ASSIGNMENT_TYPE_KIND } from '~/domain/assignment-types/class-starter-rubric';
import { readFreeAccountUsage } from '~/domain/free-tier/inapp-usage.server';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { CLASS_STARTER_DEFAULT_POINT_VALUE } from '~/domain/assignments/new-assignment-defaults';
import { isExitTicketAssignmentType } from '~/domain/assignment-types/exit-ticket';
import { exitTicketBuilderHref } from '~/domain/assignment-types/exit-ticket-builder-href';
import { isExitTicketGradingV2RolloutEnabled } from '~/domain/assignment-types/exit-ticket-grading-v2-gate.server';
import { SOURCE_PACKETS_FLAG } from '~/domain/feature-flags/feature-flags';
import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import { resolveSourcePacketForNewAssignment } from '~/domain/source-packets/library';

export const FIRST_ASSIGNMENT_PAGE_TITLE = 'Create your first assignment';
export const FIRST_ASSIGNMENT_INTRO =
  "You're approved! For your first assignment, we recommend this Class Starter: a short, low-stakes write that gets every student easing into Yawp! on day one. We've had great luck with this one, but feel free to edit or change it if you'd like.";
export const FIRST_ASSIGNMENT_DEFAULT_TITLE = 'Something I Love';
export const FIRST_ASSIGNMENT_DEFAULT_PROMPT =
  'Tell me about a movie, TV show, book, or musical artist you love. What is it, and what makes it so great? Convince me to check it out.';
export const FIRST_ASSIGNMENT_DEFAULT_POINT_VALUE = CLASS_STARTER_DEFAULT_POINT_VALUE;

function isFirstAssignmentRequest(url: URL) {
  const flag = url.searchParams.get('first') ?? url.searchParams.get('onboarding');
  return flag === '1' || flag === 'true';
}

export async function loader({ request }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  if (profile.role !== 'TEACHER') throw redirect('/app');

  const url = new URL(request.url);
  const isFirstAssignment = isFirstAssignmentRequest(url);
  const queryAssignmentTypeId = url.searchParams.get('assignmentTypeId') ?? '';
  const queryClassId = url.searchParams.get('classId') ?? '';
  const queryPrompt = url.searchParams.get('prompt') ?? '';
  const queryTitle = url.searchParams.get('title') ?? '';
  const queryApHistoryLibraryEntryId =
    url.searchParams.get('apHistoryLibraryEntryId') ?? '';
  const querySourcePacketEntryId =
    url.searchParams.get('sourcePacketEntryId') ?? '';

  const v3 = await loadAssignmentBuilderV3Data(request);
  // Exit tickets are built in their own builder, on the Exit Ticket page
  // (Brian, Nov 25). A link that names one goes straight there.
  const exitTicketBuilderEnabled = await isExitTicketGradingV2RolloutEnabled();
  const queryType = v3.assignmentTypes.find(
    (type) => type.id === queryAssignmentTypeId
  );
  if (
    exitTicketBuilderEnabled &&
    !isFirstAssignment &&
    queryType &&
    isExitTicketAssignmentType(queryType)
  ) {
    throw redirect(exitTicketBuilderHref(queryType.id, queryClassId || null));
  }
  const usage = await readFreeAccountUsage(profile, true, userId);

  const classStarterType =
    v3.assignmentTypes.find(
      (type) => type.kind === CLASS_STARTER_ASSIGNMENT_TYPE_KIND
    ) ??
    v3.assignmentTypes.find((type) => type.id === queryAssignmentTypeId);

  const defaultClassId =
    queryClassId || usage?.classId || v3.classes[0]?.id || '';

  let defaultAssignmentTypeId = queryAssignmentTypeId;
  if (isFirstAssignment) {
    defaultAssignmentTypeId =
      queryAssignmentTypeId || classStarterType?.id || '';
  } else if (!defaultAssignmentTypeId) {
    // Not Exit Ticket by default: choosing it opens its own builder.
    defaultAssignmentTypeId =
      v3.assignmentTypes.find(
        (type) =>
          !type.quotaExhausted &&
          !type.unavailableReason &&
          !(exitTicketBuilderEnabled && isExitTicketAssignmentType(type))
      )?.id ?? '';
  }

  const selectableFromUsage = (usage?.assignments ?? [])
    .map((row) => {
      const type = v3.assignmentTypes.find((t) => t.kind === row.kind);
      if (!type) return null;
      return {
        id: type.id,
        label: row.label,
        meta: metaLabelForFreeAssignmentTile({
          unlimitedFreeAssignmentTiles: Boolean(
            usage?.unlimitedFreeAssignmentTiles || row.unlimited
          ),
          remaining: row.remaining,
          total: row.total,
        }),
        disabled:
          !usage?.unlimitedFreeAssignmentTiles &&
          !row.unlimited &&
          row.remaining === 0,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row != null);

  const selectableTypes =
    selectableFromUsage.length > 0
      ? selectableFromUsage
      : v3.assignmentTypes.map((type) => ({
          id: type.id,
          label: type.title,
          meta: '',
          disabled: false,
        }));

  // The packet the teacher picked from the library, shown read-only beside
  // the prompt (Brian, Dec 11: "View the sources your students will see.").
  const sourcePacketId = querySourcePacketEntryId.trim();
  const sourcePacketResolution = sourcePacketId
    ? resolveSourcePacketForNewAssignment({
        entryId: sourcePacketId,
        assignmentTypeKind: queryType?.kind ?? null,
        enabled: await isFeatureFlagEnabled(
          SOURCE_PACKETS_FLAG,
          profile.organization?.id
        ),
      })
    : ({ kind: 'none' } as const);
  const sourcePacket =
    sourcePacketResolution.kind === 'packet' ? sourcePacketResolution.packet : null;

  const priorAssignmentCount = await prisma.classAssignment.count({
    where: {
      class: {
        teachers: { some: { id: profile.id } },
        isArchived: false,
      },
    },
  });

  return {
    ...v3,
    exitTicketBuilderEnabled,
    isFirstAssignment,
    selectableTypes,
    priorAssignmentCount,
    defaults: {
      assignmentTypeId: defaultAssignmentTypeId,
      classId: defaultClassId,
      classIds: defaultClassId ? [defaultClassId] : [],
      title: isFirstAssignment ? FIRST_ASSIGNMENT_DEFAULT_TITLE : queryTitle,
      prompt: isFirstAssignment
        ? FIRST_ASSIGNMENT_DEFAULT_PROMPT
        : queryPrompt,
      pointValue: isFirstAssignment
        ? String(FIRST_ASSIGNMENT_DEFAULT_POINT_VALUE)
        : '',
      dueAt: '',
    },
    apHistoryLibraryEntryId: queryApHistoryLibraryEntryId.trim() || null,
    sourcePacketEntryId: querySourcePacketEntryId.trim() || null,
    sourcePacket,
  };
}

export default function NewAssignmentPage() {
  const data = useLoaderData<typeof loader>();

  return (
    <section className={freeTierStandardPageShellClassName('!overflow-hidden')}>
      <div
        className={freeTierStandardPageBodyClassName(
          'flex h-full min-h-0 flex-col !max-w-none !px-0 !py-0'
        )}
      >
        <AssignmentBuilderV3
          mode="create"
          assignmentTypes={data.assignmentTypes}
          siteLicenseLockedAssignmentTiles={
            data.siteLicenseLockedAssignmentTiles
          }
          classes={data.classes}
          defaults={data.defaults}
          isFirstAssignment={data.isFirstAssignment}
          firstAssignmentPageTitle={FIRST_ASSIGNMENT_PAGE_TITLE}
          firstAssignmentIntro={FIRST_ASSIGNMENT_INTRO}
          priorAssignmentCount={data.priorAssignmentCount}
          exitTicketBuilderEnabled={data.exitTicketBuilderEnabled}
          apHistoryLibraryEntryId={data.apHistoryLibraryEntryId}
          sourcePacketEntryId={data.sourcePacketEntryId}
          sourcePacket={data.sourcePacket}
        />
      </div>
    </section>
  );
}
