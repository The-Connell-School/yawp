import { describe, expect, test } from 'bun:test';
import type { LoaderFunctionArgs } from 'react-router';
import { loader } from './route';

function args(request: Request): LoaderFunctionArgs {
  return {
    request,
    params: {},
    context: {},
    url: new URL(request.url),
    pattern: '/assignments/new',
  } as LoaderFunctionArgs;
}

describe('assignments.new legacy redirect', () => {
  test('preserves query string when redirecting to /app/assignments/new', () => {
    try {
      loader(
        args(
          new Request(
            'http://localhost/assignments/new?assignmentTypeId=type-1&classId=c-1'
          )
        )
      );
      throw new Error('expected redirect');
    } catch (error) {
      if (error instanceof Error && error.message === 'expected redirect') {
        throw error;
      }
      expect(error).toBeInstanceOf(Response);
      expect((error as Response).status).toBe(302);
      expect((error as Response).headers.get('Location')).toBe(
        '/app/assignments/new?assignmentTypeId=type-1&classId=c-1'
      );
    }
  });
});