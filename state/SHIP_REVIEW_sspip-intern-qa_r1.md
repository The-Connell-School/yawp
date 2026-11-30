# Independent Ship Review r1 — SSPIP intern free-tier QA (2026-11-27)

**Branch:** `cursor/intern-qa-free-tier-fixes-7d70`  
**Base:** `main`  
**PR:** https://github.com/The-Connell-School/yawp/pull/1031  
**Reviewer:** Cloud Agent (author + reviewer for this run)  
**Date:** 2026-11-30  
**Product source:** Thomas Patton and Ava Crossman, SSPIP Fall 2026 wrap-up, emailed 27 Nov 2026

**SHIP** (exact-head CI **pass** @ `954cc2b0`, 23/23 checks, 2026-11-30)

This document is the only commit after that green head. It does not change product code.

No feature-flag defaults, production data, or applied Prisma migrations were changed. Brian's and Kevin's branches were not pushed to.

---

## Product intent vs implementation

| # | Intent | Root cause and fix | Result |
| --- | --- | --- | --- |
| 1 | Close control on Share with a colleague | The button opens `/app/advocate-pack`, a full page with no way back. `AdvocatePackPage` adds a Close link to `/app`. | **Met** |
| 2 | Engagement must not show 10000% | `summarizeGradingRubric` multiplied every weight by 100. A weight already stored as a percent (100) became 10000%. `rubricCategoryWeightPercent` treats a weight above 1 as a percent. | **Met** |
| 3 | Edit Class must stay open on the second open | The sheet fetcher keeps the last success, and the close effect treated that leftover result as a new save. Close now requires a submit from the current opening (`classManageSheetShouldClose`). | **Met** |
| 4 | Reject a five-digit due year | `new Date('20261-01-15')` is a real date, so the save path accepted it. `parseCalendarDate` requires a year from 2000 through 2100, and the date inputs set that min and max. | **Met** |
| 5 | Prompt Library must not be empty for the free bundle | Class Starter and Daily Pages matched only an exact title. Pre-writing had no thesis library unless the landing-page flag was on. Kind now selects the library, and Pre-writing keeps the thesis library without that flag. Libraries still start closed: opening them by default made the Prompt Library control close the list, and smoke shard 5 failed on the short-form prefill click. | **Met** |
| 6 | Student guided tours | `guidedToursAvailable` allowed only `TEACHER` on `FREE_CLASSROOM`. Students now get `student-home` and `student-document`. The `guided-tours` flag was not changed. | **Met** |
| 7 | Don't show again | It is hidden on the first welcome and shown on the next automatic welcome after Skip. `free-tier.guided-tour.spec.ts` covers that. | **Left as designed** |
| 8 | Comment text visible to the student | The read-only grade comment card is `bg-white` and inherited `--foreground`, which is light under `.dark`, so the note disappeared. The card now sets `text-neutral-950`. Document comment cards set ink to `#1b1b1b`. | **Met** |
| 9 | Limit message must include the remaining count and the cap | The usage meter said "Plenty left" or "A few left". `usageMeterStatus` now returns `{remaining} of {total} left`. Assignment tiles stay blank when the monthly plan makes assignments unlimited, so they do not show a cap that is not enforced. | **Met** |
| 10 | Pre-writing and Thesis Statement decks and videos | #1021 allowlists those lessons' decks, plans, posters, captions, and tutorial videos, and still blocks the rest of the course. A frame at 8s from `02-pre-writing.mp4` is the Pre-Writing title slide, not a black frame. | **Already fixed. No change** |

Out of scope, listed back and not built: site-license notice as a rounded pill, auto-scroll to newly opened dropdowns, a student graded-documents list, Post Date before Due Date, and a class-code tour step.

---

## Reviewer-executed checks @ `954cc2b0`

| Check | Result |
| --- | --- |
| GitHub CI, 23 checks | **pass** |
| `./bin/project verify --profile prepush --json` | **pass** (web-app typecheck) |
| Class sheet close, calendar date, rubric percent, advocate close, usage meter, prompt-library selection, guided tours, grade-comment contrast, assignment-type route, assignment create | **pass** |

---

## Risks for the merger

- The usage meter used to avoid "N of M" on purpose (Meter A, Nov 2). This PR puts the count and the cap back because the intern report asked for a number.
- A category weight of 2 displays as 2%, the same rule the rubric extractor already uses for weights above 1.
- Student tours appear only while `free_tier` and `guided-tours` are already on for that school. Those flags were not changed.
- Year bounds are 2000 through 2100. A date outside that range is rejected.

**Do not merge from this review** — ship review only.
