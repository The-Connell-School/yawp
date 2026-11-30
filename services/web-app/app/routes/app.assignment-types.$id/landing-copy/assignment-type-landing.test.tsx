import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it } from 'bun:test';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import type { LandingPageKey } from './content';

const { LandingDescription, LandingSections, RichText } = await import(
  './assignment-type-landing'
);
const { LANDING_PAGES } = await import('./content');

let activeRoot: Root | null = null;
let container: HTMLDivElement | null = null;

function render(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<MemoryRouter>{element}</MemoryRouter>);
  });
  activeRoot = root;
  return container;
}

afterEach(() => {
  if (activeRoot) {
    act(() => activeRoot?.unmount());
    activeRoot = null;
  }
  container?.remove();
  container = null;
});

const headings = (root: HTMLElement) =>
  [...root.querySelectorAll('h2')].map((h) => h.textContent);

/**
 * The Show/Hide button for a boxed section, found by the section's heading
 * (its accessible name is "Show <heading>" or "Hide <heading>").
 */
const toggle = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => {
    const label = b.getAttribute('aria-label');
    return label === `Show ${name}` || label === `Hide ${name}`;
  });

function open(button: HTMLButtonElement | undefined) {
  if (!button) throw new Error('no such drop-down');
  act(() => button.click());
}

const THESIS_MODULES = [
  { id: 'm0', title: 'Welcome to Yawp! ' },
  { id: 'm1', title: 'Pre-writing' },
  { id: 'm2', title: 'Thesis Statement' },
  { id: 'm3', title: 'Introduction Paragraph' },
];

describe('RichText', () => {
  it('renders **bold** and *italic* runs and leaves the rest as text', () => {
    const root = render(
      <p>
        <RichText text="**Tutor on or off?** You choose. Think...*before you write.*" />
      </p>
    );
    expect(root.querySelector('strong')?.textContent).toBe('Tutor on or off?');
    expect(root.querySelector('em')?.textContent).toBe('before you write.');
    expect(root.textContent).toBe(
      'Tutor on or off? You choose. Think...before you write.'
    );
  });
});

describe('LandingDescription', () => {
  it('always shows the whole description: never collapsed or cut short (Brian)', () => {
    for (const page of Object.values(LANDING_PAGES)) {
      const root = render(<LandingDescription page={page} />);
      expect({ page: page.key, paragraphs: root.querySelectorAll('p').length }).toEqual({
        page: page.key,
        paragraphs: page.description.length,
      });
      expect(root.querySelector('button')).toBeNull();
      expect(root.textContent).not.toContain('Read more');
      act(() => activeRoot?.unmount());
      activeRoot = null;
    }
    const root = render(<LandingDescription page={LANDING_PAGES.prewriting} />);
    expect(root.querySelector('p strong')?.textContent).toBe(
      'Step one of the Thesis-driven Essay writing process.'
    );
    expect(root.textContent).toContain('big, hot, rambling mess');
    expect(root.querySelector('h2')).toBeNull();
  });
});

