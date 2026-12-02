import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { GradeCommentCard } from './grade-comment-card';

test('a student reading a comment sees dark text on the white card', () => {
  const html = renderToStaticMarkup(
    <GradeCommentCard
      readOnly
      comment={{
        id: 'c1',
        content: 'Look at this sentence again.',
        membership: { user: { name: 'Teacher', email: 't@school.edu' } },
      }}
    />
  );
  expect(html).toContain('Look at this sentence again.');
  expect(html).toContain('bg-white');
  expect(html).toContain('text-neutral-950');
});
