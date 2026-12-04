import { describe, expect, test } from 'bun:test';
import { HIDE_AP_HISTORY_DOCUMENT_WHERE } from '~/utils/assignment-type-access.server';
import {
  buildClassListedDocumentsWhere,
  buildClassStudentWorkOnAssignmentBranches,
  buildClassTeacherAssignmentTestDocumentBranch,
  buildEnrolledClassDocumentsScope,
  buildTeacherClassWorkDocumentWhere,
  classIdsForListedDocument,
  classPageDocumentVisibilityWhere,
  teacherWorkListVisibilityWhere,
} from './class-assignment-scope';
import { createdAtInSchoolYear } from './school-year';

describe('class page document count', () => {
  test('matches the class page list, including same-year assignmentless documents', () => {
    expect(
      buildClassListedDocumentsWhere({
        classId: 'class-1',
        schoolYear: '2026-2027',
        enrolledMembershipIds: ['student-1', 'student-2'],
        legacyDocumentIds: ['doc-legacy'],
      })
    ).toEqual({
      deletedAt: null,
      AND: [
        {
          OR: [
            ...buildEnrolledClassDocumentsScope('class-1', [
              'student-1',
              'student-2',
            ], '2026-2027').OR,
            { id: { in: ['doc-legacy'] } },
          ],
        },
        HIDE_AP_HISTORY_DOCUMENT_WHERE,
        classPageDocumentVisibilityWhere(),
      ],
    });
  });

  test('keeps an active submission on an archived student document and drops archived empty drafts', () => {
    expect(classPageDocumentVisibilityWhere()).toEqual({
      OR: [
        {
          archivedAt: null,
          submissions: { none: { unsubmittedAt: null } },
        },
        {
          submissions: { some: { unsubmittedAt: null } },
          OR: [
            { archivedAt: null },
            { artifactKind: { not: 'TEACHER_ASSIGNMENT_PREVIEW' } },
          ],
        },
      ],
    });
  });

  test('attributes an unlinked document only to enrolled classes in its school year', () => {
    const orphan = {
      id: 'orphan',
      membershipId: 'student-1',
      createdAt: new Date('2026-09-15T00:00:00.000Z'),
      classAssignment: null,
      teacherPreviewClassAssignment: null,
    };
    const classes = [
      {
        id: 'this-year',
        schoolYear: '2026-2027',
        enrolledMembershipIds: ['student-1'],
      },
      {
        id: 'last-year',
        schoolYear: '2025-2026',
        enrolledMembershipIds: ['student-1'],
      },
      {
        id: 'other-class',
        schoolYear: '2026-2027',
        enrolledMembershipIds: ['student-2'],
      },
    ];

    expect(classIdsForListedDocument(orphan, classes)).toEqual(['this-year']);
    expect(
      classIdsForListedDocument(
        {
          ...orphan,
          id: 'legacy',
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
        },
        [
          {
            id: 'old-class',
            schoolYear: '2024-2025',
            enrolledMembershipIds: [],
            legacyDocumentIds: ['legacy'],
          },
        ]
      )
    ).toEqual(['old-class']);
    expect(
      classIdsForListedDocument(
        {
          id: 'linked',
          membershipId: 'student-1',
          createdAt: new Date('2026-09-15T00:00:00.000Z'),
          classAssignment: { classId: 'this-year' },
          teacherPreviewClassAssignment: null,
        },
        classes
      )
    ).toEqual(['this-year']);
  });
});

describe('buildTeacherClassWorkDocumentWhere', () => {
  test('includes same-year assignmentless documents for students enrolled in teacher classes', () => {
    expect(
      buildTeacherClassWorkDocumentWhere({
        classIds: ['class-a', 'class-b'],
        classes: [
          { id: 'class-a', schoolYear: '2026-2027' },
          { id: 'class-b', schoolYear: '2026-2027' },
        ],
      })
    ).toEqual({
      deletedAt: null,
      ...teacherWorkListVisibilityWhere(),
      AND: [
        {
          OR: [
            ...buildClassStudentWorkOnAssignmentBranches('class-a'),
            buildClassTeacherAssignmentTestDocumentBranch('class-a'),
            ...buildClassStudentWorkOnAssignmentBranches('class-b'),
            buildClassTeacherAssignmentTestDocumentBranch('class-b'),
            {
              classAssignmentId: null,
              ...createdAtInSchoolYear('2026-2027'),
              membership: {
                classesAsStudent: {
                  some: { id: { in: ['class-a', 'class-b'] } },
                },
              },
            },
          ],
        },
        HIDE_AP_HISTORY_DOCUMENT_WHERE,
      ],
    });
  });

  test('does not attach a prior-year unassigned document to a later-year class', () => {
    const where = buildTeacherClassWorkDocumentWhere({
      classIds: ['class-new'],
      classes: [{ id: 'class-new', schoolYear: '2026-2027' }],
    });
    const classScope = (where.AND as any)[0].OR;
    const assignmentless = classScope.filter(
      (branch: any) => branch.classAssignmentId === null
    );
    expect(assignmentless).toEqual([
      {
        classAssignmentId: null,
        ...createdAtInSchoolYear('2026-2027'),
        membership: {
          classesAsStudent: { some: { id: { in: ['class-new'] } } },
        },
      },
    ]);
  });

  test('keeps archived submitted student work while excluding archived empty drafts', () => {
    expect(
      buildTeacherClassWorkDocumentWhere({
        classIds: ['class-a'],
      })
    ).toMatchObject({
      deletedAt: null,
      ...teacherWorkListVisibilityWhere(),
    });
  });

  test('excludes archived Try-it preview documents even when they have submissions', () => {
    const visibility = teacherWorkListVisibilityWhere();
    expect(visibility).toEqual({
      OR: [
        { archivedAt: null },
        {
          artifactKind: { not: 'TEACHER_ASSIGNMENT_PREVIEW' },
          submissions: { some: {} },
        },
      ],
    });

    const archivedPreviewWithSubmission = {
      archivedAt: new Date('2026-11-24T13:30:00.000Z'),
      artifactKind: 'TEACHER_ASSIGNMENT_PREVIEW' as const,
      hasSubmission: true,
    };
    const matchesVisibility = (doc: {
      archivedAt: Date | null;
      artifactKind: string;
      hasSubmission: boolean;
    }) =>
      doc.archivedAt === null ||
      (doc.artifactKind !== 'TEACHER_ASSIGNMENT_PREVIEW' && doc.hasSubmission);

    expect(matchesVisibility(archivedPreviewWithSubmission)).toBe(false);
    expect(
      matchesVisibility({
        archivedAt: new Date('2026-11-24T13:30:00.000Z'),
        artifactKind: 'STUDENT',
        hasSubmission: true,
      })
    ).toBe(true);
    expect(
      matchesVisibility({
        archivedAt: null,
        artifactKind: 'TEACHER_ASSIGNMENT_PREVIEW',
        hasSubmission: true,
      })
    ).toBe(true);
  });

  test('keeps legacy forensic documents in the all-class work scope', () => {
    expect(
      buildTeacherClassWorkDocumentWhere({
        classIds: ['class-a'],
        legacyDocumentIds: ['doc-legacy'],
      })
    ).toEqual({
      deletedAt: null,
      ...teacherWorkListVisibilityWhere(),
      AND: [
        {
          OR: [
            ...buildClassStudentWorkOnAssignmentBranches('class-a'),
            buildClassTeacherAssignmentTestDocumentBranch('class-a'),
            { id: { in: ['doc-legacy'] } },
          ],
        },
        HIDE_AP_HISTORY_DOCUMENT_WHERE,
      ],
    });
  });
});
