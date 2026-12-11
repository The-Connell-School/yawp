import { describe, expect, test } from 'bun:test';
import {
  TOUR_IDS,
  getTour,
  guidedToursAvailable,
  isTourId,
  isTourStatus,
  nextTourStatus,
  tourForPage,
  tourForPathname,
} from './tours';

describe('tourForPathname', () => {
  test('matches each toured page', () => {
    expect(tourForPathname('/app')?.id).toBe('dashboard');
    expect(tourForPathname('/app/')?.id).toBe('dashboard');
    expect(tourForPathname('/app/my-classes')?.id).toBe('my-classes');
    expect(tourForPathname('/app/my-classes/cls_123')?.id).toBe('class');
    expect(tourForPathname('/app/assignments')?.id).toBe('my-assignments');
    expect(tourForPathname('/app/documents')?.id).toBe('documents');
    expect(tourForPathname('/app/writing-lessons')?.id).toBe(
      'writing-practice'
    );
    expect(tourForPathname('/app/teacher-trainings')?.id).toBe(
      'teachers-lounge'
    );
    expect(tourForPathname('/app/lesson-planner')?.id).toBe('lesson-planner');
    expect(tourForPathname('/app/organization')?.id).toBe('organization');
    expect(tourForPathname('/app/organization/classes')?.id).toBe(
      'organization'
    );
    expect(tourForPathname('/app/organization/teachers')?.id).toBe(
      'organization'
    );
    expect(tourForPathname('/app/documents/doc_123')?.id).toBe('document');
  });

  test('every page in the teacher sidebar has a tour', () => {
    for (const path of [
      '/app',
      '/app/my-classes',
      '/app/assignments',
      '/app/documents',
      '/app/writing-lessons',
      '/app/teacher-trainings',
      '/app/lesson-planner',
      '/app/organization',
    ]) {
      expect(tourForPathname(path)).not.toBeNull();
    }
  });

  test('has no tour for pages deeper in a class or elsewhere', () => {
    expect(tourForPathname('/app/my-classes/cls_123/assignment/a1')).toBeNull();
    expect(tourForPathname('/app/assignments/a1')?.id).toBe('teacher-assignment');
    // The creation form is not an assignment page (Final Week audit, Nov 23).
    expect(tourForPathname('/app/assignments/new')).toBeNull();
    expect(tourForPathname('/app/assignments/new/')).toBeNull();
    expect(tourForPage('/app/assignments/new', null)).toBeNull();
    expect(tourForPathname('/app/writing-lessons/commas')).toBeNull();
    expect(tourForPathname('/app/teacher-trainings/course-1')).toBeNull();
    expect(tourForPathname('/app/lesson-planner/library')).toBeNull();
    expect(tourForPathname('/app/organization/classes/extra')).toBeNull();
    expect(tourForPathname('/free')).toBeNull();
  });
});

describe('tourForPage', () => {
  test('each free classroom assignment type page has its own tour', () => {
    const path = '/app/assignment-types/at_123';
    expect(tourForPage(path, 'class_starter')?.id).toBe('type-class-starter');
    expect(tourForPage(path, 'prewriting')?.id).toBe('type-prewriting');
    expect(tourForPage(path, 'thesis_statement')?.id).toBe(
      'type-thesis-statement'
    );
    expect(tourForPage(path, 'exit_ticket')?.id).toBe('type-exit-ticket');
    expect(tourForPage(path, 'five_paragraph_essay')?.id).toBe(
      'type-five-paragraph-essay'
    );
    expect(tourForPage(path, 'claim_evidence_reasoning')?.id).toBe(
      'type-claim-evidence-reasoning'
    );
    expect(tourForPage(path, 'class_starter')?.welcome.title).toBe(
      'Welcome to Class Starter'
    );
  });

  test('5-paragraph essay tour does not point to a slide deck it does not have', () => {
    const step = getTour('type-five-paragraph-essay').steps.find(
      (s) => s.title === 'How to teach it'
    );
    expect(step?.body).toBe(
      "Walk students through these steps in order. Class time works best, so they can write with the Yawp! Tutor while you're there to help, but any step can also be done at home."
    );
    // The other types keep their own text.
    expect(
      getTour('type-prewriting').steps.find((s) => s.title === 'How to teach it')
        ?.body
    ).toContain('slide deck');
  });

  test('Pre-writing tour starts with Make an assignment in Brian\'s words', () => {
    const first = getTour('type-prewriting').steps[0];
    expect(first?.title).toBe('Make an assignment');
    expect(first?.body).toBe(
      'Click New → Assignment to give students room to explore the topic alongside the Yawp! Tutor and discover what they really think before they write.'
    );
    // Class Starter keeps its own first step.
    expect(getTour('type-class-starter').steps[0]?.title).toBe('Make one');
  });

  test('Class Starter tour starts with Brian\'s start-of-class line', () => {
    expect(getTour('type-class-starter').steps[0]?.body).toBe(
      'Click New → Assignment to create a prompt that will get students thinking at the start of class.'
    );
  });

  test('no tour for other types, or before the page says which type it is', () => {
    const path = '/app/assignment-types/at_123';
    expect(tourForPage(path, 'daily_pages')).toBeNull();
    expect(tourForPage(path, 'act_writing')).toBeNull();
    expect(tourForPage(path, null)).toBeNull();
    expect(
      tourForPage('/app/assignment-types/at_123/how-it-works', 'class_starter')
    ).toBeNull();
  });

  test('a variant left over from another page does not change its tour', () => {
    expect(tourForPage('/app/documents', 'class_starter')?.id).toBe(
      'documents'
    );
  });
});

