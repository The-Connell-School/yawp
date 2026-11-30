# Independent Ship Review r1 — free-tier Terms checkbox at signup

**Branch:** `cursor/free-tier-terms-checkbox-248b`
**Base:** `main` (`e6cdb22c`)
**Product SHA:** `0bf76600c9a3cef2904e2b58dd990ae389b57fdd`
**Reviewer:** Cloud Agent self-review of this branch (not the author of Brian's PR #1026). No Ship Review skill is in the repo.
**Date:** 2026-11-30

**SHIP**, with one decision for Bryant below. Do not merge from this review.

---

## Product intent vs implementation

| Intent | Evidence | Result |
| --- | --- | --- |
| Released teacher on `/free/join` sees a required, unchecked checkbox under Confirm password and above Create account | `services/web-app/app/routes/free.join/route.tsx`; route render test | **Met** |
| Copy matches Brian's spec, with Terms and Privacy links that open in a new tab | Same route; Playwright opened `/terms` (`target=_blank`) and the page said Last updated October 14, 2026 | **Met** |
| Browser blocks submit until the box is checked | `required` on `input[name=acceptTerms]`; local Chrome bubble "Please check this box if you want to proceed." | **Met** |
| Server rejects `acceptTerms` other than `on` and does not create the account | `action` returns `terms_required` before `createFreeTierTeacherAccount`; unit test; local submit with `required` removed left the user row null and showed "Please agree to the Terms of Service to create your account." | **Met** |
| Agreement time and Terms version are stored in the same account-creation transaction | `termsAcceptedAt` / `termsVersion` on `User`; `freeTierTeacherUserData` used for both create and passwordless update; integration tests wrote `2026-10-14` and left an existing password account null | **Met** |
| Version constant is the current `/terms` date and is easy to bump when #1026 lands | `TERMS_VERSION = '2026-10-14'` in `app/domain/terms/terms-version.ts`; `/terms` reads `formatTermsUpdatedLabel()` | **Met** |
| Students do not get the checkbox | Student onboard render test; smoke specs assert no Terms checkbox; student create payload unchanged | **Met** |
| Additive migration only; existing accounts stay null | `20261130150000_user_terms_acceptance`; nullable columns; no edits to applied migrations | **Met** |
| Existing form styles; text inputs keep the input-background fill | Name, password, and confirm still use `FreeTierTextInput` / `Input` (`bg-input-background`). Checkbox uses the same fill token | **Met** |
| Brian's ToS text and branch are untouched | Diff does not include the new Terms sections. Built on `main`, not `claude/project-thread-r0brp7` | **Met** |

## Spec item not implemented

The spec's rollout line says to put the checkbox behind a new feature flag. This change does not add or edit feature flags. `/free/join` is already behind the free-tier flag (`requireFreeTierEnabled` on the action, `requirePublicFreeTierEnabled` on the layout). A new flag would default off in production, so the checkbox would not show until someone wrote prod flag data. That conflicts with the request not to change feature flags or prod data, and with recording an agreement on every new free-tier teacher account.

**Bryant:** if a second flag is required, it has to default on for this to match the spec's behavior. Say so and it can be a follow-up. Shipping this as always-on for `/free/join` is the recommendation.

## Exact-head CI

Pending on the branch tip that contains this review. Do not treat this review as a green CI gate until that tip is green.

## Scope

21 files in `0bf76600`, plus this review. No feature-flag registry edits. No edits to Brian's or Kevin's branches. No prod data changes.

## Risk notes (non-blocking)

- Teachers who create an account before PR #1026 merges agree to `2026-10-14` (the Terms that are on `main` today). Bump `TERMS_VERSION` to `2026-11-28` in the same change that publishes #1026's text. `/terms` will pick up the date from the constant; expect a small conflict on `updated={formatTermsUpdatedLabel()}`.
- An account that already exists for the email (`sign_in_required`) is not stamped. The spec records the agreement when the account is created.
- A second submit after the account exists (idempotent return) does not rewrite the stored agreement.
- The dev-panel beaker can sit on top of the checkbox sentence at 390px in local demo. It is not on the production page.
- The read-only school email keeps its existing `bg-muted` class. Chrome can also tint that field when it treats the value as an email. Name and password stay on `bg-input-background`.

## Verification already run

- `bun test` for the join route, terms page, terms version, account payload, and student onboard (including the new "students do not get a checkbox" render).
- `FREE_TIER_DB_TESTS=1` release-join integration tests: new user and passwordless user store the date and version; an existing password account stays null.
- `./bin/project verify --profile prepush --json` passed (Prisma generate + web-app `tsc`).
- Local Chrome on `/free/join`: unchecked submit blocked, server error shown when the browser check was bypassed, checked submit landed on class setup, row stored `termsVersion` `2026-10-14`.

## Merge recommendation

**Approve merge to `main` after exact-head CI is green.** Do not merge from this review. Apply the migration with the normal deploy. No feature-flag write is required for the checkbox to show wherever `/free/join` is already available.
