import { prisma } from '~/utils/db.server';
import { WELCOME_VIDEO_SEEN_ROW_ID } from '~/domain/free-tier/welcome-video';
import { AUTO_WELCOME_SUPPRESSED_TOUR_ID } from './tours';

/**
 * The `UserTour` row that records that a school teacher's tours have started,
 * so the new-or-existing check below runs once. Like the welcome video's row
 * it is not a page tour, and Restart all tours keeps it.
 */
export const SCHOOL_TOURS_START_ROW_ID = 'school-tours-start';

/**
 * The first time a teacher at a paid school loads a page with the school
 * teacher tours flag on, decide how tours meet them (Brian, Dec 9):
 *
 * - A teacher who has not given an assignment yet is new. Nothing is written
 *   but the start row, so the welcome video opens once and each page shows
 *   its welcome card, as for a free classroom teacher.
 * - A teacher who has already given an assignment is mid-year. Welcome cards
 *   and the video's pop-up are switched off for them up front, so nothing
 *   interrupts their teaching. Tour this page and the video in Help still
 *   work, and Restart all tours turns the welcome cards back on.
 *
 * Idempotent: two tabs loading at once write the same rows.
 */
export async function startSchoolTeacherTours(userId: string) {
  const started = await prisma.userTour.findUnique({
    where: { userId_tourId: { userId, tourId: SCHOOL_TOURS_START_ROW_ID } },
    select: { status: true },
  });
  if (started) return;
  const alreadyTeaching = await prisma.classAssignment.findFirst({
    where: { class: { teachers: { some: { userId } } } },
    select: { id: true },
  });
  const data = [{ userId, tourId: SCHOOL_TOURS_START_ROW_ID, status: 'completed' }];
  if (alreadyTeaching) {
    data.push(
      { userId, tourId: AUTO_WELCOME_SUPPRESSED_TOUR_ID, status: 'completed' },
      { userId, tourId: WELCOME_VIDEO_SEEN_ROW_ID, status: 'completed' }
    );
  }
  await prisma.userTour.createMany({ data, skipDuplicates: true });
}
