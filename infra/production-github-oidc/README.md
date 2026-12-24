# Production GitHub Actions OIDC deploy role

IAM role that lets the **Deploy** workflow push `yawp-production-web-app` with
GitHub OIDC instead of long-lived `AWS_ACCESS_KEY_ID` keys.

**Safe to merge before this stack is applied:** the production deploy workflow
keeps the existing access-key credentials until the GitHub **`production`
environment** variable `PRODUCTION_DEPLOY_ROLE_ARN` is set. Do not delete the
current access keys as part of this change.

Apply **after merge**, from a workstation with AWS credentials for account
`422348803522`:

```bash
export AWS_PROFILE=yawp
terraform -chdir=infra/production-github-oidc init
terraform -chdir=infra/production-github-oidc plan
terraform -chdir=infra/production-github-oidc apply
```

If `plan` fails because the GitHub OIDC provider already exists, re-run with
`-var='create_github_oidc_provider=false'` (default). If the account has no
provider yet, use `-var='create_github_oidc_provider=true'` once.

Then set the GitHub **`production` environment** variable (replace `<arn>` with
`production_deploy_role_arn` from apply):

```bash
gh variable set PRODUCTION_DEPLOY_ROLE_ARN --env production --repo The-Connell-School/yawp --body '<arn>'
```

Keep the GitHub **`production` environment** restricted to trusted reviewers so
OIDC `sub` for that environment cannot be assumed by untrusted workflows.

This repository enables GitHub **immutable OIDC subjects**, so live tokens use
`repo:The-Connell-School@157837314/yawp@989330947:environment:production`
rather than the legacy slug form. The deploy role trust policy lists **both**
exact `sub` values (no wildcards).

Do not apply this stack from an agent. After the variable is set, confirm one
production deploy succeeds with OIDC before retiring the long-lived keys.
