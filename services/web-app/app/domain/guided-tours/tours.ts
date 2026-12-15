/**
 * Page tours for free classroom teachers: a welcome card on each page they
 * land on, then a short spotlight walk through what is on it. They stand in
 * for the hands-on orientation a paid school gets. See
 * docs/free-tier/guided-tours.md.
 *
 * A step points at an element by its `data-tour` attribute. A step whose
 * element is not on screen (another tab is open, a phone hides the sidebar) is
 * skipped, so a tour never points at nothing.
 *
 * Shared by the server (to validate a tour id) and the browser (to render the
 * tour), so nothing here may import server code.
 */

export const TOUR_IDS = [
  'waiting-preview',
  'dashboard',
  'my-classes',
  'class',
  'my-assignments',
  'documents',
  'writing-practice',
  'teachers-lounge',
  'lesson-planner',
  'reporter',
  'organization',
  'type-class-starter',
  'type-prewriting',
  'type-thesis-statement',
  'type-exit-ticket',
  'type-five-paragraph-essay',
  'type-claim-evidence-reasoning',
  'document',
  'teacher-assignment',
  'grading-assistant',
  'student-home',
  'student-document',
  /** Turning off automatic welcome cards on every page; manual replay stays on. */
  'auto-welcome-suppressed',
] as const;

export type TourId = (typeof TOUR_IDS)[number];

/** How a teacher left a tour. Completed wins: it is never downgraded. */
export const TOUR_STATUSES = ['completed', 'dismissed'] as const;

export type TourStatus = (typeof TOUR_STATUSES)[number];

export type TourIcon =
  | 'home'
  | 'classes'
  | 'class'
  | 'assignments'
  | 'documents'
  | 'practice'
  | 'lounge'
  | 'planner'
  | 'reporter'
  | 'organization'
  | 'assignment-type'
  | 'document'
  | 'grading';

export type TourCardSide = 'top' | 'right' | 'bottom' | 'left';

export type TourStep = {
  /** Value of the `data-tour` attribute on the element this step points at. */
  target: string;
  /** More elements drawn with the same highlight, when one box is not enough. */
  also?: readonly string[];
  title: string;
  body: string;
  /**
   * The side of the highlight the card should go on. Only a preference: when
   * the card would not fit there, it goes on a side it fits on.
   */
  side?: TourCardSide;
  /**
   * Which highlighted element (`target` or one of `also`) the card attaches
   * to. Defaults to `target`. Useful when `target` is a tall panel with no
   * room above or below it.
   */
  cardAt?: string;
};

export type PageTour = {
  id: TourId;
  welcome: { title: string; body: string; icon: TourIcon };
  steps: TourStep[];
};

/** The writing page, wherever a document opens. */
const DOCUMENT_TOUR: PageTour = {
  id: 'document',
  welcome: {
    title: 'Welcome to the writing page',
    body: 'This is the page your students write on. Take a quick look around so you know what they will see.',
    icon: 'document',
  },
  steps: [
    {
      target: 'doc-prompt',
      title: 'Your prompt',
      body: 'Your assignment prompt always sits at the top of every student document. Students can collapse it with the arrow to give themselves more room to write, which helps with a longer prompt.',
    },
    {
      target: 'doc-tutor',
      title: 'The Tutor',
      body: 'This is the Yawp! Tutor, a guide on the side trained specifically to help students through assignments. Its cardinal rule: it will never write for the student (no matter how they try to woo it!). Students can ask for feedback or use the chat to talk through an idea with the Tutor while they write.',
    },
    {
      target: 'doc-write',
      also: ['doc-toolbar'],
      title: 'Write here',
      body: 'The page in the middle is the document. The toolbar formats it, and every change saves on its own.',
      side: 'right',
    },
    {
      target: 'doc-comments',
      also: ['doc-comment-button'],
      // The Comments panel runs the full height of the page, so the card
      // hangs below the toolbar button instead.
      cardAt: 'doc-comment-button',
      title: 'Comments',
      body: 'Highlight any text, then click the comment button in the toolbar to leave a comment. Comments on the writing collect here.',
      side: 'bottom',
    },
    {
      target: 'doc-paste',
      title: 'Copy-paste alerts',
      body: 'If a student pastes text into the document, Yawp! flags it here, so you can see what was typed and what came from somewhere else.',
      side: 'left',
    },
    {
      target: 'doc-submit',
      title: 'Submit',
      body: 'Students submit here when they are done. Submitted work shows up in Documents, ready for you to grade.',
    },
    {
      target: 'doc-status',
      title: 'Saved, history, print',
      body: 'See that the work is saved, and use this menu to step back through every version in History or to print it.',
    },
  ],
};