describe("Brian's Nov 3 round 2", () => {
  const buttonByLabel = (root: HTMLElement, label: string) =>
    root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ?? undefined;

  it('How to Teach It opens expanded, and a teacher can collapse it to a two-line preview', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['thesis-driven-essay']} modules={[]} />
    );
    const box = root.querySelector('[data-testid="how-to-teach-spotlight"]')!;
    const hide = buttonByLabel(root, 'Hide How to Teach It');
    expect(hide?.getAttribute('aria-expanded')).toBe('true');
    expect(hide?.textContent).toBe('Hide');
    expect(box.querySelector('[data-testid="thesis-essay-course"]')).not.toBeNull();

    open(hide);
    const show = buttonByLabel(root, 'Show How to Teach It');
    expect(show?.getAttribute('aria-expanded')).toBe('false');
    expect(show?.textContent).toBe('Show');
    // Collapsed: the heading and a two-line preview of the paragraph stay.
    expect(box.querySelector('h2')?.textContent).toBe('How to Teach It');
    const preview = box.querySelector('[data-testid="how-to-teach-preview"]')!;
    expect(preview.className).toContain('line-clamp-2');
    expect(preview.textContent).toContain('The Yawp! process is what we wish');
    expect(box.querySelector('[data-testid="thesis-essay-course"]')).toBeNull();
    expect(box.textContent).not.toContain('Teach these steps in order!');

    open(show);
    expect(buttonByLabel(root, 'Hide How to Teach It')?.getAttribute('aria-expanded')).toBe('true');
    expect(box.querySelector('[data-testid="thesis-essay-course"]')).not.toBeNull();
  });

  it('every How to Teach It box can collapse, the step lists included', () => {
    for (const key of ['five-paragraph-essay', 'cer-paragraph', 'act-writing'] as const) {
      const root = render(<LandingSections page={LANDING_PAGES[key]} modules={THESIS_MODULES} />);
      open(buttonByLabel(root, 'Hide How to Teach It'));
      expect(root.querySelectorAll('[data-testid="how-to-teach-step"]')).toHaveLength(0);
      act(() => activeRoot?.unmount());
      activeRoot = null;
    }
  });

  it('an opened section shows its text in the same kind of box as How to Teach It', () => {
    const root = render(<LandingSections page={LANDING_PAGES['class-starter']} modules={[]} />);
    expect(root.textContent).not.toContain('Tutor on or off?');
    open(toggle(root, 'How it works'));
    const box = root.querySelector('[data-testid="landing-section-how-it-works"]')!;
    expect(box.textContent).toContain('Tutor on or off?');
    const classes = box.className.split(/\s+/);
    expect(classes).toContain('hover:-translate-y-0.5');
    expect(classes).toContain('rounded-2xl');
    expect(classes.some((c) => c.startsWith('bg-['))).toBe(true);
  });

  it('text on the cream page is dark; box copy uses a readable gray in light mode and keeps dark mode', () => {
    const tone = (el: Element | null) => {
      const classes = el?.className.split(/\s+/) ?? [];
      return classes.includes('text-foreground')
        ? 'dark'
        : classes.includes('text-[#4A4A4A]') && classes.includes('dark:text-muted-foreground')
          ? 'readable-gray'
          : 'other';
    };
    // The description, beside the image.
    const desc = render(<LandingDescription page={LANDING_PAGES.prewriting} />);
    for (const p of desc.querySelectorAll('p')) expect(tone(p)).toBe('dark');
    act(() => activeRoot?.unmount());
    activeRoot = null;

    // Daily Pages: the Prompt Library intro sits on the page.
    const daily = render(<LandingSections page={LANDING_PAGES['daily-pages']} modules={[]} />);
    const library = daily.querySelector('[data-testid="landing-section-prompt-library"]')!;
    const libraryParagraphs = [...library.querySelectorAll('p')];
    expect(libraryParagraphs.length).toBe(1);
    for (const p of libraryParagraphs) expect(tone(p)).toBe('dark');
    act(() => activeRoot?.unmount());
    activeRoot = null;

    // Inside an opened box, the text stays as it is in How to Teach It.
    const root = render(<LandingSections page={LANDING_PAGES.prewriting} modules={[]} />);
    open(toggle(root, 'How it works'));
    const panel = root.querySelectorAll('[data-testid="landing-section-how-it-works"] p');
    expect(panel.length).toBe(4);
    for (const p of panel) expect(tone(p)).toBe('readable-gray');
    act(() => activeRoot?.unmount());
    activeRoot = null;

    const tde = render(
      <LandingSections page={LANDING_PAGES['thesis-driven-essay']} modules={[]} />
    );
    const paragraph = tde.querySelector('[data-testid="how-to-teach-spotlight"] p');
    expect(tone(paragraph)).toBe('readable-gray');
  });
});

