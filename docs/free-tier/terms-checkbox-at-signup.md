# Terms of Service checkbox at free-tier teacher signup

Requested by Brian, 2026-11-28. The Terms page update (ownership, prohibited
uses, suspension, remedies) ships in this PR. The checkbox below is for Brock
to build.

## Where

`/free/join` (`services/web-app/app/routes/free.join/route.tsx`). This is the
page a teacher lands on after being released from the waitlist, where they
enter their name and password and create the account. Add the checkbox below
"Confirm password" and above the "Create account" button.

## What it says

A required checkbox, unchecked by default:

> I have read and agree to the [Terms of Service](/terms) and
> [Privacy Policy](/privacy), including not copying Yawp! content or using it
> to build a competing product.

Both links open in a new tab so the teacher doesn't lose the form.

## Behavior

1. The "Create account" button submits only when the box is checked. Use
   `required` on the input for the browser check.
2. The action must also check it on the server. If `acceptTerms` isn't `on`,
   return the error state and don't create the account. Error copy: "Please
   agree to the Terms of Service to create your account."
3. Record the agreement when the account is created, in the same transaction
   as `createFreeTierTeacherAccount`:
   - the date and time they agreed
   - the Terms version they agreed to (the "Last updated" date on `/terms`,
     currently `2026-11-28`; a constant such as `TERMS_VERSION` that both the
     Terms page and the signup read from keeps them in sync)

   Nullable columns on `User` (for example `termsAcceptedAt` and
   `termsVersion`) are the simplest fit. The migration is additive only, so
   existing accounts are unaffected.

This record is what makes the agreement enforceable, so please don't skip
step 3.

## Who sees it

- Free-tier teachers creating their account at `/free/join`: yes.
- Students: no. Students are covered by their teacher's and school's
  agreement and don't get their own checkbox.
- Existing teachers: not prompted for now.

Invited teachers (`/auth/inv/onboard-teacher`) and Google sign-in could get
the same checkbox later. Not required for this change.

## Rollout and tests

Per `AGENTS.md`: put it behind a feature flag, write the e2e first (the
teacher can't create an account until the box is checked, and can once it
is), and add a unit test that the action rejects a submission without
`acceptTerms` and stores the date and version when it's present.
