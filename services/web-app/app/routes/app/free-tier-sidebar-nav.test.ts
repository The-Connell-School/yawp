import { describe, expect, test } from 'bun:test';
import { getVisibleSidebarSections } from './sidebar-nav';
import { freeTierSidebarSections } from './free-tier-sidebar-nav';

function freeUser(role: 'TEACHER' | 'STUDENT' = 'TEACHER') {
  return {
    isAdmin: false,
    selectedMembership: {
      role,
      isOrgOwner: false,
      organization: {
        name: 'Free Classroom',
        plan: 'FREE_CLASSROOM',
        reporterEnabled: false,
      },
    },
  } as any;
}

function visibleLinks(user: any) {
  return getVisibleSidebarSections(freeTierSidebarSections(), user).flatMap(
    (section) => section.links
  );
}

describe('free-tier sidebar', () => {
  test('shows Reporter to a free-tier teacher from day one', () => {
    const reporter = visibleLinks(freeUser()).find(
      (link) => link.to === '/app/reporter'
    );
    expect(reporter?.label).toBe('Reporter');
  });

  test('Reporter is the last item, after Lesson Planner', () => {
    const paths = visibleLinks(freeUser()).map((link) => link.to);
    expect(paths.at(-1)).toBe('/app/reporter');
  });

  test('still hides Reporter from students', () => {
    expect(
      visibleLinks(freeUser('STUDENT')).some(
        (link) => link.to === '/app/reporter'
      )
    ).toBe(false);
  });

  test('labels the dashboard Home', () => {
    expect(visibleLinks(freeUser())[0]).toMatchObject({
      to: '/app',
      label: 'Home',
    });
  });
});
