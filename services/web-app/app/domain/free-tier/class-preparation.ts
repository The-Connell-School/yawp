export const CLASS_GRADES = [
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
  'mixed',
] as const;
export const MAX_CLASS_NAME = 100;

export function classGradePrefill(value: string | null | undefined): string {
  return CLASS_GRADES.includes(value as (typeof CLASS_GRADES)[number])
    ? value!
    : '';
}

export function parseClassPreparation(className: string, grade: string) {
  const name = className.trim();
  const errors = {
    className:
      !name ||
      name.length > MAX_CLASS_NAME ||
      /[\u0000-\u001f\u007f]/.test(className)
        ? 'Enter a class name with 1–100 characters.'
        : undefined,
    grade: !classGradePrefill(grade)
      ? 'Choose a grade from 6 through 12, or mixed grades.'
      : undefined,
  };
  if (errors.className || errors.grade) return { ok: false as const, errors };
  return { ok: true as const, className: name, grade };
}

/** True when a Prisma/Postgres error is the starterClassGrade check constraint. */
export function isStarterClassGradeConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    meta?: unknown;
  };
  const blob = [e.code, e.message, e.name, JSON.stringify(e.meta ?? '')]
    .filter((part) => part != null && part !== '')
    .join(' ');
  return (
    blob.includes('starterClassGrade_check') ||
    (blob.includes('23514') && blob.includes('starterClassGrade'))
  );
}

export function needsClassPreparation(
  app: {
    status: string;
    starterClassName?: string | null;
    starterClassGrade?: string | null;
  } | null,
  enabled: boolean
) {
  return (
    enabled &&
    app?.status === 'ACCOUNT_CREATED' &&
    !parseClassPreparation(
      app.starterClassName ?? '',
      app.starterClassGrade ?? ''
    ).ok
  );
}
