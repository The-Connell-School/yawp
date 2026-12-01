# Independent Ship Review r1 — unify assignment builder (full page)

**Branch:** `cursor/unify-assignment-builder-full-page-265c`  
**Base:** `main`  
**Reviewer:** Cloud Agent (author)  
**Date:** 2026-11-30  

**SHIP** (pending exact-head CI on PR)

---

## Product intent vs implementation

| Intent | Evidence | Result |
| --- | --- | --- |
| Every non–exit-ticket create opens `/app/assignments/new` (AssignmentBuilderV3) | `app.assignment-types.$id/route.tsx` `startFullPageAssignmentCreation`; dashboard / My Assignments / class tab already use `useNavigateToNewAssignmentPage` | **Met** |
| Type, class, prompt, title, AP library id prefilled when known | `buildNewAssignmentPageHref`, loader query params, `apHistoryLibraryEntryId` on builder | **Met** |
| Remove CreateAssignmentSheet side panel | Deleted `create-assignment-sheet.tsx`; grep clean in app code | **Met** |
| Legacy `/assignments/new` redirects with query preserved | `routes/assignments.new/route.tsx` + unit test | **Met** |
| Exit ticket create stays on type page sheet | `AssignmentCreationSheet` + `startExitTicketAssignmentCreation` | **Met** |
| Edit assignment stays on creation sheet | Unchanged `app.assignments.$assignmentId._index` | **Met** |
| First/onboarding create hides advanced options | Existing `isFirstAssignment` / `priorAssignmentCount` on builder (unchanged) | **Met** |
| No Prisma migrations, no new flags, no preview-auth weakening | Diff scope; locked-preview POST allow removed for removed route action | **Met** |

---

## Entry points touched

| Entry | Change |
| --- | --- |
| Assignment type home — New → Assignment, libraries, generators, URL/lounge prefill | Navigate to full-page builder with params |
| Assignment type home — exit ticket / `?new=1` lesson prefill | Still `AssignmentCreationSheet` on type page |
| AP History library prompt | Full page + `apHistoryLibraryEntryId` |
| AP History custom DBQ/LEQ | Unchanged `CreateCustomApHistorySheet` |
| Legacy `/assignments/new` | 302 → `/app/assignments/new?…` |
| `app.assignments.new` route POST action | Removed; create via `/api/assignments/create` only (builder) |
| Dashboard+, My Assignments, class Assignments tab, duplicate | Verified unchanged (already full page) |

---

## Brian #1034 (creation celebration)

Not modified in this PR. Celebration remains on post-create navigation / `playYawp` in AssignmentBuilderV3; if #1034 still targets the removed sheet, that branch should rebase onto this path — no conflict edits here.

---

## Risk notes

- Teachers bookmarking `/assignments/new` rely on redirect (query preserved).
- Free-tier e2e `assignment-choices` now asserts full-page picker disabled states instead of sheet copy.
- `AssignmentCreationSheet` remains for edit + exit-ticket create only.

---

## Local verification

- `./bin/project verify --profile prepush --json` — **pass**
- Bun unit: `assignments.new/route.test.ts`, `app.assignments.new/route.test.ts`, `locked-preview.test.ts`, `app.assignment-types.$id/route.test.ts` — **pass**
- Full `./bin/project test --profile changed` — **ENOBUFS** (spawn buffer); targeted tests above used instead.