describe('tour definitions', () => {
  test('every tour has a welcome and at least one step', () => {
    for (const id of TOUR_IDS) {
      const tour = getTour(id);
      expect(tour.id).toBe(id);
      expect(tour.welcome.title.length).toBeGreaterThan(0);
      if (id === 'auto-welcome-suppressed') continue;
      expect(tour.steps.length).toBeGreaterThan(0);
    }
  });

  test('step targets are unique within a tour', () => {
    for (const id of TOUR_IDS) {
      const targets = getTour(id).steps.map((step) => step.target);
      expect(new Set(targets).size).toBe(targets.length);
    }
  });
});

describe('guidedToursAvailable', () => {
  test('only free classroom teachers and students with the free tier on', () => {
    expect(
      guidedToursAvailable({
        freeTierEnabled: true,
        role: 'TEACHER',
        plan: 'FREE_CLASSROOM',
      })
    ).toBe(true);
    expect(
      guidedToursAvailable({
        freeTierEnabled: true,
        role: 'STUDENT',
        plan: 'FREE_CLASSROOM',
      })
    ).toBe(true);
    expect(
      guidedToursAvailable({
        freeTierEnabled: false,
        role: 'TEACHER',
        plan: 'FREE_CLASSROOM',
      })
    ).toBe(false);
    expect(
      guidedToursAvailable({
        freeTierEnabled: true,
        role: 'TEACHER',
        plan: 'SCHOOL',
      })
    ).toBe(false);
    expect(
      guidedToursAvailable({
        freeTierEnabled: true,
        role: 'ADMIN',
        plan: 'FREE_CLASSROOM',
      })
    ).toBe(false);
  });
});

describe('nextTourStatus', () => {
  test('records the first outcome', () => {
    expect(nextTourStatus(null, 'dismissed')).toBe('dismissed');
    expect(nextTourStatus(null, 'completed')).toBe('completed');
  });

  test('finishing a skipped tour upgrades it', () => {
    expect(nextTourStatus('dismissed', 'completed')).toBe('completed');
  });

  test('closing a replayed tour never downgrades a finished one', () => {
    expect(nextTourStatus('completed', 'dismissed')).toBeNull();
    expect(nextTourStatus('completed', 'completed')).toBeNull();
    expect(nextTourStatus('dismissed', 'dismissed')).toBeNull();
  });
});

describe('validators', () => {
  test('accept only known ids and statuses', () => {
    expect(isTourId('dashboard')).toBe(true);
    expect(isTourId('nope')).toBe(false);
    expect(isTourId(undefined)).toBe(false);
    expect(isTourStatus('completed')).toBe(true);
    expect(isTourStatus('started')).toBe(false);
  });
});

