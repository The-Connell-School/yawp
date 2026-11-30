# Ship Review r1 — approval bounce events and signup sources

**Branch:** `cursor/free-tier-bounce-src-2198`
**Base:** `main` (`e6cdb22c`, #1024)
**Date:** 2026-11-30
**Reviewer:** Cloud Agent (author + reviewer for this run)

**SHIP the app.** Bounce notifications stay dark until Bryant applies Terraform. Do not apply from this review.

## 1. Bounced administrator approval email

| Intent | Evidence | Result |
| --- | --- | --- |
| The 28 Nov bounce was a SES delivery-status notice to info@yawp.school, and nobody else was told | #1021 already flags a bounce, emails the teacher, and emails hello@ when a signed event hits `POST /api/email/events`. Terraform from that PR only added `ses:GetSuppressedDestination`. There is no configuration set, event destination, or SNS subscription in the applied graph, and `sendEmailWithSes` did not set `ConfigurationSetName`, so SES never published the bounce to the app | **Root cause confirmed** |
| A later bounce is published to the app | `infra/main.tf` adds configuration set `${app}-${env}-mail`, an SNS topic, a Bounce/Complaint/Reject destination, and an HTTPS subscription to `/api/email/events`. Sends stamp `SES_CONFIGURATION_SET` | **Met** in unit test and `terraform validate`. **Not applied** |
| #1024's EventBridge schedule is in the same un-applied class | The rule is in `infra/main.tf`. PR #1024 says apply was a human step and was not run. No workflow runs `terraform apply`. This environment has no AWS credentials, so the live rule was not listed | **Treat as un-applied until `terraform plan` shows it in state** |

## 2. Free-tier tutor prompts

No code change. Free classrooms use the same production `AssignmentType` rows Internal edits. See the PR discussion. Brian's PR #1022 was not touched.

## 3. LinkedIn and Facebook signup links

| Intent | Evidence | Result |
| --- | --- | --- |
| NCTE stays a `?t=` acquisition token | Loader ignores `src` when `t` is present. Redeem does not read `src` | **Met** |
| `?src=linkedin` and `?src=facebook` are stored on the signup | Allow-list only. Tag `src:linkedin` or `src:facebook` on `FreeTierApplication`. Other values are dropped and the signup still succeeds | **Met** |
| Brian can see the split | CSV column `signupSource`, applications search field `signupSource`, PostHog `signup_source` (`acquisition_channel` is `linkedin` or `facebook`; an event token still reports `event_link`) | **Met** |

## Tests run

| Suite | Result |
| --- | --- |
| Signup source, waitlist analytics, PostHog channel, free landing loader and action, submit-document first essay, internal CSV | **pass** |
| `terraform fmt -check`, `terraform validate`, `terraform test -filter=internal-integration.tftest.hcl` | **pass** (Terraform 1.14.3) |
| `./bin/project verify --profile prepush --json` | **pass** (web-app `tsc`) |

## Infra Bryant applies (human only)

Do not apply from an agent. Review the full plan. If #1021's IAM change and #1024's EventBridge resources were never applied, this plan includes them.

New: `aws_sesv2_configuration_set.mail`, `aws_sns_topic.ses_email_events`, `aws_sns_topic_policy.ses_email_events`, `aws_sesv2_configuration_set_event_destination.bounces`, `aws_sns_topic_subscription.ses_email_events`.

Changed in place: App Runner `SES_CONFIGURATION_SET` (this rolls the service). The subscription waits up to 3 minutes for `POST /api/email/events` to confirm. That handler is already on production from #1021.

## Risks

- Bounces before the apply are not replayed. The Nov 28 address is notified only if it is on the SES account suppression list and a drain with `ses:GetSuppressedDestination` runs.
- The public endpoint is `https://yawp.school/api/email/events` when the CloudFront edge is on. SNS must be able to POST through that edge.
- A repeated signup for an email already on the list does not change the stored source.
