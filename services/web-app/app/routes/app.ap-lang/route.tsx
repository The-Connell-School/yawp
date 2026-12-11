/**
 * The AP Lang homepage (Brian, Dec 10, 2026): one place for AP Lang essay
 * practice. What it is, how it works, the three essays (Synthesis, Rhetorical
 * Analysis, Argument), and one prompt library for all three. "Use prompt"
 * opens that essay's type page with the creation sheet on the prompt.
 * Behind `ap_lang_practice`; the source libraries also need `source_packets`.
 */
import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { CaretLeftIcon } from '~/components/icons';
import { Button } from '~/components/ui/button';
import { AP_LANG_ARGUMENT_PROMPTS, apLangArgumentPromptText } from '~/domain/ap-lang/argument-prompts';
import { sourcePacketAssignmentPrompt } from '~/domain/source-packets/source-packet';
import { FullPromptToggle } from '~/components/prompt-library/full-prompt-toggle';
import { buildNewAssignmentPageHref } from '~/domain/free-tier/new-assignment-page-url';
import {
  AP_LANG_ASSIGNMENT_TYPE_KINDS,
} from '~/domain/assignment-types/ap-lang-rhetorical-analysis-and-argument-assignment-types';
import { assignmentTypeAvailableForTeacher } from '~/domain/assignment-types/available-for-teacher.server';
import {
  AP_LANG_PRACTICE_FLAG,
  SOURCE_PACKETS_FLAG,
} from '~/domain/feature-flags/feature-flags';
import { isFeatureFlagEnabled } from '~/domain/feature-flags/feature-flags.server';
import { sourcePacketLibraryForKind } from '~/domain/source-packets/library';
import { requireMembership, requireUserId } from '~/utils/auth.server';
import { prisma } from '~/utils/db.server';
import { AP_LANG_TILE_IMAGE_SRC } from '~/domain/ap-lang/dashboard-tile';
import { AP_LANG_ESSAYS, AP_LANG_HOW_IT_WORKS, AP_LANG_INTRO, AP_LANG_TIMED_NOTE } from './content';

export type ApLangLibraryEntry = {
  id: string;
  title: string;
  summary: string;
  detail: string | null;
  /** The exact prompt students get (Brian, Dec 11: teachers can read it first). */
  fullPrompt: string;
  href: string;
};

// Opening the builder straight from here (Brian, Dec 11): the old hop through
// the type page landed on that page instead of the builder.
const AP_LANG_HOMEPAGE_PATH = '/app/ap-lang';

export async function loader({ request }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const profile = await requireMembership(request, userId);
  if (profile.role !== 'TEACHER') throw redirect('/app');
  const orgId = profile.organization.id;
  if (!(await isFeatureFlagEnabled(AP_LANG_PRACTICE_FLAG, orgId))) {
    throw redirect('/app');
  }

  const rows = await prisma.assignmentType.findMany({
    where: { kind: { in: [...AP_LANG_ASSIGNMENT_TYPE_KINDS] }, archivedAt: null },
    select: { id: true, title: true, kind: true },
  });
  const available = [];
  for (const kind of AP_LANG_ASSIGNMENT_TYPE_KINDS) {
    const row = rows.find((r) => r.kind === kind);
    if (!row) continue;
    const ok = await assignmentTypeAvailableForTeacher({
      assignmentTypeId: row.id,
      membershipId: profile.id,
      organizationId: orgId,
    });
    if (ok) available.push({ id: row.id, title: row.title, kind });
  }
  if (available.length === 0) throw redirect('/app');

  const sourcesOn = await isFeatureFlagEnabled(SOURCE_PACKETS_FLAG, orgId);
  const library: Array<{ kind: string; label: string; entries: ApLangLibraryEntry[] }> = [];
  for (const type of available) {
    const essay = AP_LANG_ESSAYS[type.kind];
    if (type.kind === 'ap_lang_argument') {
      library.push({
        kind: type.kind,
        label: essay.name,
        entries: AP_LANG_ARGUMENT_PROMPTS.map((p) => ({
          id: p.id,
          title: p.title,
          summary: p.context,
          detail: p.task,
          fullPrompt: apLangArgumentPromptText(p),
          href: buildNewAssignmentPageHref({
            assignmentTypeId: type.id,
            title: p.title,
            prompt: apLangArgumentPromptText(p),
            exitTo: AP_LANG_HOMEPAGE_PATH,
          }),
        })),
      });
      continue;
    }
    if (!sourcesOn) continue;
    const packets = sourcePacketLibraryForKind(type.kind);
    if (packets.length === 0) continue;
    library.push({
      kind: type.kind,
      label: essay.name,
      entries: packets.map((packet) => ({
        id: packet.libraryEntryId,
        title: packet.title,
        summary: packet.introduction,
        detail:
          packet.sources.length === 1
            ? `Passage: ${packet.sources[0].title}`
            : `${packet.sources.length} sources`,
        fullPrompt: sourcePacketAssignmentPrompt(packet),
        href: buildNewAssignmentPageHref({
          assignmentTypeId: type.id,
          title: packet.title,
          prompt: sourcePacketAssignmentPrompt(packet),
          sourcePacketEntryId: packet.libraryEntryId,
          exitTo: AP_LANG_HOMEPAGE_PATH,
        }),
      })),
    });
  }

  return {
    types: available.map((type) => ({
      ...type,
      href: `/app/assignment-types/${type.id}`,
      newHref: buildNewAssignmentPageHref({
        assignmentTypeId: type.id,
        exitTo: AP_LANG_HOMEPAGE_PATH,
      }),
      // Brian, Dec 10: teachers start from a prompt, so the card's main
      // button goes to this essay's prompts; writing your own is a link.
      promptsHref: library.some((section) => section.kind === type.kind)
        ? `#prompts-${type.kind}`
        : null,
    })),
    library,
  };
}

