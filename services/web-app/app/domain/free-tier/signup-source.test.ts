import { expect, test } from 'bun:test';
import {
  signupSourceFromParam,
  signupSourceFromTags,
  signupSourceTag,
} from './signup-source';

test('linkedin and facebook signup sources are accepted, including case', () => {
  expect(signupSourceFromParam('linkedin')).toBe('linkedin');
  expect(signupSourceFromParam('  Facebook ')).toBe('facebook');
  expect(signupSourceTag('linkedin')).toBe('src:linkedin');
  expect(signupSourceFromTags(['below-hs', 'src:facebook'])).toBe('facebook');
});

test('arbitrary sources are not saved', () => {
  for (const value of [null, undefined, '', 'ncte', 'twitter', 'src:linkedin', 'linkedin extra']) {
    expect(signupSourceFromParam(value)).toBeNull();
  }
  expect(signupSourceFromTags(['below-hs', 'ncte', 'src:twitter'])).toBeNull();
});
