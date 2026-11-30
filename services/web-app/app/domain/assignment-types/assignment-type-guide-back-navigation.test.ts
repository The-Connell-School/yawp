import { expect, test } from 'bun:test';
import { assignmentTypeGuideBackNavigation } from './assignment-type-guide-back-navigation';

test('locked preview returns to the assignment homepage too (Brian, Nov 28)', () => {
  expect(
    assignmentTypeGuideBackNavigation(
      true,
      '/app/assignment-types/thesis',
      'Thesis Statement'
    )
  ).toEqual({
    backTo: '/app/assignment-types/thesis',
    backLabel: 'Back to Thesis Statement',
  });
});

test('unlocked teachers return the assignment type page', () => {
  expect(
    assignmentTypeGuideBackNavigation(
      false,
      '/app/assignment-types/thesis',
      'Thesis Statement'
    )
  ).toEqual({
    backTo: '/app/assignment-types/thesis',
    backLabel: 'Back to Thesis Statement',
  });
});