describe('How to Teach It spotlight', () => {
  it('sets How to Teach It off in a lighter box that rises on hover, like the Units boxes', () => {
    for (const key of [
      'thesis-driven-essay',
      'five-paragraph-essay',
      'cer-paragraph',
      'act-writing',
    ] as const) {
      const root = render(
        <LandingSections page={LANDING_PAGES[key]} modules={THESIS_MODULES} />
      );
      const box = root.querySelector('[data-testid="how-to-teach-spotlight"]')!;
      expect({ key, boxed: !!box }).toEqual({ key, boxed: true });
      // The heading, the copy and the lessons are all inside the box.
      expect(box.querySelector('h2')?.textContent).toBe('How to Teach It');
      const lead =
        key === 'five-paragraph-essay'
          ? 'Most English teachers'
          : key === 'cer-paragraph'
            ? 'Whatever your school calls'
            : 'Teach the';
      expect(box.textContent).toContain(lead);
      const classes = box.className.split(/\s+/);
      expect(classes).toContain('hover:-translate-y-0.5');
      // Keyboard focus lifts it too, but a mouse click on Hide/Show does not
      // leave it raised.
      expect(classes).toContain('has-[:focus-visible]:-translate-y-0.5');
      expect(classes.some((c) => c.startsWith('focus-within:'))).toBe(false);
      expect(classes).toContain('motion-reduce:hover:translate-y-0');
      expect(classes.some((c) => c.startsWith('hover:shadow-'))).toBe(true);
      act(() => activeRoot?.unmount());
      activeRoot = null;
    }
  });

  it('puts the course inside the box without a second border around it', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['thesis-driven-essay']} modules={[]} />
    );
    const box = root.querySelector('[data-testid="how-to-teach-spotlight"]')!;
    const course = box.querySelector('[data-testid="thesis-essay-course"]')!;
    expect(course).not.toBeNull();
    expect(course.className).not.toContain('shadow');
    expect(course.className.split(/\s+/)).not.toContain('border');
  });

  it('boxes How to Teach It once, and every other drop-down in a box of its own', () => {
    for (const page of Object.values(LANDING_PAGES)) {
      const root = render(<LandingSections page={page} modules={THESIS_MODULES} />);
      const boxed = root.querySelectorAll('[data-testid="how-to-teach-spotlight"]').length;
      const hasHowToTeach = page.sections.some((s) => s.id === 'how-to-teach-it');
      expect({ page: page.key, boxed }).toEqual({ page: page.key, boxed: hasHowToTeach ? 1 : 0 });
      act(() => activeRoot?.unmount());
      activeRoot = null;
    }
  });
});

