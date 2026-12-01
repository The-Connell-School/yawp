import { expect, test } from 'bun:test';
import {
  classGradePrefill,
  isStarterClassGradeConstraintError,
  parseClassPreparation,
  needsClassPreparation,
} from './class-preparation';

test('prefills only supported, unambiguous application grades', () => {
  for (const grade of ['6', '7', '8', '9', '10', '11', '12', 'mixed'])
    expect(classGradePrefill(grade)).toBe(grade);
  for (const grade of ['', '5', '9–12', 'college', null])
    expect(classGradePrefill(grade)).toBe('');
});

test('validates and bounds class details without silently truncating', () => {
  expect(parseClassPreparation(' AP English 11 ', '11')).toEqual({
    ok: true,
    className: 'AP English 11',
    grade: '11',
  });
  for (const name of ['', '  ', 'x'.repeat(101), 'Class\u0000'])
    expect(parseClassPreparation(name, '11').ok).toBe(false);
  for (const grade of ['', '5', '11th', 'mixed extra'])
    expect(parseClassPreparation('English', grade).ok).toBe(false);
});

test('only new eligible applications need preparation; never rewind approval', () => {
  const app = {
    status: 'ACCOUNT_CREATED',
    starterClassName: null,
    starterClassGrade: null,
  };
  expect(needsClassPreparation(app, true)).toBe(true);
  expect(needsClassPreparation(app, false)).toBe(false);
  expect(
    needsClassPreparation(
      { ...app, starterClassName: 'English', starterClassGrade: '11' },
      true
    )
  ).toBe(false);
  for (const status of [
    'LEAD',
    'INVITED',
    'ADMIN_SUBMITTED',
    'SENT',
    'MANUAL_REVIEW',
    'APPROVED',
    'REJECTED',
    'EXPIRED',
  ]) {
    expect(needsClassPreparation({ ...app, status }, true)).toBe(false);
  }
});

test('parseClassPreparation accepts every CLASS_GRADES value including 7', () => {
  expect(parseClassPreparation('ELA 7', '7')).toEqual({
    ok: true,
    className: 'ELA 7',
    grade: '7',
  });
  for (const grade of ['6', '7', '8', '9', '10', '11', '12', 'mixed'])
    expect(parseClassPreparation('English', grade).ok).toBe(true);
});

test('isStarterClassGradeConstraintError detects the Postgres check only', () => {
  expect(
    isStarterClassGradeConstraintError({
      name: 'PrismaClientKnownRequestError',
      code: 'P2039',
      message:
        'Database error. Code: `23514`. Message: `new row for relation "FreeTierApplication" violates check constraint "FreeTierApplication_starterClassGrade_check"`',
    })
  ).toBe(true);
  expect(
    isStarterClassGradeConstraintError({
      code: '23514',
      message: 'violates check constraint "FreeTierApplication_starterClassGrade_check"',
    })
  ).toBe(true);
  expect(
    isStarterClassGradeConstraintError({
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
      message: 'Unique constraint failed on the fields: (`email`)',
    })
  ).toBe(false);
  expect(isStarterClassGradeConstraintError(new Error('boom'))).toBe(false);
  expect(isStarterClassGradeConstraintError(null)).toBe(false);
});
