import { expect, mock, test } from 'bun:test';

const userHasPendingFreeTierTeachingLock = mock(async () => true);

mock.module('./locked-preview.server', () => ({
  userHasPendingFreeTierTeachingLock,
}));

const { assignmentTypeHomeTeachingLocked } = await import(
  './locked-preview-assignment-type-home.server'
);

test('pending teachers browse the assignment homepage locked (Brian, Nov 28)', async () => {
  userHasPendingFreeTierTeachingLock.mockResolvedValue(true);
  // No redirect to How It Works: the homepage renders, locked.
  await expect(assignmentTypeHomeTeachingLocked('user-1')).resolves.toBe(true);
  expect(userHasPendingFreeTierTeachingLock).toHaveBeenCalledWith('user-1');
});

test('approved teachers browse the homepage unlocked', async () => {
  userHasPendingFreeTierTeachingLock.mockResolvedValue(false);
  await expect(assignmentTypeHomeTeachingLocked('user-1')).resolves.toBe(false);
});