describe('Section consistency (Kevin and Brian, Nov 11: the Thesis Statement page is the model)', () => {
  const STEP_PAGES: LandingPageKey[] = ['class-starter', 'prewriting', 'thesis-statement'];

  it.each(STEP_PAGES)(
    '%s: every section is a box with its heading inside, How to Teach It open and the rest closed',
    (key) => {
      const page = LANDING_PAGES[key];
      const root = render(<LandingSections page={page} modules={[]} />);
      const landing = root.querySelector('[data-testid="assignment-type-landing"]')!;
      for (const section of page.sections) {
        const box =
          section.id === 'how-to-teach-it'
            ? root.querySelector('[data-testid="how-to-teach-spotlight"]')
            : root.querySelector(`[data-testid="landing-section-${section.id}"]`);
        expect({ key, section: section.id, boxed: !!box }).toEqual({
          key,
          section: section.id,
          boxed: true,
        });
        const classes = box!.className.split(/\s+/);
        expect(classes).toContain('rounded-2xl');
        expect(classes).toContain('hover:-translate-y-0.5');
        // The heading is inside the box, not above it.
        expect(box!.querySelector('h2')?.textContent).toBe(section.heading);
        const button = toggle(root, section.heading)!;
        expect(box!.contains(button)).toBe(true);
        expect(button.getAttribute('aria-expanded')).toBe(
          section.id === 'how-to-teach-it' ? 'true' : 'false'
        );
      }
      // No loose paragraphs: every bit of copy sits inside a box.
      const loose = [...landing.querySelectorAll('p')].filter(
        (p) => !p.closest('[data-testid="how-to-teach-spotlight"], [data-landing-box]')
      );
      expect(loose).toHaveLength(0);
      // A closed box shows its heading only.
      const closed = page.sections.filter((s) => s.id !== 'how-to-teach-it');
      for (const section of closed) {
        const box = root.querySelector(`[data-testid="landing-section-${section.id}"]`)!;
        expect(box.querySelectorAll('p, ul')).toHaveLength(0);
      }
      // Opened, each shows its copy, and Hide closes it again.
      for (const section of closed) {
        open(toggle(root, section.heading));
        const box = root.querySelector(`[data-testid="landing-section-${section.id}"]`)!;
        expect(box.querySelectorAll('p, ul').length).toBeGreaterThan(0);
        expect(toggle(root, section.heading)?.getAttribute('aria-label')).toBe(
          `Hide ${section.heading}`
        );
      }
      open(toggle(root, closed[0]!.heading));
      expect(toggle(root, closed[0]!.heading)?.getAttribute('aria-expanded')).toBe('false');
    }
  );

  it('Pre-Writing reads When to use it, How it works, then the Yawp! philosophy box', () => {
    const root = render(<LandingSections page={LANDING_PAGES.prewriting} modules={[]} />);
    expect(headings(root)).toEqual([
      'How to Teach It',
      'When to use it',
      'How it works',
      'Yawp! philosophy on essay prompts',
    ]);
    expect(root.textContent).not.toContain('Have your own prompt');
    open(toggle(root, 'Yawp! philosophy on essay prompts'));
    const box = root.querySelector('[data-testid="landing-section-philosophy"]')!;
    expect(box.textContent).toContain('students write their best essays');
    expect(box.textContent).not.toContain('Note:');
  });

  it.each([
    ['prewriting', 2],
    ['thesis-statement', 3],
  ] as const)('%s: "Watch the short tutorial video" opens that lesson’s tutorial', (key, n) => {
    const href = `/app/assignment-types/t1/tutorial/${n}`;
    const root = render(
      <LandingSections page={LANDING_PAGES[key]} modules={[]} lessonVideos={{ [n]: href }} />
    );
    open(toggle(root, 'How it works'));
    const box = root.querySelector('[data-testid="landing-section-how-it-works"]')!;
    const link = [...box.querySelectorAll('a')].find(
      (a) => a.textContent === 'Watch the short tutorial video'
    );
    expect(link?.getAttribute('href')).toBe(href);
    expect(link?.closest('p')?.textContent).toContain(
      'First time teaching it? Watch the short tutorial video before class.'
    );
    act(() => activeRoot?.unmount());
    activeRoot = null;

    // A teacher who cannot open the tutorial reads the same words, unlinked.
    const plain = render(<LandingSections page={LANDING_PAGES[key]} modules={[]} />);
    open(toggle(plain, 'How it works'));
    const unlinked = plain.querySelector('[data-testid="landing-section-how-it-works"]')!;
    expect(unlinked.textContent).toContain('Watch the short tutorial video before class.');
    expect(unlinked.querySelectorAll('a')).toHaveLength(0);
  });

  it('The Thesis-Driven Essay has the Yawp! philosophy in its own box after How to Teach It, closed', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['thesis-driven-essay']} modules={[]} />
    );
    // Its own box, after How to Teach It, and no longer under a lesson's row.
    const boxes = [...root.querySelectorAll('[data-landing-box]')].map((box) =>
      box.getAttribute('data-testid')
    );
    expect(boxes).toEqual(['how-to-teach-spotlight', 'landing-section-philosophy']);
    expect(
      root.querySelector('[data-testid="course-lesson"] [data-testid="landing-section-philosophy"]')
    ).toBeNull();
    const box = root.querySelector('[data-testid="landing-section-philosophy"]')!;
    expect(box.querySelector('h2')?.textContent).toBe('Yawp! philosophy on essay prompts');
    const button = toggle(root, 'Yawp! philosophy on essay prompts')!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(box.textContent).not.toContain('75 essays');
    open(button);
    expect(box.textContent).toContain('75 essays with 75 different angles');
    expect(box.textContent).not.toContain('Note:');
    // Nothing loose between the boxes and the library.
    expect(root.querySelector('[data-testid="landing-section-prompt-library"]')).toBeNull();
    expect(root.textContent).not.toContain('Have your own prompt?');
  });
});