const TOURS: Record<TourId, PageTour> = {
  // The first tour a teacher sees while their administrator has not yet
  // approved their classroom. They land on the dashboard in locked mode (the
  // old /app/free-tier/preview page now redirects there), and this is the only
  // tour the server lets them record, so it stands in for `dashboard` until
  // approval. Grading is hidden while locked; the approval banner takes its
  // place.
  'waiting-preview': {
    id: 'waiting-preview',
    welcome: {
      title: 'Welcome to Yawp!',
      body: 'Your classroom is ready to look around while your administrator approves it. Here is a quick look at your dashboard.',
      icon: 'home',
    },
    steps: [
      {
        target: 'dashboard-classes',
        title: 'Your class',
        body: "This is your class. Once your administrator approves it, students can join, and you'll see them here.",
      },
      {
        target: 'dashboard-assignments',
        title: 'Assignment types',
        body: 'Each tile is a type of assignment. Click a tile to see its page and how it works. You can create assignments once your classroom is approved.',
      },
      {
        target: 'teaching-access-banner',
        title: 'Waiting for approval',
        body: 'This shows where your request stands. After approval, you can add students, create assignments, and grade their work in Yawp!',
      },
      {
        target: 'app-nav',
        title: 'Your sidebar',
        body: "Everything lives here: your classes, assignments, and documents. Use 'Tour this page' anytime to replay a tour.",
      },
    ],
  },
  // The first tour an approved teacher sees. Dashboard only: the rest of the
  // app has its own page tours.
  dashboard: {
    id: 'dashboard',
    welcome: {
      title: 'Welcome to Yawp!',
      body: 'Here is a quick look at your dashboard: your class, your assignments, and your grading.',
      icon: 'home',
    },
    steps: [
      {
        target: 'dashboard-classes',
        title: 'Your class',
        body: 'This is your class. It fills in once your students join.',
      },
      {
        target: 'dashboard-assignments',
        title: 'Assignment types',
        body: 'Each tile is a type of assignment. Click a tile to see its page and how it works. To make a quick assignment from here, click the + sign.',
      },
      {
        target: 'dashboard-grading',
        title: 'Grading',
        body: 'When your students turn in work, it shows up down here, ready for you to grade.',
      },
      {
        target: 'app-nav',
        title: 'Your sidebar',
        body: "Everything lives here: your classes, assignments, and documents. Use 'Tour this page' anytime to replay a tour.",
      },
    ],
  },
  'my-classes': {
    id: 'my-classes',
    welcome: {
      title: 'Welcome to My Classes',
      body: 'Every class you teach lives here. Your free classroom comes with one class, already set up.',
      icon: 'classes',
    },
    steps: [
      {
        target: 'my-classes-grid',
        title: 'Your class',
        body: 'Open your class to add students, see their documents, and track assignments.',
      },
      {
        target: 'my-classes-create',
        title: 'One class included',
        body: 'Your free classroom includes one class of up to 30 students. To add more classes, ask your school about a Yawp! license.',
      },
    ],
  },
  class: {
    id: 'class',
    welcome: {
      title: 'Welcome to your class',
      body: 'This is where you get students in and follow their work. A quick tour shows you how.',
      icon: 'class',
    },
    steps: [
      {
        target: 'class-join-link',
        title: 'Student join link',
        body: 'Share this link or QR code with your students. They pick a handle and a password, with no email needed.',
      },
      {
        target: 'class-roster',
        title: 'Your roster',
        body: 'Students appear here once they join. If someone forgets a password, you can reset it from their row.',
      },
      {
        target: 'class-tabs',
        title: 'Students, documents, assignments',
        body: 'Switch tabs to see every document your students are writing and every assignment you have given this class.',
      },
    ],
  },
  'my-assignments': {
    id: 'my-assignments',
    welcome: {
      title: 'Welcome to My Assignments',
      body: 'Every assignment you have given, across your class, in one list.',
      icon: 'assignments',
    },
    steps: [
      {
        target: 'my-assignments-new',
        title: 'Create an assignment',
        body: 'Start a new assignment from Actions. Choose an assignment type and set it up for your class.',
      },
      {
        target: 'my-assignments-list',
        title: 'Assigned work',
        body: 'Open an assignment to see who has started, who has submitted, and what is ready to grade.',
      },
    ],
  },
  documents: {
    id: 'documents',
    welcome: {
      title: 'Welcome to Documents',
      body: 'Every piece of writing your students start or submit lands here, ready to review, grade, and release.',
      icon: 'documents',
    },
    steps: [
      {
        target: 'documents-status',
        title: 'Where each document stands',
        body: 'View by In Progress, Needs Grading, Needs Releasing, or Released. The numbers show how many are in each.',
      },
      {
        target: 'documents-tools',
        title: 'Filter, group, and act',
        body: 'Narrow the list to a student or assignment, group it, and release grades or unsubmit work for the documents you select.',
      },
      {
        target: 'documents-select',
        also: ['documents-actions'],
        title: 'Release or unsubmit',
        body: 'Check the box next to one or more documents, then use Actions in the upper-right corner to release grades or unsubmit them.',
        side: 'bottom',
      },
      {
        target: 'documents-list',
        title: 'Open a document',
        body: 'Click to open any document. Depending on its status, you can see a work in progress (including Tutor chats), comment on student writing, or grade and release an assignment.',
      },
    ],
  },
  'writing-practice': {
    id: 'writing-practice',
    welcome: {
      title: 'Welcome to Writing Practice',
      body: "Short lessons on grammar, syntax, and revision that sharpen the skills behind your students' writing.",
      icon: 'practice',
    },
    steps: [
      {
        target: 'practice-create',
        title: 'Send practice to your class',
        body: 'Build an assignment from one or more lessons and send it to your class.',
      },
      {
        target: 'practice-assigned',
        title: 'Practice you assigned',
        body: 'Everything you have sent shows up here, so you can see how your class did.',
      },
      {
        target: 'practice-library',
        title: 'The lesson library',
        body: 'Browse every lesson by skill. Open one to see the example and the practice prompt your students will get.',
      },
    ],
  },
  'teachers-lounge': {
    id: 'teachers-lounge',
    welcome: {
      title: "Welcome to the Teacher's Lounge",
      body: 'Courses and resources for you, the teacher, to work through at your own pace.',
      icon: 'lounge',
    },
    steps: [
      {
        target: 'lounge-courses',
        title: 'Your courses',
        body: 'Open a course to work through its modules and download its resources.',
      },
    ],
  },
  'lesson-planner': {
    id: 'lesson-planner',
    welcome: {
      title: 'Welcome to the Lesson Planner',
      body: 'Plan a lesson by talking it through. The planner builds the slides, activities, handouts, and exit tickets for your class.',
      icon: 'planner',
    },
    steps: [
      {
        target: 'planner-composer',
        title: 'Describe your lesson',
        body: 'Say what you are teaching and who is in the room, the way you would tell a colleague. Then send it.',
      },
      {
        target: 'planner-starters',
        title: 'Or start from an idea',
        body: 'Not sure where to begin? Pick one of these to get a lesson going.',
      },
      {
        target: 'planner-rail',
        title: 'Your lessons',
        body: 'Every lesson you plan is saved here. Your free classroom includes a limited number of lesson plans. Check your usage before planning another lesson.',
      },
      {
        target: 'planner-guide',
        title: 'See how it works',
        body: 'A short walkthrough of the planner, with clips, whenever you want a refresher.',
      },
    ],
  },
  reporter: {
    id: 'reporter',
    welcome: {
      title: 'Welcome to Reporter',
      body: 'Run reports on your whole class or on one student. Reporter works from your graded assignments, so the more you grade, the more detailed your reports get.',
      icon: 'reporter',
    },
    steps: [
      {
        target: 'reporter-starters',
        title: 'Pick a report',
        body: 'Start with a class report or a growth report for one student. Each one is built from the assignments you have graded and released.',
      },
      {
        target: 'reporter-composer',
        title: 'Or ask your own',
        body: 'Try a growth report on a student before a parent meeting, or a class report that shows your principal how much your class has written this year.',
      },
      {
        target: 'reporter-rail',
        title: 'Your saved reports',
        body: 'Every report is saved here. At the end of a marking period, print each student their own growth report so they can see how far they have come.',
        side: 'right',
      },
      {
        target: 'reporter-guide',
        title: 'See how it works',
        body: 'A short walkthrough of Reporter, whenever you want a refresher.',
      },
    ],
  },
  organization: {
    id: 'organization',
    welcome: {
      title: 'Welcome to Organization',
      body: 'The account behind your free classroom: its class, school, teachers, and students.',
      icon: 'organization',
    },
    steps: [
      {
        target: 'organization-tabs',
        title: 'Your organization',
        body: 'Switch tabs to see everyone and everything in your account. Your free classroom has one class with room for students up to your classroom’s current limit.',
      },
      {
        target: 'organization-content',
        title: 'Manage the details',
        body: 'Each tab lists what is in your account. Use its Edit button to update a class, your school, or a student.',
      },
    ],
  },
  'type-class-starter': {
    id: 'type-class-starter',
    welcome: {
      title: 'Welcome to Class Starter',
      body: 'Open-ended writing to begin class. It is graded on engagement: did the student write, and did they reflect.',
      icon: 'assignment-type',
    },
    steps: [
      {
        target: 'type-new',
        title: 'Make one',
        // Brian, Nov 27.
        body: 'Click New → Assignment to create a prompt that will get students thinking at the start of class.',
      },
      {
        target: 'type-directions',
        title: 'How it works',
        body: 'Write a prompt and every student gets a blank document titled with it. Feedback is about their ideas, not rubric scores or correctness.',
      },
      {
        target: 'type-library',
        title: 'Prompt library',
        body: "Don't have a prompt? Explore our library. Filter by text, theme, grade band, and more!",
      },
      {
        target: 'type-modules',
        title: 'The writing process',
        body: 'The steps this assignment walks students through. Open one for an overview of what they will do.',
      },
    ],
  },
  'type-prewriting': {
    id: 'type-prewriting',
    welcome: {
      title: 'Welcome to Prewriting',
      body: 'Students explore the prompt and find a specific focus before they write a thesis.',
      icon: 'assignment-type',
    },
    steps: [
      {
        target: 'type-new',
        // Matches the Thesis Statement tour's first step (Brian, 11/27).
        title: 'Make an assignment',
        body: 'Click New → Assignment to give students room to explore the topic alongside the Yawp! Tutor and discover what they really think before they write.',
      },
      {
        target: 'type-how-to-teach',
        title: 'How to teach it',
        body: 'Learn how to teach this step of the writing process. Download the slide deck and watch the quick tutorial video!',
      },
      {
        target: 'type-directions',
        title: 'How it works',
        body: 'How the prompts work and what tends to get the best writing out of students.',
      },
      {
        target: 'type-library',
        title: 'Prompt library',
        body: "Don't have a prompt? Explore our library. Filter by text, subject, grade band, and more!",
      },
      {
        target: 'type-modules',
        title: 'The writing process',
        body: 'The steps this assignment walks students through. Open one for an overview of what they will do.',
      },
    ],
  },
  'type-thesis-statement': {
    id: 'type-thesis-statement',
    welcome: {
      title: 'Welcome to Thesis Statement',
      body: 'Students develop a single clear, arguable thesis sentence.',
      icon: 'assignment-type',
    },
    steps: [
      {
        target: 'type-new',
        title: 'Make an assignment',
        body: 'Click New → Assignment to give students room to develop strong, complex thesis statements alongside the Yawp! Tutor.',
      },
      {
        target: 'type-directions',
        title: 'How it works',
        body: 'How the prompts work and what tends to get the best essays out of students.',
      },
      {
        target: 'type-how-to-teach',
        title: 'How to teach it',
        body: 'Learn how to teach this step of the writing process. Download the slide deck and watch the quick tutorial video!',
      },
      {
        target: 'type-library',
        title: 'Prompt library',
        body: "Don't have a prompt? Explore our library. Filter by text, subject, grade band, and more!",
      },
      {
        target: 'type-modules',
        title: 'The writing process',
        body: 'The steps this assignment walks students through. Open one for an overview of what they will do.',
      },
    ],
  },
  'type-exit-ticket': {
    id: 'type-exit-ticket',
    welcome: {
      title: 'Welcome to Exit Ticket',
      body: 'A few minutes at the end of class. Students show what landed today, and you use that to plan tomorrow.',
      icon: 'assignment-type',
    },
    steps: [
      {
        target: 'type-new',
        title: 'Make an assignment',
        body: 'Click New → Assignment to give your class a short check at the end of the lesson.',
      },
      {
        target: 'type-directions',
        title: 'How it works',
        body: 'How an exit ticket is built and what students do with it before they leave.',
      },
    ],
  },
  'teacher-assignment': {
    id: 'teacher-assignment',
    welcome: {
      title: 'Your assignment',
      body: 'Everything about this assignment lives here. Take a quick look around.',
      icon: 'assignments',
    },
    steps: [
      {
        target: 'assignment-header',
        title: 'Your assignment',
        body: 'Everything about this assignment lives here. Click Try it to see it as a student, Copy link to share it with your class, Duplicate to reuse it, or Edit to change it.',
      },
      {
        target: 'assignment-documents',
        title: 'Student documents',
        body: "Each student's work opens from here. Click to see who's writing, who's submitted, and what's ready to grade.",
      },
      {
        target: 'assignment-class-summary',
        title: 'Class performance summary',
        body: "Once you've graded a few submissions, Yawp! reads across the whole class and shows you what students did well, where they struggled, and what to teach next.",
        side: 'right',
      },
      {
        target: 'assignment-prompt',
        title: 'Prompt',
        body: 'This is what your students see at the top of every document.',
        side: 'top',
      },
    ],
  },
  'grading-assistant': {
    id: 'grading-assistant',
    welcome: {
      title: 'Grading Assistant',
      body: "Your Grading Assistant can take a first pass at this student's writing. Here is how to check its work and send it back.",
      icon: 'grading',
    },
    steps: [
      {
        target: 'grading-assistant',
        title: 'Grading Assistant',
        body: 'Click here and your assistant scores each rubric row and drafts feedback. The arrow sets how strict it grades. Students see nothing until you release it.',
      },
      {
        target: 'grading-total-points',
        title: 'Total points',
        body: 'Your assistant suggests a total. Type over it if you see the writing differently.',
      },
      {
        target: 'grading-overall-feedback',
        title: 'Overall Feedback',
        body: 'This is the note your student reads first. Keep the suggestion, edit it, or write your own.',
      },
      {
        target: 'grading-rubric',
        title: 'Rubric',
        body: 'Open a row to see the suggested score and comment for it. Change either one.',
      },
      {
        target: 'grading-essay',
        also: ['grading-comments'],
        title: 'Comment on the writing',
        body: 'Highlight any sentence to leave a comment right where it happens.',
      },
      {
        target: 'grading-actions',
        also: ['grading-release'],
        title: 'Save, then release',
        body: 'Save keeps your grade. When it looks right, click Release Grade to send the grade and feedback to the student.',
        side: 'top',
      },
    ],
  },
  'auto-welcome-suppressed': {
    id: 'auto-welcome-suppressed',
    welcome: {
      title: 'Tour preferences',
      body: 'Persists auto-welcome suppression; no welcome card is shown.',
      icon: 'home',
    },
    steps: [],
  },
  'type-five-paragraph-essay': {
    id: 'type-five-paragraph-essay',
    welcome: {
      title: 'Welcome to the 5-Paragraph Essay',
      body: 'The foundation essay: a thesis, three body paragraphs, and a conclusion. A good fit before the longer essay.',
      icon: 'assignment-type',
    },
    steps: [
      {
        target: 'type-new',
        title: 'Make an assignment',
        body: 'Click New → Assignment to give your class a 5-paragraph essay prompt.',
      },
      {
        target: 'type-how-to-teach',
        title: 'How to teach it',
        // This type has no slide deck or tutorial video (Brian, 11/27).
        body: "Walk students through these steps in order. Class time works best, so they can write with the Yawp! Tutor while you're there to help, but any step can also be done at home.",
      },
      {
        target: 'type-directions',
        title: 'How it works',
        body: 'How the essay is set up, what the Tutor does, and how grading follows the rubric.',
      },
    ],
  },
  'type-claim-evidence-reasoning': {
    id: 'type-claim-evidence-reasoning',
    welcome: {
      title: 'Welcome to CER Paragraph',
      body: 'Students practice Claim-Evidence-Reasoning: a clear claim, specific evidence, and reasoning that connects them.',
      icon: 'assignment-type',
    },
    steps: [
      {
        target: 'type-new',
        title: 'Make an assignment',
        body: 'Click New → Assignment to give your class a CER prompt.',
      },
      {
        target: 'type-directions',
        title: 'How it works',
        body: 'How students structure a claim, support it with evidence, and explain their reasoning with the Tutor.',
      },
      {
        target: 'type-library',
        title: 'Prompt library',
        body: "Don't have a prompt? Explore our library. Filter by text, subject, grade band, and more!",
      },
    ],
  },
  document: DOCUMENT_TOUR,
  'student-home': {
    id: 'student-home',
    welcome: {
      title: 'Welcome to Yawp!',
      body: 'This is your dashboard. A quick look shows where your classes and assignments are.',
      icon: 'home',
    },
    steps: [
      {
        target: 'student-classes',
        title: 'Your classes',
        body: 'Open a class to see the assignments your teacher gave you, then start writing.',
      },
    ],
  },
  'student-document': {
    id: 'student-document',
    welcome: {
      title: 'Welcome to your assignment',
      body: 'This is where you write. A quick look shows the prompt, the Tutor, and how to turn your work in.',
      icon: 'document',
    },
    steps: [
      {
        target: 'doc-prompt',
        title: 'Your prompt',
        body: "Your teacher's prompt stays at the top. Collapse it with the arrow when you want more room to write.",
      },
      {
        target: 'doc-tutor',
        title: 'The Tutor',
        body: 'Ask the Tutor questions while you write. It helps you think, and it will never write the assignment for you.',
      },
      {
        target: 'doc-write',
        also: ['doc-toolbar'],
        title: 'Write here',
        body: 'The page in the middle is your document. It saves on its own.',
        side: 'right',
      },
      {
        target: 'doc-submit',
        title: 'Submit',
        body: 'When you are done, submit here so your teacher can read your work.',
      },
    ],
  },
};

