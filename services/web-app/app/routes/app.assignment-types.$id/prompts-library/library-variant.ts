/**
 * Which flavour of the open-ended prompt library an assignment type shows.
 *
 * The route has always picked this off the assignment type's title, which is
 * what teachers rename and what the library was keyed to before the split.
 * That stays; Class Starter simply joins Daily Pages as a title that gets the
 * library.
 *
 * The variant exists because the two mean different things to a teacher. A
 * Class Starter prompt is an open invitation to write, graded on effort. A
 * Daily Pages prompt sets a short piece that is graded formally — thinking,
 * structure, and grammar alike — so it reads a different corpus entirely.
 */
export const CLASS_STARTER_TITLE = 'class starter';
export const DAILY_PAGES_TITLE = 'daily pages';
/** What Daily Pages is called now (Brian, Nov 15). Both titles are the same type. */
export const SHORT_RESPONSE_TITLE = 'short response';

export type PromptLibraryVariant = 'class-starter' | 'daily-pages-graded';

/**
 * The freewrite corpus in this folder is Class Starter material: its prompts
 * invite writing without asking for the backing a graded entry is scored on.
 * Class Starter is the only thing that reads it now.
 */
export type OpenEndedPromptLibraryVariant = Extract<
  PromptLibraryVariant,
  'class-starter'
>;

export function usesOpenEndedLibrary(
  variant: PromptLibraryVariant | null
): variant is OpenEndedPromptLibraryVariant {
  return variant === 'class-starter';
}

/** The graded Daily Pages library, whose prompts always ask for the support. */
export function usesShortFormLibrary(variant: PromptLibraryVariant | null) {
  return variant === 'daily-pages-graded';
}

export function resolvePromptLibraryVariant({
  title,
  kind = null,
}: {
  title: string;
  /** Kind still selects a library when a teacher has renamed the type. */
  kind?: string | null;
}): PromptLibraryVariant | null {
  const normalized = title.trim().toLowerCase();

  if (normalized === CLASS_STARTER_TITLE || kind === 'class_starter') {
    return 'class-starter';
  }
  if (
    normalized === DAILY_PAGES_TITLE ||
    normalized === SHORT_RESPONSE_TITLE ||
    kind === 'daily_pages'
  ) {
    return 'daily-pages-graded';
  }
  return null;
}

/**
 * The Thesis-Driven Essay prompt library. Pre-writing uses it even when the
 * new landing page is off, because that page is where free-tier teachers are
 * told to pick a prompt.
 */
export function includesThesisPromptLibrary({
  isTeacher,
  isThesisEssay,
  kind,
  landingLibrary,
}: {
  isTeacher: boolean;
  isThesisEssay: boolean;
  kind?: string | null;
  landingLibrary?: string | null;
}) {
  if (!isTeacher) return false;
  if (isThesisEssay) return true;
  if (kind === 'prewriting') return true;
  return landingLibrary === 'thesis';
}