describe('LandingSections', () => {
  it("lays out Exit Ticket's sections with Brian's headings, closed until a teacher opens one", () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['exit-ticket']} modules={[]} />
    );
    expect(headings(root)).toEqual([
      'How it works',
      'What makes a good exit ticket',
    ]);
    // Closed by default: the heading shows, the wall of text does not.
    const how = toggle(root, 'How it works');
    expect(how?.getAttribute('aria-expanded')).toBe('false');
    expect(root.textContent).not.toContain('Tutor off or on?');

    open(how);
    expect(how?.getAttribute('aria-expanded')).toBe('true');
    const leads = [...root.querySelectorAll('strong')].map((s) => s.textContent);
    expect(leads).toContain('Tutor off or on?');
    expect(leads).toContain('Grading is optional.');
    expect(leads).toContain('New');

    open(toggle(root, 'What makes a good exit ticket'));
    expect(root.querySelectorAll('ul > li')).toHaveLength(5);
    expect(root.textContent).not.toContain('Modules');
  });

  it('collapses How it works, When to use it, and the what-makes-a-good-one lists, on every page', () => {
    const collapsible = new Set([
      'How it works',
      'When to use it',
      'What makes a good exit ticket',
      'What makes a strong thesis',
      'Yawp! philosophy on essay prompts',
    ]);
    for (const page of Object.values(LANDING_PAGES)) {
      const root = render(<LandingSections page={page} modules={THESIS_MODULES} />);
      for (const section of page.sections) {
        if (section.id === 'how-to-teach-it' || section.id === 'prompt-library') continue;
        const button = toggle(root, section.heading);
        expect({ page: page.key, section: section.id, dropDown: !!button }).toEqual({
          page: page.key,
          section: section.id,
          dropDown: collapsible.has(section.heading),
        });
        if (button) expect(button.getAttribute('aria-expanded')).toBe('false');
      }
      act(() => activeRoot?.unmount());
      activeRoot = null;
    }
  });

  it('keeps How to Teach It and the Prompt Library intro open', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['thesis-driven-essay']} modules={[]} />
    );
    expect(toggle(root, 'How to Teach It')?.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('[data-testid="thesis-essay-course"]')).not.toBeNull();
    act(() => activeRoot?.unmount());
    activeRoot = null;
    const daily = render(<LandingSections page={LANDING_PAGES['daily-pages']} modules={[]} />);
    expect(toggle(daily, 'Prompt Library')).toBeUndefined();
    expect(daily.textContent).toContain('Need a prompt? Browse the library');
  });

  it('labels the Prompt Library intro for screen readers only, since the library below carries the visible label', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['daily-pages']} modules={[]} />
    );
    const libraryHeading = [...root.querySelectorAll('h2')].find(
      (h) => h.textContent === 'Prompt Library'
    );
    expect(libraryHeading?.className).toContain('sr-only');
    expect(root.textContent).toContain('Need a prompt? Browse the library');
  });

  it("shows the Thesis-Driven Essay course under How to Teach It, as in Brian's mock-up", () => {
    const root = render(
      <LandingSections
        page={LANDING_PAGES['thesis-driven-essay']}
        modules={THESIS_MODULES}
      />
    );
    expect(headings(root)[0]).toBe('How to Teach It');
    expect(root.textContent).toContain(
      'Teach these steps in order! (Did we mention that?)'
    );
    const card = root.querySelector('[data-testid="thesis-essay-course"]')!;
    expect(card.querySelector('h3')?.textContent).toBe(
      'The Thesis-Driven Essay course'
    );
    const rows = [...card.querySelectorAll('[data-testid="course-lesson"]')];
    expect(rows.map((row) => row.querySelector('[data-lesson-title]')?.textContent)).toEqual([
      'Introduce students to Yawp!',
      'Pre-writing',
      'Developing a thesis statement',
      'Introduction paragraph',
      'Body paragraphs',
      'The conclusion',
      'Titling your essay',
      'Review my essay',
    ]);
    // The course replaces the module rows; it does not repeat them.
    expect(root.querySelectorAll('[data-testid="how-to-teach-step"]')).toHaveLength(0);
  });

  it('downloads a slide deck, and watches the tutorial where the teacher can open the course (Brian, Nov 6)', () => {
    const root = render(
      <LandingSections
        page={LANDING_PAGES['thesis-driven-essay']}
        modules={[]}
        lessonVideos={{ 2: '/app/teacher-trainings/c1/modules/m7', 5: '/app/teacher-trainings/c1/modules/m10' }}
      />
    );
    const rows = [...root.querySelectorAll('[data-testid="course-lesson"]')];
    const prewriting = rows[1]!;
    const slides = [...prewriting.querySelectorAll('a')].find((a) => a.textContent === 'Slide deck')!;
    expect(slides.getAttribute('href')).toBe('/courses/thesis-driven-essay/02-pre-writing.pptx');
    expect(slides.getAttribute('download')).toBe('Pre-Writing.pptx');
    expect(slides.getAttribute('aria-label')).toBe('Pre-writing: slide deck (PowerPoint)');
    const video = [...prewriting.querySelectorAll('a')].find((a) => a.textContent === 'Watch tutorial')!;
    expect(video.getAttribute('href')).toBe('/app/teacher-trainings/c1/modules/m7');
    expect(video.getAttribute('aria-label')).toBe('Pre-writing: tutorial video');
    // No lesson plan link of any kind: not the PDF, not the planner.
    expect([...root.querySelectorAll('a')].filter((a) => /lesson plan/i.test(a.textContent ?? ''))).toHaveLength(0);
    const pdfs = [...root.querySelectorAll('a[href$=".pdf"]')].map((a) => a.getAttribute('href'));
    expect(pdfs.filter((href) => href?.includes('lesson-plan'))).toEqual([]);
    expect(root.querySelectorAll('a[href^="/app/lesson-planner/yawp/"]')).toHaveLength(0);

    // The first lesson hands out the rubric and a sample essay, as PDFs,
    // under its deck (Michael, Nov 16).
    const intro = rows[0]!;
    expect([...intro.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Slide deck',
      'Rubric',
      'Sample essay',
    ]);
    const rubric = [...intro.querySelectorAll('a')].find((a) => a.textContent === 'Rubric')!;
    expect(rubric.getAttribute('href')).toBe('/courses/thesis-driven-essay/01-thesis-driven-essay-rubric.pdf');
    expect(rubric.getAttribute('download')).toBe('Yawp! Thesis-Driven Essay Rubric.pdf');
    expect(rubric.getAttribute('aria-label')).toBe('Introduce students to Yawp!: rubric (PDF)');
    const sample = [...intro.querySelectorAll('a')].find((a) => a.textContent === 'Sample essay')!;
    expect(sample.getAttribute('href')).toBe('/courses/thesis-driven-essay/01-sample-essay-bored-in-the-usa.pdf');
    expect(sample.getAttribute('download')).toBe('Sample Essay - Bored in the USA.pdf');
    expect(sample.getAttribute('aria-label')).toBe('Introduce students to Yawp!: sample essay (PDF)');
    // Handouts sit in the deck column, under the deck, so the videos still line up.
    expect(
      [...intro.querySelector('[data-course-column="slide-deck"]')!.querySelectorAll('a')].map((a) => a.textContent)
    ).toEqual(['Slide deck', 'Rubric', 'Sample essay']);

    // Body paragraphs has both of its decks, and its video.
    expect([...rows[4]!.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Slide deck',
      'Supporting quotes',
      'Watch tutorial',
    ]);
    // A lesson with no video module has the deck only; Review my essay has nothing.
    expect([...rows[6]!.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Slide deck']);
    expect(rows[7]!.querySelectorAll('a')).toHaveLength(0);
  });

  it('shows no video links at all when the teacher cannot open the course', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['thesis-driven-essay']} modules={[]} />
    );
    expect([...root.querySelectorAll('a')].map((a) => a.textContent)).not.toContain('Watch tutorial');
    expect(root.querySelectorAll('[data-course-column="slide-deck"] a').length).toBeGreaterThanOrEqual(7);
  });

  it('lines the links up in the same two columns on every row', () => {
    const root = render(
      <LandingSections
        page={LANDING_PAGES['thesis-driven-essay']}
        modules={[]}
        lessonVideos={{ 5: '/app/teacher-trainings/c1/modules/m10' }}
      />
    );
    const rows = [...root.querySelectorAll('[data-testid="course-lesson"]')];
    for (const row of rows) {
      // Every row has both columns, empty or not, so links never shift.
      expect(row.querySelectorAll('[data-course-column="slide-deck"]')).toHaveLength(1);
      expect(row.querySelectorAll('[data-course-column="tutorial"]')).toHaveLength(1);
    }
    const column = (row: Element, name: string) =>
      [...row.querySelector(`[data-course-column="${name}"]`)!.querySelectorAll('a')].map(
        (a) => a.textContent
      );
    // Body paragraphs' second deck sits under its first, in the deck column.
    expect(column(rows[4]!, 'slide-deck')).toEqual(['Slide deck', 'Supporting quotes']);
    expect(column(rows[4]!, 'tutorial')).toEqual(['Watch tutorial']);
    // Titling has no video module here, so its tutorial column is empty.
    expect(column(rows[6]!, 'slide-deck')).toEqual(['Slide deck']);
    expect(column(rows[6]!, 'tutorial')).toEqual([]);
  });

  it('lists the 5-Paragraph Essay steps from its modules', () => {
    const root = render(
      <LandingSections
        page={LANDING_PAGES['five-paragraph-essay']}
        modules={THESIS_MODULES}
      />
    );
    const rows = root.querySelectorAll('[data-testid="how-to-teach-step"]');
    expect(rows).toHaveLength(4);
    // The only link is the grading rubric (Brian, Nov 25).
    expect([...root.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Grading rubric']);
  });

  it('renders no steps when a multi-step page somehow has no modules', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['five-paragraph-essay']} modules={[]} />
    );
    expect(root.querySelectorAll('[data-testid="how-to-teach-step"]')).toHaveLength(0);
    expect(root.textContent).not.toContain('Teach these steps in order.');
  });
});

