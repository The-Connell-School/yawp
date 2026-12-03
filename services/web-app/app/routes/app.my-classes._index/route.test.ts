import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test';
import { CLASS_CODE_COLLISION_MESSAGE } from '~/utils/class-code-messages';
import { LEGACY_CLASS_PERIOD_UNIQUE_TEACHER_MESSAGE } from '~/utils/class-manage-action-errors.server';

const assertCanCreateClassInTransaction = mock(async () => {});

const prisma = {
  setting: { findUnique: mock(async () => null) },
  class: {
    findMany: mock(async () => []),
    create: mock(),
    update: mock(),
    findFirst: mock(),
  },
  orgMembership: { findUnique: mock() },
  $transaction: mock(async (fn: (tx: typeof prisma) => unknown) => fn(prisma)),
};

mock.module('~/utils/assignment-quota.server', () => ({
  assertCanCreateClassForOrganizationPlan: assertCanCreateClassInTransaction,
}));

const requireUserId = mock();
const requireMembership = mock();
const getTeacherClassCardStats = mock();
const getTeacherClassCardStatsByClassIds = mock(async () => new Map());
const getStudentEnrolledClasses = mock();
const pickClassArtKeyForOrganization = mock();

mock.module('~/utils/db.server.js', () => ({ prisma }));
mock.module('~/utils/auth.server.js', () => ({
  requireUserId,
  requireMembership,
}));
mock.module('~/utils/teacher-class-card-stats.server', () => ({
  getTeacherClassCardStats,
  getTeacherClassCardStatsByClassIds,
}));
mock.module('~/utils/student-classes.server', () => ({
  getStudentEnrolledClasses,
}));
mock.module('~/utils/class-art-assignment.server', () => ({
  pickClassArtKeyForOrganization,
}));

const { loader, action } = await import('./route');

afterAll(() => {
  mock.restore();
});

describe('my classes route (student branch)', () => {
  beforeEach(() => {
    prisma.class.findMany.mockReset();
    prisma.orgMembership.findUnique.mockReset();
    requireUserId.mockReset();
    requireMembership.mockReset();
    getTeacherClassCardStats.mockReset();
    getTeacherClassCardStatsByClassIds.mockReset();
    getTeacherClassCardStatsByClassIds.mockImplementation(async () => new Map());
    getStudentEnrolledClasses.mockReset();
    pickClassArtKeyForOrganization.mockReset();
    prisma.class.create.mockReset();
    prisma.class.update.mockReset();
    prisma.class.findFirst.mockReset();

    requireUserId.mockResolvedValue('user-1');
    pickClassArtKeyForOrganization.mockResolvedValue('art-key-1');
    // Resolving a student's school year reads the years they are enrolled in.
    prisma.class.findMany.mockResolvedValue([]);
  });

  test('a student sees their enrolled classes instead of being redirected', async () => {
    requireMembership.mockResolvedValue({ id: 'profile-1', role: 'STUDENT' });
    getStudentEnrolledClasses.mockResolvedValue([
      {
        id: 'class-1',
        grade: '9',
        period: '1',
        title: 'History',
        classArtKey: null,
        legacyClassArtIndex: null,
        school: { id: 'school-1', name: 'E2E High' },
        teacherNames: ['Mrs Test Teacher'],
      },
    ]);

    const response = await loader({
      request: new Request('https://example.test/app/my-classes'),
      params: {},
      context: {} as never,
    } as any);

    // The second argument is the resolved school year: students never pick
    // one, the loader hands them the year their work is in.
    expect(getStudentEnrolledClasses).toHaveBeenCalledWith(
      'profile-1',
      expect.any(String)
    );
    const data = response.data as any;
    expect(data.role).toBe('STUDENT');
    expect(data.studentClasses).toHaveLength(1);
  });

  test('a teacher still gets the existing teacher class list, unaffected', async () => {
    requireMembership.mockResolvedValue({
      id: 'teacher-1',
      role: 'TEACHER',
      organization: { id: 'org-1', plan: 'SCHOOL' },
    });
    prisma.class.findMany.mockResolvedValue([]);
    prisma.orgMembership.findUnique.mockResolvedValue({ schools: [] });

    const response = await loader({
      request: new Request('https://example.test/app/my-classes'),
      params: {},
      context: {} as never,
    } as any);

    expect(getStudentEnrolledClasses).not.toHaveBeenCalled();
    const data = response.data as any;
    expect(data.role).toBe('TEACHER');
    expect(data.classes).toEqual([]);
  });
});

