import type { FreeTierApplicationStatus, Prisma } from '@app/prisma';
import { prisma } from '~/utils/db.server';

export const FREE_TIER_BUDGET_ACTIVE_STATUSES: FreeTierApplicationStatus[] = [
  'INVITED',
  'ACCOUNT_CREATED',
  'ADMIN_SUBMITTED',
  'SENT',
  'MANUAL_REVIEW',
  'APPROVED',
];

/** Rows that occupy a release-cap / budget slot (all cap counts must use this). */
export const FREE_TIER_SLOT_HOLDING_WHERE: Prisma.FreeTierApplicationWhereInput = {
  OR: [
    { status: { in: FREE_TIER_BUDGET_ACTIVE_STATUSES } },
    {
      AND: [{ releasedAt: { not: null } }, { status: { not: 'EXPIRED' } }],
    },
  ],
};

/** Effectively unlimited: no realistic count of free-tier teachers reaches it. */
export const FREE_TIER_UNCAPPED = 1_000_000_000;

export class FreeTierBudgetExceededError extends Error {
  constructor(readonly summary: FreeTierUsageSummary) {
    super('Free-tier budget reached.');
    this.name = 'FreeTierBudgetExceededError';
  }
}

export class FreeTierSpendGuardDeniedError extends Error {
  constructor(readonly summary: FreeTierUsageSummary) {
    super('Free-tier spend is paused because the budget is exhausted.');
    this.name = 'FreeTierSpendGuardDeniedError';
  }
}

export type FreeTierBudgetEnvironment = 'demo' | 'production' | 'preview';

export type FreeTierBudgetBasis = {
  environment: FreeTierBudgetEnvironment;
  budgetUsd: number;
  unitCostUsd: number;
};

export type FreeTierUsageSummary = FreeTierBudgetBasis & {
  activeApplications: number;
  spendUsd: number;
  remainingUsd: number;
  percentUsed: number;
  overBudget: boolean;
};

type Env = Record<string, string | undefined>;