describe('The step pages’ own lesson row (Kevin, Nov 5; Brian, Nov 6: deck and video)', () => {
  const links = (row: Element) =>
    [...row.querySelectorAll('a')].map((a) => ({ text: a.textContent, href: a.getAttribute('href'), label: a.getAttribute('aria-label') }));

  it.each([
    ['prewriting', 'Pre-writing', 2, '02-pre-writing.pptx'],
    ['thesis-statement', 'Developing a thesis statement', 3, '03-develop-your-thesis-statement.pptx'],
  ] as const)('%s shows How to Teach It first, with its one lesson row', (key, title, number, deck) => {
    const videos = { [number]: `/app/teacher-trainings/c1/modules/m${number}` };
    const root = render(<LandingSections page={LANDING_PAGES[key]} modules={[]} lessonVideos={videos} />);
    expect(headings(root)[0]).toBe('How to Teach It');
    const box = root.querySelector('[data-testid="how-to-teach-spotlight"]')!;
    expect(box.textContent).toContain('watch the short tutorial video before you teach it');
    const rows = [...box.querySelectorAll('[data-testid="yawp-lesson"] [data-testid="course-lesson"]')];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.querySelector('[data-lesson-title]')?.textContent).toBe(title);
    expect(links(rows[0]!)).toEqual([
      { text: 'Slide deck', href: `/courses/thesis-driven-essay/${deck}`, label: `${title}: slide deck (PowerPoint)` },
      { text: 'Watch tutorial', href: `/app/teacher-trainings/c1/modules/m${number}`, label: `${title}: tutorial video` },
    ]);
    // Brian's sections are still there, after it.
    expect(toggle(root, 'How it works')).toBeDefined();
    expect(toggle(root, 'When to use it')).toBeDefined();
    act(() => activeRoot?.unmount());
    activeRoot = null;

    // Without the course: the deck alone.
    const alone = render(<LandingSections page={LANDING_PAGES[key]} modules={[]} />);
    const row = alone.querySelector('[data-testid="yawp-lesson"] [data-testid="course-lesson"]')!;
    expect(links(row).map((a) => a.text)).toEqual(['Slide deck']);
  });

  it('How to Teach It on a step page collapses to its lead like the course does', () => {
    const root = render(<LandingSections page={LANDING_PAGES.prewriting} modules={[]} />);
    const hide = root.querySelector<HTMLButtonElement>('button[aria-label="Hide How to Teach It"]')!;
    open(hide);
    expect(root.querySelector('[data-testid="yawp-lesson"]')).toBeNull();
    expect(root.querySelector('[data-testid="how-to-teach-preview"]')?.textContent).toContain(
      'the first step of any major essay assignment'
    );
  });
});

