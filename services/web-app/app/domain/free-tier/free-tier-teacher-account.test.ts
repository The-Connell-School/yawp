import { expect, test } from 'bun:test';
import { TERMS_VERSION } from '~/domain/terms/terms-version';
import { freeTierTeacherUserData } from './free-tier-teacher-account';

const agreedAt = new Date('2026-11-30T14:25:00.000Z');

test('a new teacher account stores the terms date and version', () => {
  expect(
    freeTierTeacherUserData({
      email: 'teacher@school.edu',
      name: '  Ada Lovelace  ',
      passwordHash: 'hash',
      termsAcceptedAt: agreedAt,
      termsVersion: TERMS_VERSION,
    })
  ).toEqual({
    email: 'teacher@school.edu',
    name: 'Ada Lovelace',
    termsAcceptedAt: agreedAt,
    termsVersion: TERMS_VERSION,
    password: { create: { hash: 'hash' } },
  });
});

test('a passwordless existing user stores the same terms agreement', () => {
  expect(
    freeTierTeacherUserData({
      name: 'Ada',
      passwordHash: 'hash',
      termsAcceptedAt: agreedAt,
      termsVersion: TERMS_VERSION,
    })
  ).toEqual({
    name: 'Ada',
    termsAcceptedAt: agreedAt,
    termsVersion: TERMS_VERSION,
    password: {
      upsert: {
        create: { hash: 'hash' },
        update: { hash: 'hash' },
      },
    },
  });
});