function readMoney(env: Env, key: string, fallback: number) {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function resolveFreeTierBudgetEnvironment(env: Env = process.env): FreeTierBudgetEnvironment {
  const budgetOverride = (env.FREE_TIER_BUDGET_ENVIRONMENT ?? '').trim().toLowerCase();
  if (budgetOverride === 'demo' || budgetOverride === 'production' || budgetOverride === 'preview') {
    return budgetOverride;
  }

  return resolveFreeTierRuntimeEnvironment(env);
}

/** Runtime classification, independent of accounting overrides. */
export function resolveFreeTierRuntimeEnvironment(env: Env = process.env): FreeTierBudgetEnvironment {
  const previewSlug = (env.PREVIEW_SLUG ?? '').trim().toLowerCase();
  if (previewSlug === 'demo') return 'demo';

  const explicit = (env.YAWP_ENVIRONMENT ?? env.APP_ENV ?? '').trim().toLowerCase();
  if (explicit === 'demo' || explicit === 'production' || explicit === 'preview') return explicit;
  if (previewSlug || env.PREVIEW_DEPLOYMENT_ID || env.RENDER_EXTERNAL_HOSTNAME?.includes('preview')) return 'preview';
  if ((env.PLATFORM_HOST ?? env.HOSTNAME ?? '').includes('demo.')) return 'demo';
  return env.NODE_ENV === 'production' ? 'production' : 'preview';
}

export function resolveFreeTierBudgetBasis(env: Env = process.env): FreeTierBudgetBasis {
  const environment = resolveFreeTierBudgetEnvironment(env);
  const prefix = environment === 'production' ? 'PRODUCTION' : environment === 'demo' ? 'DEMO' : 'PREVIEW';
  // Production has no default budget cap on total free-tier activations; set
  // FREE_TIER_PRODUCTION_BUDGET_USD (or FREE_TIER_BUDGET_USD) to reintroduce one.
  const defaultBudgetUsd = environment === 'production' ? FREE_TIER_UNCAPPED : 250;
  const budgetUsd = readMoney(env, `FREE_TIER_${prefix}_BUDGET_USD`, readMoney(env, 'FREE_TIER_BUDGET_USD', defaultBudgetUsd));
  const unitCostUsd = readMoney(env, `FREE_TIER_${prefix}_UNIT_COST_USD`, readMoney(env, 'FREE_TIER_UNIT_COST_USD', 2.5));
  return { environment, budgetUsd, unitCostUsd };
}

export function calculateFreeTierUsage(
  basis: FreeTierBudgetBasis,
  activeApplications: number
): FreeTierUsageSummary {
  const spendUsd = Number((Math.max(0, activeApplications) * basis.unitCostUsd).toFixed(2));
  const remainingUsd = Number(Math.max(0, basis.budgetUsd - spendUsd).toFixed(2));
  const percentUsed =
    basis.budgetUsd <= 0
      ? activeApplications > 0
        ? 100
        : 0
      : Number(Math.min(100, (spendUsd / basis.budgetUsd) * 100).toFixed(2));
  return {
    ...basis,
    activeApplications,
    spendUsd,
    remainingUsd,
    percentUsed,
    overBudget: spendUsd > basis.budgetUsd,
  };
}

export function freeTierApplicationConsumesBudget(input: {
  status: FreeTierApplicationStatus;
  releasedAt?: Date | string | null;
}) {
  if (FREE_TIER_BUDGET_ACTIVE_STATUSES.includes(input.status)) return true;
  return Boolean(input.releasedAt) && input.status !== 'EXPIRED';
}

export async function countFreeTierActiveApplications(
  client: Pick<Prisma.TransactionClient, 'freeTierApplication'> = prisma
) {
  return client.freeTierApplication.count({
    where: FREE_TIER_SLOT_HOLDING_WHERE,
  });
}

export async function readFreeTierUsageSummary(
  client: Pick<Prisma.TransactionClient, 'freeTierApplication'> = prisma,
  env: Env = process.env
) {
  const basis = resolveFreeTierBudgetBasis(env);
  const activeApplications = await countFreeTierActiveApplications(client);
  return calculateFreeTierUsage(basis, activeApplications);
}

export async function assertFreeTierBudgetHeadroom(
  client: Pick<Prisma.TransactionClient, 'freeTierApplication'> = prisma,
  env: Env = process.env
) {
  const current = await readFreeTierUsageSummary(client, env);
  const after = calculateFreeTierUsage(
    { environment: current.environment, budgetUsd: current.budgetUsd, unitCostUsd: current.unitCostUsd },
    current.activeApplications + 1
  );
  if (after.overBudget) throw new FreeTierBudgetExceededError(after);
  return after;
}

export async function assertFreeTierSpendAllowed(
  client: Pick<Prisma.TransactionClient, 'freeTierApplication'> = prisma,
  env: Env = process.env
) {
  const current = await readFreeTierUsageSummary(client, env);
  if (current.overBudget || freeTierBudgetRemainingActivations(current) <= 0) {
    throw new FreeTierSpendGuardDeniedError(current);
  }
  return current;
}

export async function assertFreeTierBudgetHeadroomForTransition(
  client: Pick<Prisma.TransactionClient, 'freeTierApplication'> = prisma,
  transition: {
    from: { status: FreeTierApplicationStatus; releasedAt?: Date | string | null };
    to: { status: FreeTierApplicationStatus; releasedAt?: Date | string | null };
  },
  env: Env = process.env
) {
  const wasActive = freeTierApplicationConsumesBudget(transition.from);
  const willBeActive = freeTierApplicationConsumesBudget(transition.to);
  if (!wasActive && willBeActive) return assertFreeTierBudgetHeadroom(client, env);
  return readFreeTierUsageSummary(client, env);
}

export function freeTierBudgetRemainingActivations(summary: FreeTierUsageSummary) {
  if (summary.unitCostUsd <= 0) return Number.MAX_SAFE_INTEGER;
  return Math.max(0, Math.floor(summary.remainingUsd / summary.unitCostUsd));
}
