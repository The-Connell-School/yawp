# Ship Review r1 — Exit Ticket grading v2 production readiness

**Branch:** `cursor/exit-ticket-grading-v2-prod-ready-2f7d`  
**Reviewer:** Cloud Agent (self-check)  
**Scope:** Flag `exit-ticket-grading-v2` remains fail-closed in prod; no prod Setting or other global flags touched.

## Verdict

**SHIP** after CI on this branch is green. Intended outcome: Brian can flip `exit-ticket-grading-v2` globally with accurate teacher copy, legacy ticket grading, and CI coverage of the v2 builder e2e.

## Spec ↔ code (gaps addressed on this branch)

| Gap (from #980 / #1014 / Brian pre-flip question) | Resolution |
| --- | --- |
| About page still listed four bands when v2 on | `AboutExitTicket` takes `gradingV2`; points-based copy replaces bands. |
| About still described lesson notes on v2 builder | Replaced with “What the form collects” when v2 on. |
| E2e `teacher.exit-ticket-revised.spec.ts` targeted Nov-17 builder | Rewritten for simplified builder (promptVersion 3, pills, Prompt box). |
| Legacy subjective checks with `grading.assessFor` only | Part C now passes `assessFor` when `correctAnswer` / `mustMention` absent. |
| Submission rubric display ignored exit ticket config when v2 on | `resolveRubricConfigForSubmission` passes parsed `exitTicketConfigJson`. |
| PR #980: mainPoints / watchFor not in new assistant | **Unchanged (known):** only `correctAnswer` → `mustMention` → assessFor. |
| Class read still uses four bands | **By design:** `exit-ticket-class-read.ts` maps point scores onto 0–100 bands. |

## Existing exit tickets (no prod migration)

- **Grading:** When the flag is on, `applyExitTicketGradingWhenV2Enabled` swaps in Reflection / Check assistants at grade time; stored assignment-type four-band rubric rows are not rewritten.
- **Legacy JSON:** `kind` inferred from `mode`; Part B vs C from `singleCorrectAnswer` or `answerType !== 'subjective'`; answer key from `correctAnswer`, then `lessonNotes.mustMention`, then `grading.assessFor` (this PR).
- **Reopen in builder:** `exitTicketConfigToRevisedDraft` round-trips v1/v2/v3 configs (covered in domain tests).
- **Already graded submissions:** Historical rubric snapshots and 0–100 scores stay as stored; class read normalizes new point scores via `pointTotal` on rubric entries.
- **No backfill script required** (idempotent read-time behavior only).

## Prod flip checklist (Brian / Bryant)

1. Insert or set global Setting `feature_flag.exit-ticket-grading-v2` to enabled for everyone (same pattern as other global flags in admin).
2. **Do not** change `document-editor-v2`, `teacher_lounge_community`, or other globals.
3. **No database migration** and **no backfill** on this path.
4. Smoke-test: create reflection + check, student submit, Grading Assistant grade, teacher and student submission pages show points rubric / plain summary.
5. Spot-check one **legacy** graded exit ticket: re-grade or open submission — should use v2 assistant, not four-band instructions.

## Risk notes

- Tickets with only `lessonNotes.mainPoints` / `watchFor` and no assessFor or mustMention still grade Part C with empty notes (pre-existing #980 limitation).
- `EXIT_TICKET_NO_TUTOR_LINE` comment in code is stale; landing page already uses `exitTicketNoTutor: false` (tutor toggle restored).

## Tests run locally

- `./bin/project verify --profile prepush --json` — passed (typecheck).
- Unit: `exit-ticket-grading-assistant`, `about-exit-ticket`, `submission-rubric-config` (assessFor + v2 display).
- E2e: Docker unavailable in agent VM; `teacher.exit-ticket-revised.spec.ts` added to smoke catalog for CI.