describe('5-Paragraph Essay How to Teach It (Brian, Nov 17)', () => {
  const FIVE_MODULES = [
    { id: 'f1', title: 'Pre-Writing' },
    { id: 'f2', title: 'Thesis Statement' },
    { id: 'f3', title: 'Body Paragraph 1' },
    { id: 'f4', title: 'Peer Review' },
  ];
  const box = (root: HTMLElement) =>
    root.querySelector('[data-testid="how-to-teach-spotlight"]')!;

  it('opens with the note and does not mention the Lesson Planner', () => {
    const root = render(
      <LandingSections
        page={LANDING_PAGES['five-paragraph-essay']}
        modules={FIVE_MODULES}
        lessonPlannerHref="/app/lesson-planner"
      />
    );
    const paragraphs = [...box(root).querySelectorAll('p')];
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]!.textContent).toStartWith('Most English teachers already have a way');
    expect(box(root).textContent).not.toMatch(/Lesson Planner/i);
    // The only link is the rubric download.
    expect([...box(root).querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Grading rubric']);
  });

  it('How long follows the note, with "How long." in bold (Brian, Nov 25)', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['five-paragraph-essay']} modules={FIVE_MODULES} />
    );
    const howLong = [...box(root).querySelectorAll('p')][1]!;
    expect(howLong.textContent).toBe(
      'How long. Plan on 5 to 7 class periods if students are writing in class (which we support and recommend!). Most students finish one or two modules a day.'
    );
    expect(howLong.querySelector('strong')!.textContent).toBe('How long.');
  });

  it('the grading rubric downloads as a Word file, with a document icon, right above the modules (Brian, Nov 25)', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['five-paragraph-essay']} modules={FIVE_MODULES} />
    );
    const rubric = box(root).querySelector('a')!;
    expect(rubric.textContent).toBe('Grading rubric');
    expect(rubric.getAttribute('href')).toBe(
      '/courses/five-paragraph-essay/five-paragraph-essay-student-rubric.docx'
    );
    expect(rubric.getAttribute('download')).toBe('Yawp! 5-Paragraph Essay Student Rubric.docx');
    expect(rubric.getAttribute('aria-label')).toBe('Grading rubric (Word)');
    expect(rubric.querySelector('svg')).not.toBeNull();
    // Below How long, above the first module.
    const howLong = [...box(root).querySelectorAll('p')][1]!;
    const firstStep = box(root).querySelector('[data-testid="how-to-teach-step"]')!;
    expect(howLong.compareDocumentPosition(rubric) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rubric.compareDocumentPosition(firstStep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('each step opens its description when a teacher clicks it', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['five-paragraph-essay']} modules={FIVE_MODULES} />
    );
    const rows = [...root.querySelectorAll('[data-testid="how-to-teach-step"]')];
    expect(rows).toHaveLength(4);
    expect(root.textContent).not.toContain('Students write freely on your prompt');

    const button = rows[0]!.querySelector('button')!;
    expect(button.textContent).toContain('Pre-Writing');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(panel.textContent).toStartWith('Students write freely on your prompt');
    // Only the clicked step opened.
    expect(root.textContent).not.toContain('Students write the paragraph for their first point');

    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.textContent).not.toContain('Students write freely on your prompt');
  });

  it('a step with no description stays a plain row', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['five-paragraph-essay']} modules={FIVE_MODULES} />
    );
    const rows = [...root.querySelectorAll('[data-testid="how-to-teach-step"]')];
    expect(rows[3]!.querySelector('button')).toBeNull();
    expect(rows[3]!.textContent).toContain('Peer Review');
  });

  it('ACT Writing steps stay plain rows', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['act-writing']} modules={FIVE_MODULES} />
    );
    const rows = [...root.querySelectorAll('[data-testid="how-to-teach-step"]')];
    expect(rows).toHaveLength(4);
    for (const row of rows) expect(row.querySelector('button')).toBeNull();
  });
});

