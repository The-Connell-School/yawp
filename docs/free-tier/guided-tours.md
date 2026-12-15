# Free tier: page tours

Free classroom teachers don't get a hands-on orientation, so each main page
gives them a short guided tour instead. The pattern follows The Nest's tour:

1. **A welcome card**, bottom-right, the first time a teacher opens a toured
   page. It offers **Take a tour** or **Skip** (✕ also skips).
2. **The spotlight tour.** The page dims, the element being explained gets a
   ring, and a card shows the title, "Step N of M", progress pills, back/next
   buttons and **Finish**. Escape or ✕ closes it.
3. **Tour this page**, in the sidebar above Settings, replays the current
   page's tour at any time.
4. **Restart all tours**, in the Settings menu, forgets every tour the teacher
   finished or skipped, so each page shows its welcome card again.

Only **Finish** keeps a welcome card away for good. **Skip** (or ✕) hides
it for the rest of that authenticated session; at the next login every unfinished
page greets the teacher again, starting with the dashboard. Closing a tour
partway through records nothing.

## Who sees it

Teachers and students whose organization plan is `FREE_CLASSROOM`, and only while the
`free_tier` flag is on and the separate `guided-tours` flag is enabled for their organization. `guided-tours` defaults OFF on demo and production, with no deployment override. Nobody sees it during read-only impersonation. Paid
accounts never do, unless the school teacher tours flag below is on. Students get `student-home` on the dashboard and `student-document` on an assignment, not the teacher tours.

## School teachers (main site)

Teachers at paid schools (role `TEACHER`, any plan but `FREE_CLASSROOM`) get
the same tours and Brian's welcome video once the `school-teacher-tours` flag
is on for their school (Brian, Dec 9 2026). It does not need `free_tier`,
`guided-tours` or `free-tier-welcome-video`, and it defaults OFF everywhere.
School students and admins get nothing new.

How tours meet them is decided once, the first time they load a page with the
flag on (`startSchoolTeacherTours`, row `school-tours-start`):

- **New teachers** (no assignment given to any class they teach): the video
  opens once, then a welcome card greets them on each page, as in a free
  classroom.
- **Teachers already giving assignments**: the `auto-welcome-suppressed` and
  `welcome-video` rows are written up front, so nothing opens on its own.
  **Tour this page** and **Welcome message from Brian Connell** in Help still
  work, and **Restart all tours** brings the welcome cards back.

Six tours have school copy (`SCHOOL_TEACHER_TOURS` in `tours.ts`): dashboard,
My Classes, class (points at the class code instead of the free join card),
My Assignments, Lesson Planner, and Organization. They say nothing about a
free classroom or its limits. Every other tour is shared.

## Pages and steps

The tours are defined in `services/web-app/app/domain/guided-tours/tours.ts`:

| Tour | Page | Steps point at |
| --- | --- | --- |
| `waiting-preview` | `/app` while waiting for approval | Your class, assignment type tiles, the approval banner |
| `dashboard` | `/app` once approved | Your class, assignment type tiles, Grading |
| `my-classes` | `/app/my-classes` | Class grid, Create Class (one-class limit) |
| `class` | `/app/my-classes/:id` | Student join link, roster, tabs |
| `my-assignments` | `/app/assignments` | New Assignment, assigned list |
| `documents` | `/app/documents` | Status filters, filter/group/actions, document list |
| `writing-practice` | `/app/writing-lessons` | Create assignment, practice you assigned, lesson library |
| `teachers-lounge` | `/app/teacher-trainings` | Courses |
| `lesson-planner` | `/app/lesson-planner` | Message box, starter ideas, saved lessons, See how it works |
| `organization` | `/app/organization/*` | Tabs, tab content |
| `type-class-starter` | `/app/assignment-types/:id` (Class Starter) | New menu, how it works, prompt library, modules, your drafts |
| `type-prewriting` | `/app/assignment-types/:id` (Prewriting) | New menu, modules, your drafts |
| `type-thesis-statement` | `/app/assignment-types/:id` (Thesis Statement) | New menu, modules, your drafts |
| `teacher-assignment` | `/app/assignments/:id` (not the `/app/assignments/new` creation form) | Header actions, student documents, class performance summary, prompt |
| `document` | `/app/documents/:id` | Tutor, editor toolbar, comments, Submit, saved/history/print (Tour this page is in the ⋮ menu) |