/**
 * School teachers' versions of the tours whose free copy talks about a free
 * classroom, its one class, or its limits. Every other tour is shared.
 */
const SCHOOL_TEACHER_TOURS: Partial<Record<TourId, PageTour>> = {
  dashboard: {
    ...TOURS.dashboard,
    welcome: {
      ...TOURS.dashboard.welcome,
      body: 'Here is a quick look at your dashboard: your classes, your assignments, and your grading.',
    },
    steps: TOURS.dashboard.steps.map((step) =>
      step.target === 'dashboard-classes'
        ? {
            ...step,
            title: 'Your classes',
            body: 'Each card is one of your classes. Open one to see its students, documents, and assignments.',
          }
        : step
    ),
  },
  'my-classes': {
    id: 'my-classes',
    welcome: {
      title: 'Welcome to My Classes',
      body: 'Every class you teach lives here.',
      icon: 'classes',
    },
    steps: [
      {
        target: 'my-classes-grid',
        title: 'Your classes',
        body: 'Open a class to add students, see their documents, and track assignments.',
      },
      {
        target: 'my-classes-create',
        title: 'Add a class',
        body: 'Click Create Class to set up another class. Each one gets its own roster and class code.',
      },
    ],
  },
  class: {
    ...TOURS.class,
    steps: [
      {
        target: 'class-code',
        title: 'Class code',
        body: 'Students use this code to join your class. Click it to show it full screen for the whole room.',
      },
      ...TOURS.class.steps.filter((step) => step.target !== 'class-join-link'),
    ],
  },
  'my-assignments': {
    ...TOURS['my-assignments'],
    welcome: {
      ...TOURS['my-assignments'].welcome,
      body: 'Every assignment you have given, across all your classes, in one list.',
    },
    steps: TOURS['my-assignments'].steps.map((step) =>
      step.target === 'my-assignments-new'
        ? {
            ...step,
            body: 'Start a new assignment from Actions. Choose an assignment type and set it up for your classes.',
          }
        : step
    ),
  },
  'lesson-planner': {
    ...TOURS['lesson-planner'],
    steps: TOURS['lesson-planner'].steps.map((step) =>
      step.target === 'planner-rail'
        ? { ...step, body: 'Every lesson you plan is saved here, so you can come back to it, edit it, or teach it again.' }
        : step
    ),
  },
  organization: {
    ...TOURS.organization,
    welcome: {
      ...TOURS.organization.welcome,
      body: "Your school's Yawp! account: its classes, schools, teachers, and students.",
    },
    steps: TOURS.organization.steps.map((step) =>
      step.target === 'organization-tabs'
        ? { ...step, body: 'Switch tabs to see everyone and everything in your account.' }
        : step
    ),
  },
};