describe('first dashboard tour', () => {
  const firstTours = ['dashboard', 'waiting-preview'] as const;

  test('an approved teacher sees their class, the assignment tiles, grading, then the sidebar', () => {
    expect(getTour('dashboard').steps.map((step) => step.target)).toEqual([
      'dashboard-classes',
      'dashboard-assignments',
      'dashboard-grading',
      'app-nav',
    ]);
    expect(getTour('dashboard').steps[1].body).toContain('click the + sign');
    expect(getTour('dashboard').steps[0].target).toBe('dashboard-classes');
  });

  test('a teacher waiting for approval sees their class, the tiles, the approval banner, then the sidebar', () => {
    expect(getTour('waiting-preview').steps.map((step) => step.target)).toEqual([
      'dashboard-classes',
      'dashboard-assignments',
      'teaching-access-banner',
      'app-nav',
    ]);
  });

  test('the assignment step explains the tile and quick create for each state', () => {
    const approved = getTour('dashboard').steps[1].body;
    expect(approved).toMatch(/tile/i);
    expect(approved).toContain('+ sign');
    const waiting = getTour('waiting-preview').steps[1].body;
    expect(waiting).toMatch(/tile/i);
    expect(waiting).toMatch(/approv/i);
  });

  test('copy is short, plain, and has no em dashes, all-caps eyebrows, or video', () => {
    for (const id of firstTours) {
      const tour = getTour(id);
      expect(tour.steps.length).toBeLessThanOrEqual(4);
      const texts = [
        tour.welcome.title,
        tour.welcome.body,
        ...tour.steps.flatMap((step) => [step.title, step.body]),
      ];
      for (const text of texts) {
        expect(text).not.toContain('\u2014');
        expect(text).not.toMatch(/\b[A-Z]{2,}\b/);
        expect(text).not.toMatch(/video|clip|watch/i);
      }
      for (const step of tour.steps) {
        expect(step.title.split(' ').length).toBeLessThanOrEqual(4);
        expect(step.body.length).toBeLessThanOrEqual(170);
      }
    }
  });

  test('no tour copy uses an em dash', () => {
    for (const id of TOUR_IDS) {
      const tour = getTour(id);
      for (const text of [
        tour.welcome.title,
        tour.welcome.body,
        ...tour.steps.flatMap((step) => [step.title, step.body]),
      ]) {
        expect(text).not.toContain('\u2014');
      }
    }
  });
});

describe('teachers waiting for approval', () => {
  const waiting = { waitingForApproval: true };

  test('their dashboard shows the waiting tour, the only tour they can save', () => {
    expect(tourForPage('/app', null, waiting)?.id).toBe('waiting-preview');
    expect(tourForPage('/app/', null, waiting)?.id).toBe('waiting-preview');
    expect(tourForPage('/app/free-tier/preview', null, waiting)?.id).toBe(
      'waiting-preview'
    );
  });

  test('other pages show no tour until approval', () => {
    for (const path of [
      '/app/my-classes',
      '/app/my-classes/cls_123',
      '/app/assignments',
      '/app/documents',
      '/app/lesson-planner',
      '/app/organization',
      '/app/free-tier/pending',
    ]) {
      expect(tourForPage(path, null, waiting)).toBeNull();
    }
    expect(
      tourForPage('/app/assignment-types/at_123', 'class_starter', waiting)
    ).toBeNull();
  });

  test('approved teachers get the full dashboard tour on the same page', () => {
    expect(tourForPage('/app', null, { audience: 'student' })?.id).toBe(
      'student-home'
    );
    expect(
      tourForPage('/app/documents/doc-1', null, { audience: 'student' })?.id
    ).toBe('student-document');
    expect(
      tourForPage('/app/my-classes', null, { audience: 'student' })
    ).toBeNull();
    expect(tourForPage('/app', null)?.id).toBe('dashboard');
    expect(tourForPage('/app', null, { waitingForApproval: false })?.id).toBe(
      'dashboard'
    );
  });
});

test('the old preview URL still maps to the waiting tour', () => {
  expect(tourForPathname('/app/free-tier/preview')?.id).toBe('waiting-preview');
  expect(tourForPathname('/app/free-tier/pending')).toBeNull();
  expect(tourForPathname('/app/free-tier/onboarding')).toBeNull();
});

describe('grading assistant tour', () => {
  test('a teacher grading a submission gets the grading tour', () => {
    expect(tourForPage('/app/submissions/sub_1', null)?.id).toBe('grading-assistant');
    expect(tourForPage('/app/submissions/sub_1/', null)?.id).toBe('grading-assistant');
  });

  test('a student viewing their own submission gets no tour', () => {
    expect(
      tourForPage('/app/submissions/sub_1', null, { audience: 'student' })
    ).toBeNull();
  });

  test('a teacher waiting for approval gets no grading tour', () => {
    expect(
      tourForPage('/app/submissions/sub_1', null, { waitingForApproval: true })
    ).toBeNull();
  });

  test('walks the Grading Assistant, the grade, the comments, then Save', () => {
    expect(getTour('grading-assistant').steps.map((step) => step.target)).toEqual([
      'grading-assistant',
      'grading-total-points',
      'grading-overall-feedback',
      'grading-rubric',
      'grading-essay',
      'grading-actions',
    ]);
  });

  test('copy is short and plain', () => {
    const tour = getTour('grading-assistant');
    for (const step of tour.steps) {
      expect(step.title.split(' ').length).toBeLessThanOrEqual(4);
      expect(step.body.length).toBeLessThanOrEqual(170);
    }
  });
});

