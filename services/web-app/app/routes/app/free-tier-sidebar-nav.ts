import { FLAT_SIDEBAR_SECTIONS, type SidebarNavLink } from './sidebar-nav';

const FREE_TIER_NAV_PATHS = new Set([
  '/app',
  '/app/my-classes',
  '/app/assignments',
  '/app/documents',
  '/app/lesson-planner',
]);

function withFreeTierNavLabel(link: SidebarNavLink): SidebarNavLink {
  return link.to === '/app' ? { ...link, label: 'Home' } : link;
}

const freeTierTeacher: SidebarNavLink['requires'] = (user) =>
  user.selectedMembership?.role === 'TEACHER';

/**
 * The free-tier teacher menu. Reporter is always listed so free teachers know
 * it exists, even before they have graded anything. The Reporter page itself
 * decides what they see: Reporter, its locked card, or its monthly limit.
 * The shared Reporter link hides itself on FREE_CLASSROOM, so it gets a
 * teacher-only rule here.
 */
export function freeTierSidebarSections(): typeof FLAT_SIDEBAR_SECTIONS {
  const reporterLink = FLAT_SIDEBAR_SECTIONS[0].links.find(
    (link) => link.to === '/app/reporter'
  );
  if (!reporterLink) {
    throw new Error('Reporter nav link missing from FLAT_SIDEBAR_SECTIONS');
  }

  return [
    {
      links: [
        ...FLAT_SIDEBAR_SECTIONS[0].links
          .filter((link) => FREE_TIER_NAV_PATHS.has(link.to))
          .map(withFreeTierNavLabel),
        { ...withFreeTierNavLabel(reporterLink), requires: freeTierTeacher },
      ],
    },
  ];
}