### The first tour: the dashboard

The dashboard tour is the first one a new teacher sees, so it stays short
and covers only the dashboard, in three steps:

1. **Your class.** It fills in once students join.
2. **Assignment types.** Click a tile to open that type's page and read how
   it works. **New assignment** makes a quick assignment from the dashboard.
3. **Grading**, further down. Submitted work shows up there to grade.

A teacher still waiting for their administrator's approval lands on the
same dashboard in locked mode, and grading is hidden until approval. They
get `waiting-preview` instead: their class, the tiles (which open How It
Works; creating unlocks after approval), and the approval banner, which says
what unlocks next. After approval the full `dashboard` tour greets them.
While waiting, no other page has a tour, and Restart all tours is hidden,
because the server records only `waiting-preview` for them.

Copy rules for tours: plain teacher language, no em dashes, no all-caps
eyebrows, no video. `tours.test.ts` checks these for the first tour.

An assignment type page's URL doesn't say which type it is, so the page
names its kind with `data-tour-variant`, and `tourForPage` picks that
type's tour. Types without a tour get none.

A step targets an element by its `data-tour="..."` attribute. If that
element isn't on screen (another tab is open, or a phone hides the sidebar),
the step is skipped. If none of a tour's elements are on screen, the tour
shows one centered card instead.

To add a tour, add it to `TOURS` and `TOUR_IDS`, match its path in
`tourForPathname`, and put `data-tour` on the elements it points at.

## Storage

`UserTour` holds one row per user and tour, with `status` set to `completed`
or `dismissed`. With no row, the welcome card shows. Once a tour is
`completed`, closing a replay early never changes it back to `dismissed`.
`POST /api/guided-tours` records the outcome; it returns 404 for anyone not
eligible. Read-only impersonation receives 403 before persistence access.
Browser skips are keyed by a one-way digest of the authenticated session and user,
so a new login or account does not inherit another session’s skips.

The e2e seed marks every tour finished for `dev.teacher.free@yawp.local`, so
that other specs never see a welcome card. `free-tier.guided-tour.spec.ts`
clears those rows before each of its tests.

## Rollback

Turn `guided-tours` off to hide the tour UI and reject tour persistence without
changing free-tier access. Keep the additive `UserTour` table and progress.
The follow-up migration installs both the impersonation mutation audit and
truncate guard; the existing fail-closed coverage guard is unchanged.
A production migration requires the driver's RDS snapshot for the final head.

## Local verification

Use `./bin/project test --profile guided-tours-unit --json`,
`guided-tours-db`, and `guided-tours-browser` after an isolated bootstrap.
The browser profile uses its worktree's Postgres host and app port, a disposable
`yawp_guided_tours_e2e` database, at most two workers, and no hosted resources.
Set `GUIDED_TOURS_SHOTS` to save welcome, spotlight, replay, restart, mobile,
and flag-off evidence. Desktop and mobile onboarding regressions also verify
that the class-preparation and administrator steps suppress tours until approval;
approval is a local fixture transition and sends no email. Stop all owned
processes and remove test resources after QA.


## Approval waiting integration

The existing approval gate identifies waiting free-classroom teachers. Their
locked preview classroom is provisioned and `/app/free-tier/preview` redirects
to the locked dashboard at `/app`. `loadGuidedTours` reports
`waitingForApproval` (application `SENT` or `MANUAL_REVIEW`), and with both
tour flags on, the dashboard offers the `waiting-preview` tour. It does not
grant access to teaching tools, assignments, or student invitations. Only the exact tour
POST reaches the action; waiting teachers can record only `waiting-preview`
completion or dismissal. Normal page-tour writes and reset remain forbidden.
Class preparation and administrator details still have no tours. Read-only
impersonation hides controls and denies writes. Flags remain default OFF.
