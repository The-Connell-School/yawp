import { prisma } from '~/utils/db.server';
import { hasMeaningfulGrade } from '~/utils/teacher-document-status';
import {
  buildClassListedDocumentsWhere,
  classIdsForListedDocument,
} from './class-assignment-scope';

type ClassCardStats = {
  ungradedCount: number;
  gradedUnreleasedCount: number;
  documentCount: number;
};

const submissionSelect = {
  score: true,
  feedback: true,
  rubricScores: true,
  overallComment: true,
  numericPercentage: true,
  letterGrade: true,
  releasedAt: true,
  gradedAt: true,
} as const;

function statsFromDocuments(
  documents: Array<{
    submissions: Array<{
      score: string | null;
      feedback: string | null;
      rubricScores: unknown;
      overallComment: string | null;
      numericPercentage: number | null;
      letterGrade: string | null;
      releasedAt: Date | null;
      gradedAt: Date | null;
    }>;
  }>
): ClassCardStats {
  const latestSubmissions = documents.flatMap((document) => document.submissions);

  const ungradedCount = latestSubmissions.filter(
    (submission) =>
      !hasMeaningfulGrade(submission) && !submission.releasedAt
  ).length;

  const gradedUnreleasedCount = latestSubmissions.filter(
    (submission) =>
      hasMeaningfulGrade(submission) && !submission.releasedAt
  ).length;

  return {
    ungradedCount,
    gradedUnreleasedCount,
    documentCount: documents.length,
  };
}

const emptyStats = (): ClassCardStats => ({
  ungradedCount: 0,
  gradedUnreleasedCount: 0,
  documentCount: 0,
});

const listedDocumentSelect = {
  id: true,
  membershipId: true,
  createdAt: true,
  classAssignment: { select: { classId: true } },
  teacherPreviewClassAssignment: { select: { classId: true } },
  submissions: {
    orderBy: { submittedAt: 'desc' as const },
    take: 1,
    select: submissionSelect,
  },
};

export async function getTeacherClassCardStats(
  classId: string
): Promise<ClassCardStats> {
  const stats = await getTeacherClassCardStatsByClassIds([classId]);
  return stats.get(classId) ?? emptyStats();
}

export async function getTeacherClassCardStatsByClassIds(
  classIds: string[]
): Promise<Map<string, ClassCardStats>> {
  const uniqueClassIds = [...new Set(classIds)];
  const stats = new Map<string, ClassCardStats>();

  if (uniqueClassIds.length === 0) {
    return stats;
  }

  for (const classId of uniqueClassIds) {
    stats.set(classId, emptyStats());
  }

  const [classes, forensicRows] = await Promise.all([
    prisma.class.findMany({
      where: { id: { in: uniqueClassIds } },
      select: {
        id: true,
        schoolYear: true,
        students: { select: { id: true } },
      },
    }),
    prisma.documentClassForensic.findMany({
      where: { oldClassId: { in: uniqueClassIds } },
      select: { documentId: true, oldClassId: true },
    }),
  ]);

  const legacyByClass = new Map<string, string[]>();
  for (const row of forensicRows) {
    const list = legacyByClass.get(row.oldClassId) ?? [];
    list.push(row.documentId);
    legacyByClass.set(row.oldClassId, list);
  }

  const contexts = classes.map((klass) => ({
    id: klass.id,
    schoolYear: klass.schoolYear,
    enrolledMembershipIds: klass.students.map((student) => student.id),
    legacyDocumentIds: legacyByClass.get(klass.id) ?? [],
  }));

  if (contexts.length === 0) return stats;

  const documents = await prisma.document.findMany({
    where: {
      OR: contexts.map((klass) =>
        buildClassListedDocumentsWhere({
          classId: klass.id,
          schoolYear: klass.schoolYear,
          enrolledMembershipIds: klass.enrolledMembershipIds,
          legacyDocumentIds: klass.legacyDocumentIds,
        })
      ),
    },
    select: listedDocumentSelect,
  });

  const byClass = new Map<string, typeof documents>();
  for (const document of documents) {
    for (const classId of classIdsForListedDocument(document, contexts)) {
      if (!stats.has(classId)) continue;
      const list = byClass.get(classId) ?? [];
      list.push(document);
      byClass.set(classId, list);
    }
  }

  for (const [classId, classDocuments] of byClass) {
    stats.set(classId, statsFromDocuments(classDocuments));
  }

  return stats;
}