describe('my classes route (teacher create/edit)', () => {
  beforeEach(() => {
    prisma.class.findMany.mockReset();
    prisma.orgMembership.findUnique.mockReset();
    requireUserId.mockReset();
    requireMembership.mockReset();
    pickClassArtKeyForOrganization.mockReset();
    prisma.class.create.mockReset();
    prisma.class.update.mockReset();
    prisma.class.findFirst.mockReset();
    prisma.class.findMany.mockReset();
    prisma.class.findMany.mockResolvedValue([]);

    requireUserId.mockResolvedValue('user-1');
    requireMembership.mockResolvedValue({
      id: 'teacher-1',
      role: 'TEACHER',
      organization: { id: 'org-1', plan: 'SCHOOL' },
    });
    prisma.orgMembership.findUnique.mockResolvedValue({
      schools: [{ id: 'school-1' }],
    });
    pickClassArtKeyForOrganization.mockResolvedValue('art-key-1');
  });

  test('create-class allows a missing period', async () => {
    prisma.class.create.mockResolvedValue({ id: 'class-1' });

    const body = new URLSearchParams();
    body.set('intent', 'create-class');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2025-2026');
    body.set('grade', '9');
    body.set('code', 'ABC123');

    const request = new Request('https://example.test/app/my-classes?index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const result = (await action({ request } as any)) as {
      data: { success: boolean };
    };

    expect(result.data.success).toBe(true);
    expect(prisma.class.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ period: null }),
      })
    );
  });

  test('edit-class allows clearing the period to null', async () => {
    prisma.class.findFirst.mockResolvedValue({
      teachers: [{ id: 'teacher-1' }],
    });
    prisma.class.update.mockResolvedValue({ id: 'class-1' });

    const body = new URLSearchParams();
    body.set('intent', 'edit-class');
    body.set('classId', 'class-1');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2025-2026');
    body.set('code', 'ABC123');

    const request = new Request('https://example.test/app/my-classes?index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const result = (await action({ request } as any)) as {
      data: { success: boolean };
    };

    expect(result.data.success).toBe(true);
    expect(prisma.class.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ period: null, grade: null }),
      })
    );
  });

  test('create-class rejects a duplicate identity in the same school year', async () => {
    (prisma.class.findMany as ReturnType<typeof mock>).mockImplementation(
      async (args: any) => {
      const where = args?.where;
      if (where?.schoolYear === '2026-2027') {
        return [
          {
            id: 'existing-class',
            grade: '11',
            period: '3',
            title: 'Theology III',
          },
        ];
      }
      return [];
    }
    );

    const body = new URLSearchParams();
    body.set('intent', 'create-class');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2026-2027');
    body.set('grade', '11');
    body.set('period', '3');
    body.set('title', 'Theology III');
    body.set('code', 'ABC123');

    const response = (await action({ request: new Request('https://example.test/app/my-classes?index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    }) } as any)) as { init?: { status: number }; data?: { error: string } };

    expect(response.init?.status).toBe(400);
    expect(response.data?.error).toContain('same title, period, and grade');
    expect(prisma.class.create).not.toHaveBeenCalled();
  });

  test('create-class allows a missing grade', async () => {
    prisma.class.create.mockResolvedValue({ id: 'class-1' });

    const body = new URLSearchParams();
    body.set('intent', 'create-class');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2025-2026');
    body.set('code', 'ABC123');

    const request = new Request('https://example.test/app/my-classes?index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const result = (await action({ request } as any)) as {
      data: { success: boolean };
    };

    expect(result.data.success).toBe(true);
    expect(prisma.class.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ grade: null }),
      })
    );
  });

  test('create-class maps duplicate class codes to actionable copy', async () => {
    prisma.$transaction.mockRejectedValueOnce({
      code: 'P2002',
      meta: { target: ['schoolId', 'code'] },
    });

    const body = new URLSearchParams();
    body.set('intent', 'create-class');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2025-2026');
    body.set('code', 'ABC123');

    const response = (await action({
      request: new Request('https://example.test/app/my-classes?index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      }),
    } as any)) as {
      init?: { status: number };
      data?: { error: string; field?: string };
    };

    expect(response.init?.status).toBe(400);
    expect(response.data?.error).toBe(CLASS_CODE_COLLISION_MESSAGE);
    expect(response.data?.field).toBe('code');
  });

  test('create-class maps legacy period-grade uniques to migration guidance', async () => {
    prisma.$transaction.mockRejectedValueOnce({
      code: 'P2002',
      meta: { target: 'Class_schoolId_period_grade_key' },
    });

    const body = new URLSearchParams();
    body.set('intent', 'create-class');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2025-2026');
    body.set('code', 'ABC123');

    const response = (await action({
      request: new Request('https://example.test/app/my-classes?index', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      }),
    } as any)) as { data?: { error: string } };

    expect(response.data?.error).toBe(LEGACY_CLASS_PERIOD_UNIQUE_TEACHER_MESSAGE);
  });

  test('create-class redacts sensitive substrings in free-tier quota errors', async () => {
    prisma.$transaction.mockRejectedValueOnce(
      new Error(
        'Free classroom accounts include one class. token=SECRET-TOKEN teacher@school.edu',
      ),
    );

    const body = new URLSearchParams();
    body.set('intent', 'create-class');
    body.set('schoolId', 'school-1');
    body.set('schoolYear', '2025-2026');
    body.set('code', 'ABC123');

    const request = new Request('https://example.test/app/my-classes?index', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const response = (await action({ request } as any)) as {
      init?: { status: number };
      data?: { error: string };
    };

    const serialized = JSON.stringify(response.data);
    expect(response.init?.status).toBe(403);
    expect(serialized).not.toContain('SECRET-TOKEN');
    expect(response.data?.error).toContain('Free classroom accounts include one class');
  });
});
