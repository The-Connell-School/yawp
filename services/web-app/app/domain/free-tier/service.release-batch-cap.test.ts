import { beforeEach, expect, mock, test } from 'bun:test';
import { FREE_TIER_SLOT_HOLDING_WHERE } from './usage-budget.server';

const count = mock(async () => 0);
const updateMany = mock(async () => ({ count: 1 }));
const tx = {
  freeTierApplication: {
    count,
    findMany: async () => [{ id: 'lead-1' }],
    updateMany,
  },
  $executeRaw: async () => 1,
};

mock.module('~/utils/db.server', () => ({
  prisma: {
    $transaction: async (fn: (client: typeof tx) => unknown) => fn(tx),
  },
}));

const { releaseBatch } = await import('./service.server');

beforeEach(() => {
  count.mockReset().mockResolvedValue(0);
  updateMany.mockReset().mockResolvedValue({ count: 1 });
});

test('releaseBatch counts slot holders with the shared where clause', async () => {
  process.env.FREE_TIER_RELEASE_CAP = '10';
  process.env.FREE_TIER_BUDGET_ENVIRONMENT = 'preview';
  process.env.FREE_TIER_PREVIEW_BUDGET_USD = '100';
  process.env.FREE_TIER_PREVIEW_UNIT_COST_USD = '1';
  try {
    await releaseBatch({ applicationIds: ['lead-1'] });
    expect(count).toHaveBeenCalledWith({ where: FREE_TIER_SLOT_HOLDING_WHERE });
  } finally {
    delete process.env.FREE_TIER_RELEASE_CAP;
    delete process.env.FREE_TIER_BUDGET_ENVIRONMENT;
    delete process.env.FREE_TIER_PREVIEW_BUDGET_USD;
    delete process.env.FREE_TIER_PREVIEW_UNIT_COST_USD;
  }
});

test('releaseBatch treats EXPIRED rows as freed cap headroom', async () => {
  process.env.FREE_TIER_RELEASE_CAP = '2';
  process.env.FREE_TIER_BUDGET_ENVIRONMENT = 'preview';
  process.env.FREE_TIER_PREVIEW_BUDGET_USD = '100';
  process.env.FREE_TIER_PREVIEW_UNIT_COST_USD = '1';
  try {
    // One active INVITED teacher; an EXPIRED+released row no longer inflates this count.
    count.mockResolvedValue(1);
    const result = await releaseBatch({ applicationIds: ['lead-1'] });
    expect(result).toMatchObject({ released: 1, refused: 0, cappedAt: 2 });

    count.mockResolvedValue(2);
    const capped = await releaseBatch({ applicationIds: ['lead-1'] });
    expect(capped).toMatchObject({ released: 0, refused: 1, cappedAt: 2 });
  } finally {
    delete process.env.FREE_TIER_RELEASE_CAP;
    delete process.env.FREE_TIER_BUDGET_ENVIRONMENT;
    delete process.env.FREE_TIER_PREVIEW_BUDGET_USD;
    delete process.env.FREE_TIER_PREVIEW_UNIT_COST_USD;
  }
});