export default function ApLangHomepage() {
  const data = useLoaderData<typeof loader>();
  return (
    <div className="no-scrollbar h-full w-full overflow-y-scroll">
      <div
        className="mx-auto flex w-full max-w-screen-md flex-col gap-8 p-3 pb-16 sm:p-5"
        data-testid="ap-lang-homepage"
      >
        <div>
          <Button asChild variant="outline">
            <Link to="/app" className="w-fit">
              <CaretLeftIcon className="mr-1 h-5 w-5" /> Back to dashboard
            </Link>
          </Button>
        </div>

        {/* Tile art beside the description, like every assignment homepage
            (Brian, Dec 11). */}
        <header className="flex flex-col items-start gap-6 sm:flex-row">
          <img
            src={AP_LANG_TILE_IMAGE_SRC}
            alt="AP Lang Essay Practice"
            data-testid="ap-lang-homepage-image"
            className="h-auto w-screen min-w-[170px] max-w-[250px] rounded-lg object-cover"
          />
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-bold">AP Lang Essay Practice</h1>
            {AP_LANG_INTRO.map((paragraph) => (
              <p key={paragraph} className="text-base leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </div>
        </header>

        <section className="flex flex-col gap-3" aria-labelledby="ap-lang-essays">
          <h2 id="ap-lang-essays" className="text-xl font-semibold">
            Choose an essay
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {data.types.map((type) => {
              const essay = AP_LANG_ESSAYS[type.kind];
              return (
                <div
                  key={type.id}
                  className="flex flex-col gap-2 rounded-xl border bg-background p-4"
                  data-testid={`ap-lang-essay-${type.kind}`}
                >
                  <h3 className="text-base font-semibold">{essay.name}</h3>
                  <p className="text-sm text-muted-foreground">{essay.summary}</p>
                  <p className="text-xs text-muted-foreground">{essay.material}</p>
                  <div className="mt-auto flex flex-col gap-2 pt-2">
                    <div className="flex flex-wrap gap-2">
                      {type.promptsHref ? (
                        <Button asChild size="sm">
                          <a href={type.promptsHref}>Choose a prompt</a>
                        </Button>
                      ) : null}
                      <Button asChild size="sm" variant="outline">
                        <Link to={type.href}>Open</Link>
                      </Button>
                    </div>
                    <Link
                      to={type.newHref}
                      className="text-xs text-link hover:text-link-hover hover:underline"
                    >
                      Or write your own prompt
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="ap-lang-how">
          <h2 id="ap-lang-how" className="text-xl font-semibold">
            How it works
          </h2>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {AP_LANG_HOW_IT_WORKS.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold">{step.title}</span>
                  <span className="text-sm text-muted-foreground">{step.body}</span>
                </div>
              </li>
            ))}
          </ol>
          <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
            {AP_LANG_TIMED_NOTE}
          </p>
        </section>

        {data.library.length > 0 ? (
          <section className="flex flex-col gap-4" aria-labelledby="ap-lang-library">
            <h2 id="ap-lang-library" className="text-xl font-semibold">
              Prompt Library
            </h2>
            {data.library.map((section) => (
              <div
                key={section.kind}
                id={`prompts-${section.kind}`}
                className="flex scroll-mt-4 flex-col gap-2"
                data-testid={`ap-lang-library-${section.kind}`}
              >
                <h3 className="text-base font-semibold">
                  {section.label}{' '}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({section.entries.length})
                  </span>
                </h3>
                <ul className="m-0 flex list-none flex-col divide-y rounded-xl border p-0">
                  {section.entries.map((entry) => (
                    <li key={entry.id} className="flex items-start justify-between gap-4 p-3">
                      <div className="flex min-w-0 flex-col gap-1 text-sm">
                        <span className="font-semibold">{entry.title}</span>
                        <span className="line-clamp-3 text-muted-foreground">{entry.summary}</span>
                        {entry.detail ? <span className="text-xs">{entry.detail}</span> : null}
                        <FullPromptToggle text={entry.fullPrompt} />
                      </div>
                      <Button asChild size="sm" variant="outline" className="shrink-0">
                        <Link to={entry.href}>Use prompt</Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}