describe('The CER Paragraph How to Teach It (Brian, Nov 24)', () => {
  const CER_MODULES = [
    { id: 'c1', title: 'Claim' },
    { id: 'c2', title: 'Evidence' },
    { id: 'c3', title: 'Reasoning' },
    { id: 'c4', title: 'Wrap It Up / Clean It Up' },
  ];
  const box = (root: HTMLElement) =>
    root.querySelector('[data-testid="how-to-teach-spotlight"]')!;

  it('opens with his note, then the four modules, and never mentions the Lesson Planner', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['cer-paragraph']} modules={CER_MODULES} />
    );
    const paragraphs = [...box(root).querySelectorAll('p')];
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]!.textContent).toStartWith('Whatever your school calls this paragraph');
    expect(box(root).textContent).not.toMatch(/Lesson Planner/i);
    const rows = [...root.querySelectorAll('[data-testid="how-to-teach-step"]')];
    expect(rows.map((row) => row.querySelector('[data-step-title]')?.textContent)).toEqual([
      'Claim',
      'Evidence',
      'Reasoning',
      'Wrap It Up / Clean It Up',
    ]);
  });

  it('each step opens its description when a teacher clicks it', () => {
    const root = render(
      <LandingSections page={LANDING_PAGES['cer-paragraph']} modules={CER_MODULES} />
    );
    const rows = [...root.querySelectorAll('[data-testid="how-to-teach-step"]')];
    expect(rows).toHaveLength(4);
    expect(root.textContent).not.toContain('Students break down the question');

    const button = rows[0]!.querySelector('button')!;
    expect(button.textContent).toContain('Claim');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(panel.textContent).toStartWith('Students break down the question');
    expect(root.textContent).not.toContain('Students find the one piece of evidence');

    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.textContent).not.toContain('Students break down the question');
  });
});
