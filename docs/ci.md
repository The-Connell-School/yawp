# CI layout

`CI` runs on pull requests to `main`, on GitHub's standard runners.

- `Changed paths` decides what runs. Docs-only changes skip the heavy steps, and every check still reports.
- `🧪 E2E smoke (shard N)` splits the Playwright smoke specs across 8 runners, each with its own Postgres.
- Sign-on browser coverage is split across `🔐 Sign-on local-handler`, `🔐 Sign-on teacher prompts`, and `🔐 Sign-on recovery + providers`. `🔐 Sign-on browser flows` is the aggregate check.
- `🐳 Production image` builds and boots the production image in parallel with `Prisma migrations (schema + integration)`. `Prisma migrations` is the aggregate check.
- `🧪 Demo feedback + preview access browser checks` run in parallel with the smoke shards.
- `🧪 E2E Tests (Playwright)` is the aggregate check. It fails if any E2E job failed.
- `📊 Merge E2E smoke reports` uploads one HTML report (`playwright-report-<run id>`).

Reproduce one shard locally: `bun run test:e2e:smoke -- --shard=2` in `services/web-app` (explicit file assignment in `e2e/smoke-specs.ts`, not Playwright test-level sharding).
