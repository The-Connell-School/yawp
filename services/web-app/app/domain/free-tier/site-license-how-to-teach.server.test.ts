import { beforeEach, describe, expect, mock, test } from 'bun:test';

const findFirst = mock();
mock.module('~/utils/db.server', () => ({
  prisma: { assignmentType: { findFirst } },
}));

const requireUserId = mock();
const requireMembership = mock();
mock.module('~/utils/auth.server', () => ({ requireUserId, requireMembership }));

const assignmentTypeHomeTeachingLocked = mock(async () => false);
mock.module('./locked-preview-assignment-type-home.server', () => ({
  assignmentTypeHomeTeachingLocked,
}));

const { isAssignmentTypeHowToTeachLockedForTeacher, shouldBlockSiteLicenseCourseAsset } =
  await import('./site-license-how-to-teach.server');

beforeEach(() => {
  findFirst.mockReset();
  requireUserId.mockReset();
  requireMembership.mockReset();
  assignmentTypeHomeTeachingLocked.mockReset().mockResolvedValue(false);
});

describe('isAssignmentTypeHowToTeachLockedForTeacher', () => {
  test('is false for paid orgs', async () => {
    expect(
      await isAssignmentTypeHowToTeachLockedForTeacher({
        organizationPlan: 'SCHOOL',
        assignmentTypeId: 'tde',
      })
    ).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });

  test('is true for free orgs on a site-license tile type', async () => {
    findFirst.mockResolvedValue({
      title: 'ACT Writing Section',
      kind: 'act_writing',
      systemKey: null,
      ownerOrgId: null,
      ownerMembershipId: null,
    });
    expect(
      await isAssignmentTypeHowToTeachLockedForTeacher({
        organizationPlan: 'FREE_CLASSROOM',
        assignmentTypeId: 'act',
      })
    ).toBe(true);
  });

  test('is false for the Thesis-Driven Essay, open on the free tier (Brian, Dec 2)', async () => {
    findFirst.mockResolvedValue({
      title: 'The Thesis-Driven Essay',
      kind: 'thesis_driven_essay',
      systemKey: null,
      ownerOrgId: null,
      ownerMembershipId: null,
    });
    expect(
      await isAssignmentTypeHowToTeachLockedForTeacher({
        organizationPlan: 'FREE_CLASSROOM',
        assignmentTypeId: 'tde',
      })
    ).toBe(false);
  });
});

describe('shouldBlockSiteLicenseCourseAsset', () => {
  const courseFile = (path: string) =>
    new Request(`https://yawp.school/courses/thesis-driven-essay/${path}`);

  function signedInAs(plan: 'FREE_CLASSROOM' | 'SCHOOL') {
    requireUserId.mockResolvedValue('user-1');
    requireMembership.mockResolvedValue({
      role: 'TEACHER',
      organization: { plan },
    });
  }

  test('blocks signed-out requests', async () => {
    requireUserId.mockRejectedValue(new Error('signed out'));
    expect(
      await shouldBlockSiteLicenseCourseAsset(courseFile('02-pre-writing.pptx'))
    ).toBe(true);
  });

  test('lets free teachers fetch the Pre-writing and Thesis Statement files', async () => {
    signedInAs('FREE_CLASSROOM');
    for (const path of [
      '02-pre-writing.pptx',
      '02-lesson-plan-pre-writing.pdf',
      'tutorials/02-pre-writing.mp4',
      'tutorials/02-pre-writing.jpg',
      'tutorials/02-pre-writing.vtt',
      '03-develop-your-thesis-statement.pptx',
      '03-lesson-plan-thesis-statement.pdf',
      'tutorials/03-thesis-statement.mp4',
    ]) {
      expect(await shouldBlockSiteLicenseCourseAsset(courseFile(path))).toBe(false);
    }
  });

  test('lets approved free teachers fetch every Thesis-Driven Essay course file (Brian, Dec 2)', async () => {
    signedInAs('FREE_CLASSROOM');
    for (const path of [
      '01-introduction-to-yawp.pptx',
      '04-introduction-paragraph.pptx',
      'tutorials/05-body-paragraphs.mp4',
    ]) {
      expect(await shouldBlockSiteLicenseCourseAsset(courseFile(path))).toBe(false);
    }
  });

  test('never blocks paid teachers', async () => {
    signedInAs('SCHOOL');
    expect(
      await shouldBlockSiteLicenseCourseAsset(
        courseFile('04-introduction-paragraph.pptx')
      )
    ).toBe(false);
  });

  test('blocks the free files too while the teacher waits on approval (Brian, Nov 28)', async () => {
    signedInAs('FREE_CLASSROOM');
    assignmentTypeHomeTeachingLocked.mockResolvedValue(true);
    for (const path of ['02-pre-writing.pptx', 'tutorials/02-pre-writing.mp4']) {
      expect(await shouldBlockSiteLicenseCourseAsset(courseFile(path))).toBe(true);
    }
  });
});
