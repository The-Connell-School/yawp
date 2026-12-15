import { GlobalRegistrator } from '@happy-dom/global-registrator';

try {
  GlobalRegistrator.register();
} catch {
  // Multiple Bun test files can share the same process.
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, mock } from 'bun:test';
import {
  act,
  useState,
  type ReactElement,
  type ReactNode,
  type FormHTMLAttributes,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';

// Radix only renders tooltip content on hover. Flattening it puts the
// per-level hover copy in the DOM without driving a real pointer.
mock.module('~/components/ui/tooltip', () => ({
  Tooltip: ({ children, text }: { children: ReactNode; text: ReactNode }) => (
    <>
      {children}
      <span>{text}</span>
    </>
  ),
  TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipRoot: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => (
    <span>{children}</span>
  ),
}));


const { AssignmentCreationSheetContent, assignmentCreationClassLabel } =
  await import('./assignment-creation-sheet');
const { SAVED_ASSIGNMENTS_ENABLED } =
  await import('~/domain/assignments/saved-assignments');
const {
  BASIC_EXIT_TICKET_PROMPT,
  EXIT_TICKET_ASSIGNMENT_TYPE_KIND,
  EXIT_TICKET_ELABORATION_NOTE,
  EXIT_TICKET_FOCUS_OPTIONS,
  EXIT_TICKET_ACTIVITIES,
  EXIT_TICKET_EXPLAIN_CLOSER,
  EXIT_TICKET_QUESTIONS_LINE,
  exitTicketStarterOption,
} = await import('~/domain/assignment-types/exit-ticket');
const { readPlannedExitTickets, exitTicketCreateHref, readExitTicketPrefill } =
  await import('~/domain/lesson-planner/exit-ticket-block');
const { exitTicketSheetPropsFromPrefill } = await import(
  '~/routes/app.assignment-types.$id/exit-ticket-sheet-props'
);

describe('assignmentCreationClassLabel', () => {
  it('shows grade and period when both are present', () => {
    expect(
      assignmentCreationClassLabel({ id: 'c1', grade: '9', period: '2' })
    ).toBe('Grade 9 - Period 2');
  });

  it('falls back to grade only when period is null', () => {
    expect(
      assignmentCreationClassLabel({ id: 'c1', grade: '9', period: null })
    ).toBe('Grade 9');
  });

  it('falls back to period only when grade is null', () => {
    expect(
      assignmentCreationClassLabel({ id: 'c1', grade: null, period: '2' })
    ).toBe('Period 2');
  });

  it('falls back to a usable label when grade and period are both null', () => {
    expect(
      assignmentCreationClassLabel({ id: 'c1', grade: null, period: null })
    ).toBe('Untitled Class');
  });

  it('prefers the class title when grade and period are both null', () => {
    expect(
      assignmentCreationClassLabel({
        id: 'c1',
        grade: null,
        period: null,
        title: 'Honors',
      })
    ).toBe('Honors');
  });
});

const FetcherForm = ({
  children,
  ...props
}: FormHTMLAttributes<HTMLFormElement>) => <form {...props}>{children}</form>;

function idleFetcher(data: Record<string, unknown> | null = null) {
  return {
    state: 'idle',
    data,
    Form: FetcherForm,
    submit: () => {},
  };
}

const assignmentTypes = [
  // type-1 is a group-project type (collaborationSupported); type-2 is not.
  {
    id: 'type-1',
    title: 'Literary Analysis',
    collaborationSupported: true,
    gradesGrammar: true,
    kind: null,
  },
  {
    id: 'type-2',
    title: 'Class Starter',
    collaborationSupported: false,
    gradesGrammar: false,
    kind: 'class_starter',
  },
];

const exitTicketAssignmentTypes = [
  {
    id: 'exit-1',
    title: 'Exit Ticket',
    collaborationSupported: false,
    // An exit ticket is read for understanding, not marked for grammar, so the
    // toggle has nothing to offer here.
    gradesGrammar: false,
    kind: EXIT_TICKET_ASSIGNMENT_TYPE_KIND,
  },
];

const teacherClasses = [
  { id: 'class-1', name: 'English 9' },
  { id: 'class-2', name: 'English 10' },
];

const threeTeacherClasses = [
  { id: 'class-1', name: 'English 9' },
  { id: 'class-2', name: 'English 10' },
  { id: 'class-3', name: 'English 11' },
];

function render(element: ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(element);
  });

  return { root };
}

function cleanup(root: Root | null) {
  if (root) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
}

function expectText(text: string) {
  expect(document.body.textContent?.toLowerCase()).toContain(
    text.toLowerCase()
  );
}

function expectNoText(text: string) {
  expect(document.body.textContent).not.toContain(text);
}

function inputByName(name: string) {
  const input = document.querySelector<HTMLInputElement>(
    `input[name="${name}"]`
  );
  expect(input).not.toBeNull();
  return input!;
}

function textareaByName(name: string) {
  const textarea = document.querySelector<HTMLTextAreaElement>(
    `textarea[name="${name}"]`
  );
  expect(textarea).not.toBeNull();
  return textarea!;
}

function allInputsByName(name: string) {
  return Array.from(
    document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)
  );
}

// happy-dom does not deliver a synthetic input event React will treat as a
// change, so this calls the textarea's own onChange the way a keystroke would.
// Real typing is covered by the e2e spec.
function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  textarea.value = value;
  const propsKey = Object.keys(textarea).find((key) =>
    key.startsWith('__reactProps$')
  );
  const props = (textarea as unknown as Record<string, any>)[propsKey!];
  props.onChange({ target: textarea, currentTarget: textarea });
}

function controlById(id: string) {
  const control = document.getElementById(id);
  expect(control).not.toBeNull();
  return control as HTMLElement;
}