describe('Reporter tour', () => {
  test('runs on the Reporter page only', () => {
    expect(tourForPathname('/app/reporter')?.id).toBe('reporter');
    expect(tourForPathname('/app/reporter/')?.id).toBe('reporter');
    expect(tourForPathname('/app/reporter/how-it-works')).toBeNull();
  });

  test('says reports come from graded work and get more detailed with more grading', () => {
    const tour = getTour('reporter');
    expect(tour.welcome.body).toContain('graded assignments');
    expect(tour.welcome.body).toContain('the more you grade, the more detailed');
  });

  test('gives practical uses: parent meetings, the principal, and marking periods', () => {
    const text = getTour('reporter').steps.map((step) => step.body).join(' ');
    expect(text).toContain('parent meeting');
    expect(text).toContain('principal');
    expect(text).toContain('marking period');
  });

  test('copy is short and plain', () => {
    const tour = getTour('reporter');
    expect(tour.steps.length).toBeLessThanOrEqual(4);
    for (const step of tour.steps) {
      expect(step.title.split(' ').length).toBeLessThanOrEqual(4);
      expect(step.body.length).toBeLessThanOrEqual(170);
      expect(step.body).not.toMatch(/\b[A-Z]{2,}\b/);
    }
  });
});

describe('school teachers (main site)', () => {
  const school = { audience: 'school-teacher' as const };

  test('get the same page tours as free classroom teachers', () => {
    for (const path of [
      '/app',
      '/app/my-classes',
      '/app/my-classes/cls_1',
      '/app/assignments',
      '/app/assignments/a1',
      '/app/documents',
      '/app/documents/doc_1',
      '/app/writing-lessons',
      '/app/teacher-trainings',
      '/app/lesson-planner',
      '/app/reporter',
      '/app/organization',
      '/app/submissions/s1',
    ]) {
      expect(tourForPage(path, null, school)?.id).toBe(
        tourForPage(path, null)?.id
      );
    }
    expect(
      tourForPage('/app/assignment-types/at_1', 'class_starter', school)?.id
    ).toBe('type-class-starter');
  });

  test('never get the waiting-for-approval tour', () => {
    expect(
      tourForPage('/app', null, { ...school, waitingForApproval: true })?.id
    ).toBe('dashboard');
  });

  test('never read about a free classroom or its limits', () => {
    for (const path of [
      '/app',
      '/app/my-classes',
      '/app/assignments',
      '/app/lesson-planner',
      '/app/organization',
    ]) {
      const tour = tourForPage(path, null, school)!;
      const copy = [
        tour.welcome.title,
        tour.welcome.body,
        ...tour.steps.flatMap((step) => [step.title, step.body]),
      ].join(' ');
      expect(copy).not.toMatch(/free classroom|one class|limited number/i);
    }
  });

  test('the class page points at the class code, not the free join card', () => {
    const tour = tourForPage('/app/my-classes/cls_1', null, school)!;
    expect(tour.steps.map((step) => step.target)).toContain('class-code');
    expect(tour.steps.map((step) => step.target)).not.toContain('class-join-link');
  });

  test('free classroom copy is unchanged', () => {
    expect(tourForPage('/app/my-classes', null)?.welcome.body).toContain(
      'Your free classroom comes with one class'
    );
  });
});

describe('guidedToursAvailable for school teachers', () => {
  test('school teachers need the school teacher tours flag, not the free tier', () => {
    for (const plan of ['SCHOOL', 'CLASSROOM_LICENSE', 'FOUNDING_FACULTY', null]) {
      expect(
        guidedToursAvailable({
          freeTierEnabled: false,
          schoolTeacherToursEnabled: true,
          role: 'TEACHER',
          plan,
        })
      ).toBe(true);
      expect(
        guidedToursAvailable({
          freeTierEnabled: true,
          schoolTeacherToursEnabled: false,
          role: 'TEACHER',
          plan,
        })
      ).toBe(false);
    }
  });

  test('school students and admins still get no tours', () => {
    for (const role of ['STUDENT', 'ADMIN']) {
      expect(
        guidedToursAvailable({
          freeTierEnabled: true,
          schoolTeacherToursEnabled: true,
          role,
          plan: 'SCHOOL',
        })
      ).toBe(false);
    }
  });

  test('the school flag does not change free classrooms', () => {
    expect(
      guidedToursAvailable({
        freeTierEnabled: false,
        schoolTeacherToursEnabled: true,
        role: 'TEACHER',
        plan: 'FREE_CLASSROOM',
      })
    ).toBe(false);
  });
});