/** Assignment type kinds with a tour of their page, and which tour. */
const ASSIGNMENT_TYPE_TOURS: Record<string, TourId> = {
  class_starter: 'type-class-starter',
  prewriting: 'type-prewriting',
  thesis_statement: 'type-thesis-statement',
  exit_ticket: 'type-exit-ticket',
  five_paragraph_essay: 'type-five-paragraph-essay',
  claim_evidence_reasoning: 'type-claim-evidence-reasoning',
};

/** Kind when the page has one, otherwise the title used for the 5-paragraph essay. */
export function assignmentTypeTourVariant(type: {
  kind?: string | null;
  title?: string | null;
}): string | null {
  if (type.kind && type.kind in ASSIGNMENT_TYPE_TOURS) return type.kind;
  const title = (type.title ?? '').trim().toLowerCase();
  if (title === 'the 5-paragraph essay' || title === '5-paragraph essay') {
    return 'five_paragraph_essay';
  }
  return type.kind ?? null;
}

export function getTour(id: TourId): PageTour {
  return TOURS[id];
}

export function isTourId(value: unknown): value is TourId {
  return (
    typeof value === 'string' && (TOUR_IDS as readonly string[]).includes(value)
  );
}

export function isTourStatus(value: unknown): value is TourStatus {
  return (
    typeof value === 'string' &&
    (TOUR_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * The tour for a page, or null for pages without one. `variant` is the page's
 * own `data-tour-variant`, for pages whose URL does not say enough: an
 * assignment type page names its kind there. `waitingForApproval` is true
 * while the teacher's administrator has not yet approved their classroom.
 */
/**
 * Who the tour is for. `school-teacher` is a teacher at a paid school: the
 * same tours as a free classroom teacher, with copy that says nothing about a
 * free classroom or its limits.
 */
export type TourAudience = 'teacher' | 'school-teacher' | 'student';

export function tourForPage(
  pathname: string,
  variant: string | null | undefined,
  {
    waitingForApproval = false,
    audience = 'teacher',
  }: { waitingForApproval?: boolean; audience?: TourAudience } = {}
): PageTour | null {
  const path =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;
  // A teacher waiting for approval can only record the waiting tour, so that
  // is the one tour they get, on their dashboard. Page tours start after
  // approval.
  if (audience === 'student') {
    if (path === '/app') return TOURS['student-home'];
    if (/^\/app\/documents\/[^/]+$/.test(path)) return TOURS['student-document'];
    return null;
  }
  if (audience === 'school-teacher') {
    const tour = teacherTourForPage(path, variant);
    return tour ? (SCHOOL_TEACHER_TOURS[tour.id] ?? tour) : null;
  }
  if (waitingForApproval) {
    return path === '/app' || path === '/app/free-tier/preview'
      ? TOURS['waiting-preview']
      : null;
  }
  return teacherTourForPage(path, variant);
}

function teacherTourForPage(
  path: string,
  variant: string | null | undefined
): PageTour | null {
  if (/^\/app\/assignment-types\/[^/]+$/.test(path)) {
    const id = variant ? ASSIGNMENT_TYPE_TOURS[variant] : undefined;
    return id ? TOURS[id] : null;
  }
  return tourForPathname(path);
}

/** The tour for a page whose URL alone picks it, or null. */
export function tourForPathname(pathname: string): PageTour | null {
  const path =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname;
  if (path === '/app/free-tier/preview') return TOURS['waiting-preview'];
  if (path === '/app') return TOURS.dashboard;
  if (path === '/app/my-classes') return TOURS['my-classes'];
  if (/^\/app\/my-classes\/[^/]+$/.test(path)) return TOURS.class;
  if (path === '/app/assignments') return TOURS['my-assignments'];
  if (path === '/app/documents') return TOURS.documents;
  if (path === '/app/writing-lessons') return TOURS['writing-practice'];
  if (path === '/app/teacher-trainings') return TOURS['teachers-lounge'];
  if (path === '/app/lesson-planner') return TOURS['lesson-planner'];
  if (path === '/app/reporter') return TOURS.reporter;
  if (/^\/app\/organization(\/[^/]+)?$/.test(path)) return TOURS.organization;
  if (/^\/app\/documents\/[^/]+$/.test(path)) return TOURS.document;
  // `/app/assignments/new` is the creation form, not an assignment. Offering
  // the assignment tour there let a Skip or Finish on the form hide it from
  // the teacher's first real assignment page.
  if (/^\/app\/assignments\/[^/]+$/.test(path) && path !== '/app/assignments/new') {
    return TOURS['teacher-assignment'];
  }
  if (/^\/app\/submissions\/[^/]+$/.test(path)) return TOURS['grading-assistant'];
  return null;
}

export const AUTO_WELCOME_SUPPRESSED_TOUR_ID: TourId = 'auto-welcome-suppressed';

/**
 * Tours are for teachers and students in a free classroom, while the free
 * tier is switched on. Students get their own pages, not the teacher tour.
 * Teachers at paid schools get them too once the school teacher tours flag
 * is on for their school (Brian, Dec 9); their students and admins do not.
 */
export function guidedToursAvailable({
  freeTierEnabled,
  schoolTeacherToursEnabled = false,
  role,
  plan,
}: {
  freeTierEnabled: boolean;
  schoolTeacherToursEnabled?: boolean;
  role: string | null | undefined;
  plan: string | null | undefined;
}) {
  if (plan === 'FREE_CLASSROOM') {
    return freeTierEnabled && (role === 'TEACHER' || role === 'STUDENT');
  }
  return schoolTeacherToursEnabled && role === 'TEACHER';
}

/** A teacher at a paid school, not in a free classroom. */
export function isSchoolTeacher({
  role,
  plan,
}: {
  role: string | null | undefined;
  plan: string | null | undefined;
}) {
  return role === 'TEACHER' && plan !== 'FREE_CLASSROOM';
}

/** The status to store when a teacher leaves a tour; null stores nothing. */
export function nextTourStatus(
  previous: TourStatus | null,
  outcome: TourStatus
): TourStatus | null {
  if (previous === 'completed') return null;
  if (previous === outcome) return null;
  return outcome;
}