function buttonByLabel(label: string) {
  const button = document.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`
  );
  expect(button).not.toBeNull();
  return button!;
}

function isChecked(control: HTMLElement) {
  return (
    control.getAttribute('data-state') === 'checked' ||
    control.getAttribute('aria-checked') === 'true' ||
    (control as HTMLInputElement).checked === true
  );
}

function renderSheet(
  props: Partial<Parameters<typeof AssignmentCreationSheetContent>[0]> = {}
) {
  return render(
    <AssignmentCreationSheetContent
      open
      onOpenChange={() => {}}
      entryPoint="dashboard"
      assignmentTypes={assignmentTypes}
      teacherClasses={teacherClasses}
      createFetcher={idleFetcher()}
      extractFetcher={idleFetcher()}
      renderSheet={false}
      {...props}
    />
  );
}

describe('AssignmentCreationSheetContent', () => {
  let root: Root | null = null;

  afterEach(() => {
    cleanup(root);
    root = null;
  });

  it('shows the Celebration sound switch, on by default, where students get the Yawp! on submit', () => {
    ({ root } = renderSheet({
      celebrationSoundSwitchShown: true,
      fixedClassId: 'class-1',
    }));
    expect(document.body.textContent).toContain('Celebration sound');
    expect(inputByName('celebrationSoundEnabled').value).toBe('true');
    const control = document.getElementById(
      'assignment-create-celebration-sound'
    ) as HTMLElement;
    expect(isChecked(control)).toBe(true);
    act(() => control.click());
    expect(inputByName('celebrationSoundEnabled').value).toBe('false');
  });

  it('keeps an assignment that turned the sound off, and lets an edit change it', () => {
    ({ root } = renderSheet({
      celebrationSoundSwitchShown: true,
      editingAssignment: { id: 'existing-assignment', assignmentTypeLocked: false },
      initialAssignmentTypeId: 'type-2',
      fixedClassId: 'class-1',
      initialPrompt: 'Existing prompt',
      initialCelebrationSoundEnabled: false,
    }));
    expect(inputByName('celebrationSoundEnabled').value).toBe('false');
    const control = document.getElementById(
      'assignment-create-celebration-sound'
    ) as HTMLButtonElement;
    expect(control.disabled).toBe(false);
  });

  it('hides the switch and sends nothing where students do not get the Yawp! on submit', () => {
    ({ root } = renderSheet({ fixedClassId: 'class-1' }));
    expect(document.body.textContent).not.toContain('Celebration sound');
    expect(
      document.querySelector('input[name="celebrationSoundEnabled"]')
    ).toBeNull();
  });

  it.each([false, true])('preserves an absent existing type for ordinary edits (locked=%s)', (locked) => {
    ({ root } = renderSheet({
      assignmentTypes: [],
      editingAssignment: { id: 'existing-assignment', assignmentTypeLocked: locked },
      initialAssignmentTypeId: 'existing-type',
      fixedClassId: 'class-1',
      initialTitle: 'Existing essay',
      initialPrompt: 'Existing prompt',
      initialPointValue: 100,
    }));
    expect(inputByName('assignmentTypeId').value).toBe('existing-type');
    expect((document.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
    act(() => setTextareaValue(textareaByName('prompt'), 'Updated prompt'));
    expect(inputByName('assignmentTypeId').value).toBe('existing-type');
    expect((document.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps an absent existing type when other creation choices remain', () => {
    ({ root } = renderSheet({
      editingAssignment: { id: 'existing-assignment' },
      initialAssignmentTypeId: 'existing-type',
      fixedClassId: 'class-1',
      initialTitle: 'Existing essay',
      initialPrompt: 'Existing prompt',
      initialPointValue: 100,
    }));
    expect(inputByName('assignmentTypeId').value).toBe('existing-type');
    expect((document.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('allows unchanged-type edits after creation availability is exhausted', () => {
    ({ root } = renderSheet({
      assignmentTypes: [{ ...assignmentTypes[0], quotaExhausted: true, unavailableReason: 'Available with a site license.' }],
      editingAssignment: { id: 'existing-assignment' },
      initialAssignmentTypeId: 'type-1',
      fixedClassId: 'class-1',
      initialPrompt: 'Existing prompt',
      initialPointValue: 100,
    }));
    expect(inputByName('assignmentTypeId').value).toBe('type-1');
    expect((document.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it.each([undefined, 'existing-type'])('blocks creation with an absent preferred type and empty catalog (fixed=%s)', (fixedType) => {
    ({ root } = renderSheet({
      assignmentTypes: [],
      initialAssignmentTypeId: 'existing-type',
      fixedAssignmentTypeId: fixedType,
      fixedClassId: 'class-1',
      initialTitle: 'New essay',
      initialPrompt: 'New prompt',
    }));
    expect((document.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    expectText('No assignment types are available');
  });

  it('skips paid and exhausted types when choosing the default', () => {
    ({ root } = renderSheet({
      assignmentTypes: [
        {
          ...assignmentTypes[0],
          unavailableReason: 'Available with a site license.',
        },
        { ...assignmentTypes[1], quotaExhausted: true },
        {
          ...assignmentTypes[1],
          id: 'entitled',
          title: 'Prewriting',
          kind: 'prewriting',
        },
      ],
      initialAssignmentTypeId: 'type-1',
    }));
    expect(
      (document.querySelector('[name="assignmentTypeId"]') as HTMLInputElement)
        .value
    ).toBe('entitled');
  });

  it('clears a fixed paid type instead of submitting its forbidden id', () => {
    ({ root } = renderSheet({
      assignmentTypes: [{ ...assignmentTypes[0], unavailableReason: 'Available with a site license.' }],
      fixedAssignmentTypeId: 'type-1',
      fixedClassId: 'class-1',
    }));
    expect((document.querySelector('[name="assignmentTypeId"]') as HTMLInputElement).value).toBe('');
  });

  it('leaves no forbidden fallback when every type is unavailable', () => {
    ({ root } = renderSheet({
      assignmentTypes: [
        {
          ...assignmentTypes[0],
          unavailableReason: 'Available with a site license.',
        },
      ],
      initialAssignmentTypeId: 'type-1',
      fixedClassId: 'class-1',
      initialTitle: 'Essay',
      initialPrompt: 'Write about a community garden.',
    }));
    expect(
      (document.querySelector('[name="assignmentTypeId"]') as HTMLInputElement)
        .value
    ).toBe('');
    expect(document.body.textContent).toContain(
      'No assignment types are available'
    );
    expect(
      (document.querySelector('button[type="submit"]') as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it.each([
    {
      name: 'dashboard',
      props: {
        entryPoint: 'dashboard' as const,
      },
      expectedAction: '/api/assignments/create',
      expectedAssignmentTypeId: 'type-1',
    },
    {
      name: 'assignment type page',
      props: {
        entryPoint: 'assignment-type' as const,
        fixedAssignmentTypeId: 'type-2',
        initialPrompt: 'A prompt from the library.',
      },
      expectedAction: '/api/assignments/create',
      expectedAssignmentTypeId: 'type-2',
    },
    {
      name: 'class page',
      props: {
        entryPoint: 'class' as const,
        fixedClassId: 'class-1',
      },
      expectedAction: '/api/assignments/create',
      expectedAssignmentTypeId: 'type-1',
    },
  ])(
    'renders the standardized create fields for the $name entry point',
    ({ props, expectedAction, expectedAssignmentTypeId }) => {
      root = renderSheet(props).root;

      expectText('New Assignment');
      expectText('Assignment type');
      expectText('Assign to');
      expectText('Post date');
      expectText('Due date');
      expectText('Title (optional)');
      expectText('Attachment');
      expectText(
        "Any documents uploaded here will be attached to the prompt and available to be viewed by students as they're working on their document."
      );
      expectText('Prompt');
      expectText('Extract from PDF');
      expectText('Submit for grade');
      if (expectedAssignmentTypeId === 'type-2') {
        expectText('Graded out of 10 points, read at the beginner level.');
      } else {
        expectText('Graded out of 100 points, read at the beginner level.');
      }
      expectText('Tutor enabled');
      expectText(
        "The tutor is on by default. Turning it off removes it from students' documents — the digital equivalent of an in-class essay. Assigning one now and then shows what a student can do unaided, and gives the Reporter a baseline to measure independent growth against."
      );
      expectNoText('Customize Grading');
      expectNoText('Tutor Context');

      const form = document.querySelector('form');
      expect(form).not.toBeNull();
      expect(form!.getAttribute('method')).toBe('post');
      expect(form!.getAttribute('action')).toBe(expectedAction);
      expect(inputByName('intent').value).toBe('create-assignment');
      expect(inputByName('assignmentTypeId').value).toBe(
        expectedAssignmentTypeId
      );
      expect(inputByName('submitForGrade').value).toBe('true');

      const submitForGrade = controlById('assignment-create-submit-for-grade');
      expect(isChecked(submitForGrade)).toBe(true);
      expect(inputByName('pointValue').value).toBe(
        expectedAssignmentTypeId === 'type-2' ? '10' : '100'
      );
      expect(inputByName('gradingAssistantStrictnessLevel').value).toBe(
        'beginner'
      );

      // Tutor defaults to enabled, preserving today's behavior.
      expect(inputByName('tutorEnabled').value).toBe('true');
      const tutorEnabled = controlById('assignment-create-tutor-enabled');
      expect(tutorEnabled.getAttribute('role')).toBe('checkbox');
      expect(isChecked(tutorEnabled)).toBe(true);
    }
  );

  it('submits tutorEnabled=false when the tutor toggle is turned off', () => {
    root = renderSheet().root;

    act(() => {
      controlById('assignment-create-tutor-enabled').click();
    });

    expect(isChecked(controlById('assignment-create-tutor-enabled'))).toBe(
      false
    );
    expect(inputByName('tutorEnabled').value).toBe('false');
  });

  it('keeps entered prompt and tutor choice after a failed create response', () => {
    function FailedCreateHarness() {
      const [createFetcher, setCreateFetcher] = useState(idleFetcher());
      return (
        <>
          <button
            type="button"
            id="simulate-failed-create"
            onClick={() =>
              setCreateFetcher({
                state: 'idle',
                data: {
                  success: false,
                  message: 'Could not create the assignment.',
                },
                Form: FetcherForm,
                submit: () => {},
              })
            }
          />
          <AssignmentCreationSheetContent
            open
            onOpenChange={() => {}}
            entryPoint="dashboard"
            assignmentTypes={assignmentTypes}
            teacherClasses={teacherClasses}
            initialPrompt="Keep this prompt"
            createFetcher={createFetcher}
            extractFetcher={idleFetcher()}
            renderSheet={false}
          />
        </>
      );
    }

    ({ root } = render(<FailedCreateHarness />));
    act(() => {
      controlById('assignment-create-tutor-enabled').click();
    });
    act(() => {
      document.getElementById('simulate-failed-create')!.click();
    });

    expect(
      (document.getElementById('assignment-create-prompt') as HTMLTextAreaElement)
        .value
    ).toBe('Keep this prompt');
    expect(isChecked(controlById('assignment-create-tutor-enabled'))).toBe(
      false
    );
    expectText('Could not create the assignment.');
  });

  it('ignores stale idle create success until a new create submit finishes', () => {
    root = renderSheet({
      createFetcher: idleFetcher({
        success: true,
        assignmentId: 'stale-asgn',
      }),
    }).root;

    expect(
      document.querySelector('[data-testid="assignment-created-success"]')
    ).toBeNull();
  });

  it('shows the assignment created success view when create returns assignmentId', () => {
    function CreateSuccessHarness() {
      type FetcherState = ReturnType<typeof idleFetcher>;
      const [createFetcher, setCreateFetcher] = useState<FetcherState>(() => ({
        ...idleFetcher(),
        state: 'submitting',
      }));
      return (
        <>
          <button
            type="button"
            id="finish-create"
            onClick={() =>
              setCreateFetcher(
                idleFetcher({
                  success: true,
                  assignmentId: 'asgn-123',
                })
              )
            }
          />
          <AssignmentCreationSheetContent
            open
            onOpenChange={() => {}}
            entryPoint="dashboard"
            assignmentTypes={assignmentTypes}
            teacherClasses={teacherClasses}
            initialClassIds={['class-1']}
            initialTitle="Community Gardens — Thesis"
            initialAssignmentTypeId="type-2"
            createFetcher={createFetcher}
            extractFetcher={idleFetcher()}
            renderSheet={false}
          />
        </>
      );
    }

    ({ root } = render(<CreateSuccessHarness />));
    act(() => {
      document.getElementById('finish-create')!.click();
    });

    expect(
      document.querySelector('[data-testid="assignment-created-success"]')
    ).not.toBeNull();
    expectText('Assignment created');
    expectText('Community Gardens — Thesis');
    expect(
      document.querySelector('[data-testid="assignment-created-share-url"]')
    ).not.toBeNull();
    expectNoText('Create Assignment');
  });

  it('shows duplicate assign-to counter with none preselected and blocks submit', () => {
    root = renderSheet({
      assignToVariant: 'duplicate',
      initialClassIds: [],
      duplicateClasses: teacherClasses,
      initialTitle: 'Copy of Essay',
      initialAssignmentTypeId: 'type-2',
      initialPrompt: 'Duplicate prompt',
    }).root;

    expectText(`0 of ${teacherClasses.length} selected`);
    expect(
      document.querySelector<HTMLButtonElement>('button[type="submit"]')!
        .disabled
    ).toBe(true);
  });

  it('names a tutor-off assignment a cold write', () => {
    root = renderSheet().root;
    expectNoText('Cold write');

    act(() => {
      controlById('assignment-create-tutor-enabled').click();
    });

    expectText('Cold write');
  });

  it('shows the grading assistant strictness picker to teachers', () => {
    root = renderSheet().root;

    act(() => {
      controlById('assignment-create-change-grading').click();
    });

    expectText('Grading Assistant');
    expectText('Set the level based on your students.');
    expectText('Beginner');
    expectText('Intermediate');
    expectText('Advanced');

    // Each level explains its reading posture on hover -- never a point
    // adjustment, which is the framing Brian Connell objected to.
    expectText(
      'The assistant reads gently, expecting a writer still learning the fundamentals.'
    );
    expectText(
      'The assistant reads at the standard expected for the grade level.'
    );
    expectText(
      'The assistant reads demandingly, expecting polished and precise writing.'
    );
    expectNoText('point adjustment');

    expect(inputByName('gradingAssistantStrictnessLevel').value).toBe(
      'beginner'
    );
  });

  it('rests as a plain-language grading summary with nothing to expand past', () => {
    root = renderSheet().root;

    expectText('Graded out of 100 points, read at the beginner level.');
    // The old block stated the same facts four times over three nested boxes.
    expectNoText('Grade Configuration');
    expectNoText('Default point value');
    expectNoText('Default grading type');
    expectNoText('By default: Step grading');
    expectNoText('Customize Grading');
    expectNoText('Total Point Values');
    expectNoText('Grading Total');
    expectNoText('AI');
    expect(inputByName('pointValue').value).toBe('100');
    expect(inputByName('gradingMode').value).toBe('bands');
    expect(inputByName('rubricTotalPoints').value).toBe('');
    expect(document.getElementById('assignment-create-point-value')).toBeNull();
  });

  it('opens every grading control behind one Change affordance', () => {
    root = renderSheet().root;

    act(() => {
      controlById('assignment-create-change-grading').click();
    });

    expectText('Point value');
    expectText('Grading Assistant');
    expectText('Set the level based on your students.');
    expectNoText('Customize Grading');
    expect(controlById('assignment-create-point-value')).toHaveProperty(
      'readOnly',
      false
    );
    expect(inputByName('pointValue').value).toBe('100');
  });

  it('summarizes the settings actually in force, not the defaults', () => {
    root = renderSheet({
      initialPointValue: 250,
      initialGradingMode: 'bands',
      initialGradingAssistantStrictnessLevel: 'advanced',
    }).root;

    expectText(
      'Graded out of 250 points, read at the advanced level.'
    );
    expect(inputByName('pointValue').value).toBe('250');
    expect(inputByName('gradingMode').value).toBe('bands');
  });

  // Scoring behavior selector removed — always bands now

  // `rubricTotalPoints` rescales the rubric's own scale and the `max_score`
  // handed to the grading assistant. It is not the gradebook total, and
  // syncing it to `pointValue` breaks percentage math on 1-5 rubrics. This
  // sheet therefore carries an existing override through untouched and never
  // mints a new one.
  it('preserves an existing rubric scale override without exposing it', () => {
    root = renderSheet({
      initialRubricTotalPoints: 40,
      initialPointValue: 250,
      initialGradingMode: 'bands',
    }).root;

    act(() => {
      controlById('assignment-create-change-grading').click();
    });

    // The gradebook total and the rubric scale stay independent.
    expect(inputByName('rubricTotalPoints').value).toBe('40');
    expect(inputByName('pointValue').value).toBe('250');
    expectNoText('Total Point Values');
    expectNoText('40');
  });

  it('preselects but does not lock assignment type from dashboard quick create', () => {
    root = renderSheet({
      entryPoint: 'dashboard',
      initialAssignmentTypeId: 'type-2',
    }).root;

    expect(inputByName('assignmentTypeId').value).toBe('type-2');

    const assignmentTypeTrigger = document.querySelector(
      'button[role="combobox"]'
    ) as HTMLButtonElement | null;
    expect(assignmentTypeTrigger).not.toBeNull();
    expect(assignmentTypeTrigger!.disabled).toBe(false);
  });

  it('submits selected class ids for bulk create entry points', () => {
    root = renderSheet({
      entryPoint: 'dashboard',
    }).root;

    expect(allInputsByName('classIds')).toHaveLength(0);

    act(() => {
      controlById('assignment-create-class-class-1').click();
    });

    const classIds = allInputsByName('classIds').map((input) => input.value);
    expect(classIds).toEqual(['class-1']);
  });

  it('enables every class checkbox when no class is fixed', () => {
    root = renderSheet({
      teacherClasses: threeTeacherClasses,
      initialClassIds: [],
    }).root;

    for (const classId of ['class-1', 'class-2', 'class-3']) {
      const control = controlById(`assignment-create-class-${classId}`);
      expect((control as HTMLButtonElement).disabled).toBe(false);
    }

    act(() => {
      controlById('assignment-create-class-class-1').click();
      controlById('assignment-create-class-class-2').click();
    });

    expect(allInputsByName('classIds').map((input) => input.value).sort()).toEqual(
      ['class-1', 'class-2']
    );
  });

  it('disables class checkboxes when fixedClassId is set', () => {
    root = renderSheet({
      teacherClasses: threeTeacherClasses,
      fixedClassId: 'class-1',
    }).root;

    for (const classId of ['class-1', 'class-2', 'class-3']) {
      const control = controlById(`assignment-create-class-${classId}`);
      expect((control as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('keeps extracted PDF fields when route data refreshes while the sheet stays open', () => {
    const extractData = {
      success: true,
      title: 'Extracted PDF Assignment',
      prompt: 'Extracted prompt from Anthropic PDF processing.',
    };

    root = renderSheet({
      extractFetcher: idleFetcher(extractData),
    }).root;

    expect(inputByName('title').value).toBe('Extracted PDF Assignment');
    expect(textareaByName('prompt').value).toBe(
      'Extracted prompt from Anthropic PDF processing.'
    );

    act(() => {
      root!.render(
        <AssignmentCreationSheetContent
          open
          onOpenChange={() => {}}
          entryPoint="dashboard"
          assignmentTypes={assignmentTypes.map((assignmentType) => ({
            ...assignmentType,
          }))}
          teacherClasses={teacherClasses.map((klass) => ({ ...klass }))}
          createFetcher={idleFetcher()}
          extractFetcher={idleFetcher(extractData)}
          renderSheet={false}
        />
      );
    });

    expect(inputByName('title').value).toBe('Extracted PDF Assignment');
    expect(textareaByName('prompt').value).toBe(
      'Extracted prompt from Anthropic PDF processing.'
    );
  });

  it('exposes an optional PDF attachment input independent from the prompt', () => {
    root = renderSheet().root;

    const form = document.querySelector('form')!;
    expect(form.getAttribute('enctype')).toBe('multipart/form-data');
    const attachment = inputByName('promptAttachment');
    expect(attachment.getAttribute('type')).toBe('file');
    expect(attachment.getAttribute('accept')).toContain('application/pdf');
  });

  it('shows an extract-from-PDF button inside the prompt field', () => {
    root = renderSheet().root;

    const extractButton = buttonByLabel('Extract assignment text from PDF');
    expect(extractButton.textContent).toContain('Extract from PDF');
  });

  it('shows a red warning when PDF extraction was truncated at the token limit', () => {
    root = renderSheet({
      extractFetcher: idleFetcher({
        success: true,
        title: 'Extracted Title',
        prompt: 'Truncated prompt text',
        truncated: true,
      }),
    }).root;

    expectText('cut off');
    const warning = Array.from(document.querySelectorAll('p')).find((el) =>
      el.textContent?.includes('cut off')
    );
    expect(warning?.className).toContain('text-destructive');
  });

  it('does not show a truncation warning for a complete extraction', () => {
    root = renderSheet({
      extractFetcher: idleFetcher({
        success: true,
        title: 'Extracted Title',
        prompt: 'Complete prompt text',
        truncated: false,
      }),
    }).root;

    expectNoText('cut off');
  });

  it('uses the shared creation API fields when creating from a class page', () => {
    root = renderSheet({
      entryPoint: 'class',
      fixedClassId: 'class-1',
    }).root;

    expect(inputByName('classIds').value).toBe('class-1');
    const classControl = controlById('assignment-create-class-class-1');
    expect(isChecked(classControl)).toBe(true);
    expect((classControl as HTMLButtonElement).disabled).toBe(true);
  });

  describe('library assignment types (AP History retired)', () => {
    const apHistory = {
      id: 'type-apush',
      title: 'AP History Essay',
      description: 'Opens the AP prompt library',
      href: '/app/assignment-types/type-apush?classId=class-1',
    };

    function openTypeSelect() {
      act(() => {
        controlById('assignment-create-type').click();
      });
    }

    function chooseTypeFromSearch(title: string) {
      openTypeSelect();
      const item = Array.from(
        document.querySelectorAll('[role="option"]')
      ).find((el) => el.textContent?.includes(title));
      expect(item).not.toBeNull();
      act(() => {
        (item as HTMLElement).click();
      });
    }

    it('labels the type picker "Assignment type"', () => {
      root = renderSheet({ entryPoint: 'class', fixedClassId: 'class-1' }).root;
      const trigger = controlById('assignment-create-type');
      const label = document.querySelector('label[for="assignment-create-type"]');
      expect(label?.textContent).toBe('Assignment type');
      expect(trigger.getAttribute('role')).toBe('combobox');
    });

    it('does not list AP History among searchable assignment types', () => {
      root = renderSheet({
        entryPoint: 'class',
        fixedClassId: 'class-1',
        libraryAssignmentTypes: [apHistory],
      }).root;
      openTypeSelect();
      expect(document.body.textContent).not.toContain('AP History Essay');
    });

    it('choosing an ordinary type still stays in the sheet', () => {
      const navigate = mock();
      root = renderSheet({
        entryPoint: 'class',
        fixedClassId: 'class-1',
        libraryAssignmentTypes: [apHistory],
        navigate,
      }).root;

      chooseTypeFromSearch('Class Starter');

      expect(navigate).not.toHaveBeenCalled();
      expect(inputByName('assignmentTypeId').value).toBe('type-2');
    });

    it('offers no library types while editing an assignment', () => {
      root = renderSheet({
        entryPoint: 'class',
        fixedClassId: 'class-1',
        libraryAssignmentTypes: [apHistory],
        editingAssignment: { id: 'existing' },
        initialAssignmentTypeId: 'type-1',
        initialPrompt: 'Prompt',
      }).root;
      openTypeSelect();
      expect(document.body.textContent).not.toContain('AP History Essay');
    });
  });

  it('marks the title required and blocks submit while it is empty when titleRequired is set', () => {
    root = renderSheet({
      entryPoint: 'class',
      fixedClassId: 'class-1',
      initialPrompt: 'A prompt from the library.',
      titleRequired: true,
    }).root;

    expectText('Title');
    expectNoText('Title (optional)');
    expect(inputByName('title').required).toBe(true);

    // Everything else is satisfied (class, prompt, point value), so an empty
    // title is the only thing blocking submit.
    expect(
      document.querySelector<HTMLButtonElement>('button[type="submit"]')!
        .disabled
    ).toBe(true);
  });

  it('allows submit once a required title is present', () => {
    root = renderSheet({
      entryPoint: 'class',
      fixedClassId: 'class-1',
      initialPrompt: 'A prompt from the library.',
      initialTitle: 'Ambition in Macbeth',
      titleRequired: true,
    }).root;

    expect(inputByName('title').value).toBe('Ambition in Macbeth');
    expect(
      document.querySelector<HTMLButtonElement>('button[type="submit"]')!
        .disabled
    ).toBe(false);
  });

  it('keeps the title optional by default', () => {
    root = renderSheet({
      entryPoint: 'class',
      fixedClassId: 'class-1',
      initialPrompt: 'A prompt from the library.',
    }).root;

    expectText('Title (optional)');
    expect(inputByName('title').required).toBe(false);
    expect(
      document.querySelector<HTMLButtonElement>('button[type="submit"]')!
        .disabled
    ).toBe(false);
  });

  it('clears the point value when submit for grade is disabled', () => {
    root = renderSheet({
      entryPoint: 'dashboard',
    }).root;

    act(() => {
      controlById('assignment-create-submit-for-grade').click();
    });

    expectNoText('Point value');
    expect(inputByName('pointValue').value).toBe('');
  });
  // Both halves of the feature switch are asserted here rather than one being
  // deleted, so flipping SAVED_ASSIGNMENTS_ENABLED back on restores the
  // original expectation instead of quietly leaving it untested.
  it.skipIf(SAVED_ASSIGNMENTS_ENABLED)(
    'keeps the save-for-reuse option out of the sheet while My Saved Assignments is off',
    () => {
      root = renderSheet({ entryPoint: 'dashboard' }).root;

      expectNoText('Save to My Saved Assignments');
    }
  );

  it.skipIf(!SAVED_ASSIGNMENTS_ENABLED)(
    'offers to keep the assignment, off by default, on the bulk-create entry points',
    () => {
      root = renderSheet({ entryPoint: 'dashboard' }).root;

      expectText('Save to My Saved Assignments');
      const control = controlById('assignment-create-save-for-reuse');
      expect(isChecked(control)).toBe(false);
      // The hidden field is what the action reads when the box is left alone.
      expect(allInputsByName('saveForReuse')[0].value).toBe('false');

      act(() => {
        control.click();
      });

      expect(isChecked(controlById('assignment-create-save-for-reuse'))).toBe(
        true
      );
      expect(
        allInputsByName('saveForReuse').map((input) => input.value)
      ).toContain('true');
    }
  );

  it('hides the keep-for-reuse option on the class entry point, which cannot save', () => {
    root = renderSheet({ entryPoint: 'class', fixedClassId: 'class-1' }).root;

    expectNoText('Save to My Saved Assignments');
  });

  it('pre-fills every setting when reusing a saved assignment', () => {
    root = renderSheet({
      entryPoint: 'dashboard',
      initialAssignmentTypeId: 'type-2',
      initialTitle: 'Ambition in Macbeth',
      initialPrompt: 'A prompt kept from last term.',
      initialSubmitForGrade: false,
      initialPointValue: 50,
      initialTutorEnabled: false,
    }).root;

    expect(inputByName('assignmentTypeId').value).toBe('type-2');
    expect(inputByName('title').value).toBe('Ambition in Macbeth');
    expect(textareaByName('prompt').value).toBe(
      'A prompt kept from last term.'
    );
    expect(isChecked(controlById('assignment-create-submit-for-grade'))).toBe(
      false
    );
    expect(isChecked(controlById('assignment-create-tutor-enabled'))).toBe(
      false
    );
    expectNoText('Point value');
  });

  it('restores the saved point value when the assignment is graded', () => {
    root = renderSheet({
      entryPoint: 'dashboard',
      initialPrompt: 'A prompt kept from last term.',
      initialPointValue: 25,
    }).root;

    expect(inputByName('pointValue').value).toBe('25');
  });

  describe('collaborative drafts', () => {
    it('offers the group project toggle for collaboration-supported types', () => {
      root = renderSheet({
        entryPoint: 'assignment-type',
        fixedAssignmentTypeId: 'type-1',
      }).root;

      expect(
        document.getElementById('assignment-create-collaboration-enabled')
      ).not.toBeNull();
      expectText('Group project');
      expectText('Turn on for a collaborative document.');
    });

    it('hides the group project toggle for types without collaboration', () => {
      root = renderSheet({
        entryPoint: 'assignment-type',
        fixedAssignmentTypeId: 'type-2',
      }).root;

      expect(
        document.getElementById('assignment-create-collaboration-enabled')
      ).toBeNull();
    });

    it('shows the frozen toggle when editing an existing collaborative assignment', () => {
      root = renderSheet({
        entryPoint: 'dashboard',
        editingAssignment: { id: 'a-1' },
        initialCollaborationEnabled: true,
      }).root;

      expect(
        controlById('assignment-create-collaboration-enabled')
      ).not.toBeNull();
      expect(
        isChecked(controlById('assignment-create-collaboration-enabled'))
      ).toBe(true);
    });

  });

  it('prefills Daily Pages at 20 points for new assignments', () => {
    root = renderSheet({
      entryPoint: 'assignment-type',
      fixedAssignmentTypeId: 'daily-pages',
      assignmentTypes: [
        ...assignmentTypes,
        {
          id: 'daily-pages',
          title: 'Daily Pages',
          kind: 'daily_pages',
          rubricName: null,
          collaborationSupported: false,
          gradesGrammar: false,
        },
      ],
    }).root;

    expect(inputByName('pointValue').value).toBe('20');
    expect(inputByName('gradingAssistantStrictnessLevel').value).toBe(
      'beginner'
    );
  });

  it('shows scaled engagement tiers when the grading panel is open', () => {
    root = renderSheet({
      entryPoint: 'assignment-type',
      fixedAssignmentTypeId: 'daily-pages',
      initialPointValue: 12,
      assignmentTypes: [
        ...assignmentTypes,
        {
          id: 'daily-pages',
          title: 'Daily Pages',
          kind: 'daily_pages',
          rubricName: null,
          collaborationSupported: false,
          gradesGrammar: false,
        },
      ],
    }).root;

    act(() => {
      controlById('assignment-create-change-grading').click();
    });

    expectText('Not Present');
    expectText('Excellent');
    expect(
      document.querySelector('[data-testid="assignment-create-engagement-bands"]')
    ).not.toBeNull();
  });

  it('requires at least five points for SJP Daily Pages (null kind, engagement rubric)', () => {
    root = renderSheet({
      entryPoint: 'assignment-type',
      fixedAssignmentTypeId: 'sjp-daily-pages',
      assignmentTypes: [
        ...assignmentTypes,
        {
          id: 'sjp-daily-pages',
          title: 'SJP Daily Pages',
          kind: null,
          rubricName: 'daily-pages-engagement',
          collaborationSupported: false,
          gradesGrammar: false,
        },
      ],
    }).root;

    act(() => {
      controlById('assignment-create-change-grading').click();
    });

    expect(inputByName('pointValue').getAttribute('min')).toBe('5');
    expectText('need at least 5 points when graded');
  });

  // The original builder, kept as the flag-off path. These pin it so
  // switching the new builder off always lands on exactly what shipped.
  describe('exit tickets (v3 builder)', () => {
    function renderV3Sheet(
      props: Partial<Parameters<typeof AssignmentCreationSheetContent>[0]> = {}
    ) {
      return renderSheet({
        assignmentTypes: exitTicketAssignmentTypes,
        fixedAssignmentTypeId: 'exit-1',
        fixedClassId: 'class-1',
        exitTicketBuilderV3Enabled: true,
        ...props,
      });
    }

    function submitButton() {
      return document.querySelector<HTMLButtonElement>(
        'button[type="submit"]'
      )!;
    }

    it('stays on the quick builder while the flag is off', () => {
      root = renderV3Sheet({ exitTicketBuilderV3Enabled: false }).root;
      controlById('assignment-create-exit-ticket-kind-reflection');
      expect(document.querySelector('input[name="promptAttachment"]')).not.toBeNull();
      expect(document.querySelector('input[name="exitTicketActivity"]')).toBeNull();
    });

    function choose(choice: string) {
      act(() => {
        controlById(`assignment-create-exit-ticket-choice-${choice}`).click();
      });
    }

    function promptBox() {
      return controlById(
        'assignment-create-exit-ticket-prompt'
      ) as HTMLTextAreaElement;
    }

    it('drops the attachment and grading, and opens on “What I learned” ready to create', () => {
      root = renderV3Sheet().root;

      expect(document.querySelector('input[name="promptAttachment"]')).toBeNull();
      expectNoText('Attachment (optional)');
      expectNoText('Walk me through it');
      expectNoText('Grade this ticket');
      expectNoText('What are you checking for?');
      expect(
        document.getElementById('assignment-create-exit-ticket-graded')
      ).toBeNull();
      expectText('What will students do?');
      for (const choice of [
        'reflect-learned',
        'reflect-interesting',
        'reflect-wondering',
        'reflect-custom',
        'explain-concept',
        'answer-question',
        'engage-text',
      ]) {
        controlById(`assignment-create-exit-ticket-choice-${choice}`);
      }
      expect(
        isChecked(
          controlById('assignment-create-exit-ticket-choice-reflect-learned')
        )
      ).toBe(true);
      // A fixed reflection has nothing to type.
      expect(
        document.getElementById('assignment-create-exit-ticket-prompt')
      ).toBeNull();

      const learned = exitTicketStarterOption('learned')!.prompt;
      expect(inputByName('exitTicketActivity').value).toBe('reflect');
      expect(inputByName('exitTicketKind').value).toBe('reflection');
      expect(inputByName('exitTicketMode').value).toBe('basic');
      expect(inputByName('exitTicketStarter').value).toBe('learned');
      expect(inputByName('exitTicketPromptText').value).toBe(learned);
      expect(inputByName('prompt').value).toBe(
        `${learned}\n\n${EXIT_TICKET_EXPLAIN_CLOSER}`
      );
      expect(inputByName('submitForGrade').value).toBe('false');
      expect(submitButton().disabled).toBe(false);
    });

    it('every fixed reflection is ready to create; the teacher’s own needs a question', () => {
      root = renderV3Sheet().root;

      for (const starter of ['interesting', 'wondering'] as const) {
        choose(`reflect-${starter}`);
        expect(inputByName('prompt').value).toBe(
          exitTicketStarterOption(starter)!.prompt
        );
        expect(submitButton().disabled).toBe(false);
      }

      choose('reflect-custom');
      expect(submitButton().disabled).toBe(true);
      act(() => {
        setTextareaValue(promptBox(), 'What will you try tomorrow?');
      });
      expect(inputByName('prompt').value).toBe('What will you try tomorrow?');
      expect(document.querySelector('input[name="exitTicketStarter"]')).toBeNull();
      expect(submitButton().disabled).toBe(false);
    });

    it('“explain a concept” asks only for the concept', () => {
      root = renderV3Sheet().root;
      choose('explain-concept');

      expect(submitButton().disabled).toBe(true);
      act(() => {
        setTextareaValue(
          controlById('assignment-create-exit-ticket-topic') as HTMLTextAreaElement,
          'irony'
        );
      });
      expect(inputByName('exitTicketTopic').value).toBe('irony');
      expect(inputByName('prompt').value).toBe(
        `In your own words, explain irony.\n\n${EXIT_TICKET_EXPLAIN_CLOSER}`
      );
      expect(submitButton().disabled).toBe(false);
    });

    it('a check asks whether there is a correct answer, and only then for it', () => {
      root = renderV3Sheet().root;
      choose('answer-question');

      act(() => {
        setTextareaValue(promptBox(), 'Who is Allie?');
      });
      expect(inputByName('exitTicketKind').value).toBe('check');
      expect(inputByName('exitTicketMode').value).toBe('specific');
      expect(inputByName('prompt').value).toBe('Who is Allie?');
      // Answered for the teacher, so it can never hold Create back.
      expect(inputByName('exitTicketAnswerType').value).toBe('subjective');
      expect(
        document.querySelector('textarea[name="exitTicketLessonMustMention"]')
      ).toBeNull();
      expect(submitButton().disabled).toBe(false);

      act(() => {
        controlById('assignment-create-exit-ticket-answer-objective').click();
      });
      expect(inputByName('exitTicketAnswerType').value).toBe('objective');
      expect(
        document.querySelectorAll('textarea[name="exitTicketLessonMustMention"]')
      ).toHaveLength(1);
      // The answer box is optional and does not block Create.
      expect(submitButton().disabled).toBe(false);
      act(() => {
        setTextareaValue(
          textareaByName('exitTicketLessonMustMention'),
          'His younger brother. “His brother” is enough.'
        );
      });
      expect(submitButton().disabled).toBe(false);
    });

    it('reopens a stored v3 ticket on its choice, prompt and answer', () => {
      root = renderV3Sheet({
        initialExitTicketConfig: {
          schemaVersion: 1,
          mode: 'specific',
          kind: 'check',
          activity: 'engage-text',
          promptText: 'Find the volta.',
          focus: 'understand-text',
          topic: 'Find the volta',
          answerType: 'objective',
        },
      }).root;
      expect(
        isChecked(controlById('assignment-create-exit-ticket-choice-engage-text'))
      ).toBe(true);
      expect(promptBox().value).toBe('Find the volta.');
      expect(
        isChecked(controlById('assignment-create-exit-ticket-answer-objective'))
      ).toBe(true);
    });

    it('reads a planner hand-off in the quick builder’s terms', () => {
      root = renderV3Sheet({
        initialExitTicketMode: 'specific',
        initialExitTicketFocus: 'explain-concept',
        initialExitTicketTopic: 'weathering and erosion',
        initialExitTicketAnswerType: 'objective',
      }).root;
      expect(
        isChecked(
          controlById('assignment-create-exit-ticket-choice-explain-concept')
        )
      ).toBe(true);
      expect(
        (controlById('assignment-create-exit-ticket-topic') as HTMLInputElement)
          .value
      ).toBe('weathering and erosion');
    });

    it('a planner link that asked for a grade still creates an ungraded ticket', () => {
      root = renderV3Sheet({
        initialExitTicketGradebook: { submitForGrade: true, pointValue: 5 },
      }).root;
      expect(inputByName('submitForGrade').value).toBe('false');
      expect(submitButton().disabled).toBe(false);
    });

    it('editing a ticket that is already graded keeps its grade', () => {
      root = renderV3Sheet({
        editingAssignment: { id: 'a-1' },
        initialSubmitForGrade: true,
        initialPointValue: 5,
        initialExitTicketGrading: { basis: 'bands' },
      }).root;
      expectNoText('Grade this ticket');
      expect(inputByName('submitForGrade').value).toBe('true');
      expect(inputByName('pointValue').value).toBe('5');
      expect(inputByName('exitTicketGradingBasis').value).toBe('bands');
    });

    it('labels each check by what students will do', () => {
      root = renderV3Sheet().root;
      expectText('Have students explain a concept in their own words');
      expectText('Have students answer a question you ask');
      expectText('Have students understand or grapple with a text or source');
    });

    it('the questions line is an optional checkbox, off until ticked', () => {
      root = renderV3Sheet().root;
      const line = () =>
        controlById('assignment-create-exit-ticket-invites-questions');
      expect(isChecked(line())).toBe(false);
      expect(inputByName('exitTicketInvitesQuestions').value).toBe('false');
      expect(inputByName('prompt').value).not.toContain(
        EXIT_TICKET_QUESTIONS_LINE
      );
      act(() => {
        line().click();
      });
      expect(inputByName('exitTicketInvitesQuestions').value).toBe('true');
      expect(inputByName('prompt').value).toEndWith(EXIT_TICKET_QUESTIONS_LINE);
      expectText(EXIT_TICKET_QUESTIONS_LINE);
      expect(submitButton().disabled).toBe(false);

      // Not offered where the prompt already asks for a question.
      choose('reflect-wondering');
      expect(
        document.getElementById('assignment-create-exit-ticket-invites-questions')
      ).toBeNull();
      expect(inputByName('prompt').value).not.toContain(
        EXIT_TICKET_QUESTIONS_LINE
      );
    });

    it('asks one optional question for Yawp!, in place of the lesson notes', () => {
      root = renderV3Sheet().root;
      expectText('Anything Yawp! should know to give useful feedback?');
      expectNoText('Add notes about the lesson');
      expect(
        document.querySelector('textarea[name="exitTicketLessonWatchFor"]')
      ).toBeNull();
      // Blank is fine.
      expect(submitButton().disabled).toBe(false);
      act(() => {
        setTextareaValue(
          textareaByName('exitTicketLessonMainPoints'),
          'We read chapters 1 to 3.'
        );
      });
      expect(submitButton().disabled).toBe(false);
      expect(textareaByName('exitTicketLessonMainPoints').value).toBe(
        'We read chapters 1 to 3.'
      );
    });

    it('describes the correct answer in its own box, labelled optional', () => {
      root = renderV3Sheet().root;
      choose('answer-question');
      act(() => {
        controlById('assignment-create-exit-ticket-answer-objective').click();
      });
      expectText('Describe the correct answer');
      expect(
        textareaByName('exitTicketLessonMustMention').getAttribute('id')
      ).toBe('assignment-create-exit-ticket-answer-context');
    });

    describe('a Lesson Planner hand-off', () => {
      // The link the planner's card opens, read back the way the assignment
      // type page reads it, into the props that page gives the sheet.
      function handOff(block: string, flag: boolean) {
        const [ticket] = readPlannedExitTickets(
          '```yawp-exit-ticket\n' + block + '\n```'
        ).tickets;
        if (!ticket) throw new Error('block did not parse');
        const href = exitTicketCreateHref('exit-1', ticket);
        const prefill = readExitTicketPrefill(
          new URL(href, 'https://example.test').searchParams
        );
        if (!prefill) throw new Error('link did not prefill');
        return renderV3Sheet({
          exitTicketBuilderV3Enabled: flag,
          ...exitTicketSheetPropsFromPrefill(prefill),
        }).root;
      }

      const BLOCKS = {
        'a reflection': 'activity: reflect\nstarter: wondering',
        'a check with its answer':
          'activity: answer-question\npromptText: Who is Allie?\nanswer: yes\nmustMention: His younger brother.',
        'a check the planner marked graded':
          'activity: answer-question\npromptText: Who is Allie?\ngraded: yes\nbasis: understanding',
        'a concept to explain':
          'activity: explain-concept\ntopic: photosynthesis',
        'a graded legacy check with no criteria':
          'mode: specific\nfocus: explain-concept\ntopic: erosion\nanswer: subjective\ngraded: yes\nbasis: quality',
        'a graded legacy reflection with no criteria':
          'mode: basic\ngraded: yes\nbasis: quality',
      };

      for (const flag of [true, false]) {
        for (const [name, block] of Object.entries(BLOCKS)) {
          it(`${name} can be created right away (v3 ${flag ? 'on' : 'off'})`, () => {
            root = handOff(block, flag);
            expect(inputByName('prompt').value.trim()).not.toBe('');
            expect(submitButton().disabled).toBe(false);
          });
        }
      }

      it('opens on the planner’s question and correct answer', () => {
        root = handOff(BLOCKS['a check with its answer'], true);
        expect(promptBox().value).toBe('Who is Allie?');
        expect(
          isChecked(controlById('assignment-create-exit-ticket-answer-objective'))
        ).toBe(true);
        expect(textareaByName('exitTicketLessonMustMention').value).toBe(
          'His younger brother.'
        );
      });
    });

    it('still lets a teacher remove a file attached before v3', () => {
      root = renderV3Sheet({
        editingAssignment: { id: 'a-1', promptAttachmentName: 'old.pdf' },
      }).root;
      expectText('old.pdf');
      expect(document.querySelector('input[name="promptAttachment"]')).toBeNull();
    });
  });

  describe('exit tickets (quick builder)', () => {
    function renderQuickExitTicketSheet(
      props: Partial<Parameters<typeof AssignmentCreationSheetContent>[0]> = {}
    ) {
      return renderSheet({
        assignmentTypes: exitTicketAssignmentTypes,
        fixedAssignmentTypeId: 'exit-1',
        ...props,
      });
    }

    function submitButton() {
      return document.querySelector<HTMLButtonElement>(
        'button[type="submit"]'
      )!;
    }

    it('opens on an ungraded reflection that can be created straight away', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;

      expect(
        isChecked(controlById('assignment-create-exit-ticket-kind-reflection'))
      ).toBe(true);
      expect(
        isChecked(controlById('assignment-create-exit-ticket-kind-check'))
      ).toBe(false);
      expectText(BASIC_EXIT_TICKET_PROMPT);
      // Dual-write: the kind rides beside the mode the original form posts.
      expect(inputByName('exitTicketKind').value).toBe('reflection');
      expect(inputByName('exitTicketMode').value).toBe('basic');
      expect(inputByName('prompt').value).toInclude(BASIC_EXIT_TICKET_PROMPT);
      expect(submitButton().disabled).toBe(false);
      // No prompt box and none of the original builder's wording.
      expect(document.querySelector('textarea[name="prompt"]')).toBeNull();
      expectNoText('Basic exit ticket');
    });

    it('asks what to check for once the teacher picks a check', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;
      expectNoText('What are you checking for?');

      act(() => {
        controlById('assignment-create-exit-ticket-kind-check').click();
      });

      expectText('What are you checking for?');
      expectText('What specifically?');
      expectText('Is there a correct answer?');
      // Brian: the "is there a correct answer?" explanation is one line of
      // helper text on the field.
      expectText(
        'Say yes and fill in the acceptable answer(s). Say no and responses are graded on effort and overall quality.'
      );
      expect(inputByName('exitTicketKind').value).toBe('check');
      expect(inputByName('exitTicketMode').value).toBe('specific');
      // No topic, no answer: nothing to create yet.
      expect(submitButton().disabled).toBe(true);
    });

    it('reopens a stored check as a check', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketMode: 'specific',
        initialExitTicketFocus: 'explain-concept',
        initialExitTicketTopic: 'the causes of World War I',
        initialExitTicketAnswerType: 'objective',
      }).root;

      expect(
        isChecked(controlById('assignment-create-exit-ticket-kind-check'))
      ).toBe(true);
      expect(inputByName('exitTicketTopic').value).toBe(
        'the causes of World War I'
      );
      expect(inputByName('exitTicketAnswerType').value).toBe('objective');
      expectText('the causes of World War I');
      expect(submitButton().disabled).toBe(false);
    });

    it('offers suggested reflection prompts and composes the chosen one', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;

      expect(
        isChecked(
          controlById('assignment-create-exit-ticket-reflection-learned')
        )
      ).toBe(true);
      // The default posts nothing extra, so it stores exactly what v1 did.
      expect(
        document.querySelector('input[name="exitTicketReflectionPrompt"]')
      ).toBeNull();

      act(() => {
        controlById(
          'assignment-create-exit-ticket-reflection-wondering'
        ).click();
      });

      expect(inputByName('exitTicketReflectionPrompt').value).toBe('wondering');
      expect(inputByName('prompt').value).toInclude(
        'What is one question you still have'
      );
      expect(inputByName('prompt').value).not.toInclude(
        BASIC_EXIT_TICKET_PROMPT
      );
    });

    it('lets the teacher write their own reflection question', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;

      act(() => {
        controlById('assignment-create-exit-ticket-reflection-custom').click();
      });

      const box = textareaByName('exitTicketReflectionPromptText');
      expect(box).not.toBeNull();
      // Nothing written yet, nothing to create.
      expect(submitButton().disabled).toBe(true);

      act(() => {
        setTextareaValue(box!, 'What surprised you today?');
      });

      expect(inputByName('exitTicketReflectionPrompt').value).toBe('custom');
      expect(inputByName('prompt').value).toInclude(
        'What surprised you today?'
      );
      expect(submitButton().disabled).toBe(false);
    });

    it('reopens a stored reflection on the prompt it was given', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketReflectionPrompt: {
          id: 'custom',
          text: 'What surprised you today?',
        },
      }).root;

      expect(
        isChecked(
          controlById('assignment-create-exit-ticket-reflection-custom')
        )
      ).toBe(true);
      expect(textareaByName('exitTicketReflectionPromptText')!.value).toBe(
        'What surprised you today?'
      );
    });

    function turnGradingOn() {
      act(() => {
        controlById('assignment-create-exit-ticket-graded').click();
      });
    }

    function lastValue(name: string) {
      return allInputsByName(name).at(-1)?.value;
    }

    it('starts ungraded and asks for nothing about grading', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;

      expect(
        isChecked(controlById('assignment-create-exit-ticket-graded'))
      ).toBe(false);
      expect(lastValue('submitForGrade')).toBe('false');
      expectNoText('How many points?');
      // The original builder's grading radio is gone from this one.
      expect(
        document.getElementById('assignment-create-exit-ticket-for-points')
      ).toBeNull();
    });

    it('grading a reflection asks for points and defaults to completion', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;
      turnGradingOn();

      expect(lastValue('submitForGrade')).toBe('true');
      expect(
        (
          controlById(
            'assignment-create-exit-ticket-points'
          ) as HTMLInputElement
        ).value
      ).toBe('10');
      // Posted exactly once, from the builder, not also from the grading panel.
      expect(allInputsByName('pointValue')).toHaveLength(1);
      expect(
        isChecked(controlById('assignment-create-exit-ticket-basis-completion'))
      ).toBe(true);
      expect(inputByName('exitTicketGradingBasis').value).toBe('completion');
      expect(submitButton().disabled).toBe(false);
    });

    // The bug: every field shown was marked optional, and Create stayed
    // disabled until one of them was filled in.
    it('a quality-graded reflection can be created with the optional fields empty', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;
      turnGradingOn();
      act(() => {
        controlById('assignment-create-exit-ticket-basis-bands').click();
      });

      expectText('Main points of the lesson (optional)');
      expect(submitButton().disabled).toBe(false);
    });

    it('a graded check with a right answer asks for that answer', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketMode: 'specific',
        initialExitTicketFocus: 'explain-concept',
        initialExitTicketTopic: 'erosion',
        initialExitTicketAnswerType: 'objective',
      }).root;
      turnGradingOn();

      expectText('Correct answer or key points');
      expect(submitButton().disabled).toBe(true);
      act(() => {
        setTextareaValue(
          textareaByName('exitTicketLessonMustMention')!,
          'Weathering breaks rock; erosion moves it.'
        );
      });
      expect(submitButton().disabled).toBe(false);
    });

    it('a graded check without one can be created with what to assess left empty', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketMode: 'specific',
        initialExitTicketFocus: 'understand-text',
        initialExitTicketTopic: 'the second stanza',
        initialExitTicketAnswerType: 'subjective',
      }).root;
      turnGradingOn();

      expectText('What should be assessed? (optional)');
      expect(submitButton().disabled).toBe(false);
      act(() => {
        setTextareaValue(
          textareaByName('exitTicketAssessFor')!,
          'Points to a specific line'
        );
      });
      expect(submitButton().disabled).toBe(false);
    });

    it('is always graded with band scoring under the hood, with no steps option to pick', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialGradingMode: 'step',
      }).root;
      turnGradingOn();

      expect(inputByName('gradingMode').value).toBe('bands');
      expectText('Graded out of 10 points, read at the');
      act(() => {
        controlById('assignment-create-change-grading').click();
      });
      expect(
        document.getElementById('assignment-create-grading-mode-step')
      ).toBeNull();
      // Strictness is still the teacher's call.
      expectText('Grading Assistant');
      expectText('Set the level based on your students.');
    });

    it('opens graded when the lesson planner planned a graded ticket', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketGradebook: { submitForGrade: true, pointValue: 4 },
        initialExitTicketGrading: { basis: 'completion' },
      }).root;

      expect(
        isChecked(controlById('assignment-create-exit-ticket-graded'))
      ).toBe(true);
      expect(
        (
          controlById(
            'assignment-create-exit-ticket-points'
          ) as HTMLInputElement
        ).value
      ).toBe('4');
      expect(submitButton().disabled).toBe(false);
    });

    it('reopens a graded ticket on the criteria it was given', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        editingAssignment: { id: 'a-1' },
        initialSubmitForGrade: true,
        initialPointValue: 5,
        initialExitTicketGrading: { basis: 'bands', minSentences: 3 },
      }).root;

      expect(
        isChecked(controlById('assignment-create-exit-ticket-graded'))
      ).toBe(true);
      expect(
        isChecked(controlById('assignment-create-exit-ticket-basis-bands'))
      ).toBe(true);
      expect(inputByName('exitTicketMinSentences').value).toBe('3');
      expect(
        (
          controlById(
            'assignment-create-exit-ticket-points'
          ) as HTMLInputElement
        ).value
      ).toBe('5');
    });

    function elementWithText(text: string) {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT
      );
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent?.includes(text)) return node.parentElement!;
      }
      throw new Error(`No element with text: ${text}`);
    }

    function buttonByText(text: string) {
      const button = Array.from(document.querySelectorAll('button')).find(
        (candidate) => candidate.textContent?.trim() === text
      );
      expect(button).toBeDefined();
      return button!;
    }

    function isTuckedAway(element: Element) {
      const details = element.closest('details');
      return (
        Boolean(details && !details.open) ||
        Boolean(element.closest('[hidden]'))
      );
    }

    it('keeps tutor, groups and lesson notes under a closed "More options"', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;

      const more = controlById('assignment-create-exit-ticket-more-options');
      expect(more.tagName).toBe('DETAILS');
      expect((more as HTMLDetailsElement).open).toBe(false);
      for (const id of [
        'assignment-create-tutor-enabled',
        'assignment-create-exit-ticket-lesson-notes',
      ]) {
        expect(more.contains(controlById(id))).toBe(true);
      }
      // Tucked away is not switched off: the tutor still posts its value.
      expect(allInputsByName('tutorEnabled').length).toBeGreaterThan(0);
    });

    it('opens "More options" when there are lesson notes to show', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketLessonNotes: {
          mainPoints: 'Weathering breaks rock down.',
          mustMention: '',
          watchFor: '',
        },
      }).root;

      expect(
        (
          controlById(
            'assignment-create-exit-ticket-more-options'
          ) as HTMLDetailsElement
        ).open
      ).toBe(true);
    });

    it('puts the long explanations behind "Why?"', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketMode: 'specific',
      }).root;

      // Present for anyone who wants them, but not on screen by default.
      expect(isTuckedAway(elementWithText('Judged on the reasoning'))).toBe(
        true
      );
      expect(
        isTuckedAway(elementWithText('a tutor in the document would answer'))
      ).toBe(true);
      expect(
        isTuckedAway(elementWithText('nothing to lose by admitting'))
      ).toBe(true);
    });

    it('can walk the teacher through it one step at a time', () => {
      root = renderQuickExitTicketSheet({ fixedClassId: 'class-1' }).root;

      act(() => {
        buttonByText('Walk me through it').click();
      });
      expectText('Step 1 of 3');
      expect(
        isTuckedAway(controlById('assignment-create-exit-ticket-graded'))
      ).toBe(true);

      act(() => {
        buttonByText('Next').click();
      });
      expectText('Step 2 of 3');
      act(() => {
        buttonByText('Next').click();
      });
      expectText('Step 3 of 3');
      expect(
        isTuckedAway(controlById('assignment-create-exit-ticket-graded'))
      ).toBe(false);

      // Same state underneath: what posts is what the full form would post.
      expect(inputByName('exitTicketKind').value).toBe('reflection');
      expect(submitButton().disabled).toBe(false);

      act(() => {
        buttonByText('Show everything').click();
      });
      expectNoText('Step 1 of 3');
      expectNoText('Step 3 of 3');
    });

    it('will not create a check until the right-answer question is answered', () => {
      root = renderQuickExitTicketSheet({
        fixedClassId: 'class-1',
        initialExitTicketMode: 'specific',
        initialExitTicketFocus: 'explain-concept',
        initialExitTicketTopic: 'the causes of World War I',
      }).root;

      expect(submitButton().disabled).toBe(true);
      act(() => {
        controlById('assignment-create-exit-ticket-answer-objective').click();
      });
      expect(submitButton().disabled).toBe(false);
    });
  });
});

/**
 * Daily Pages "Paragraph type" and "Time students have to write" were removed
 * (never released). The form offers neither, on create or on edit, for any
 * type; values already stored on old assignments are kept but not shown.
 */
describe('AssignmentCreationSheetContent without writing conditions', () => {
  let root: Root | null = null;

  afterEach(() => {
    cleanup(root);
    root = null;
  });

  const types = [
    {
      id: 'daily-pages',
      title: 'Daily Pages',
      kind: 'daily_pages',
      collaborationSupported: true,
      gradesGrammar: true,
    },
  ];

  function expectNeitherField() {
    expect(document.querySelector('[name="writingTimeMinutes"]')).toBeNull();
    expect(document.querySelector('#assignment-create-writing-time')).toBeNull();
    expect(document.querySelector('[name="paragraphMode"]')).toBeNull();
    expect(document.querySelector('#assignment-create-paragraph-mode')).toBeNull();
    expectNoText('Time students have to write');
    expectNoText('Paragraph type');
    expectNoText('Any kind of paragraph');
  }

  it('offers neither setting when creating a Daily Pages assignment', () => {
    ({ root } = renderSheet({
      assignmentTypes: types,
      fixedAssignmentTypeId: 'daily-pages',
    }));

    expectNeitherField();
  });

  it('offers neither setting when editing a Daily Pages assignment', () => {
    ({ root } = renderSheet({
      assignmentTypes: types,
      fixedAssignmentTypeId: 'daily-pages',
      editingAssignment: { id: 'assignment-1' },
    }));

    expectNeitherField();
  });
});
