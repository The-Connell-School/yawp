import * as router from 'react-router';
import { expect, mock, test } from 'bun:test';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

mock.module('react-router', () => ({
  ...router,
  useLoaderData: () => ({ partner: 'ua', classes: [] }),
  useNavigation: () => ({ state: 'idle' }),
  useActionData: () => undefined,
  useSubmit: () => () => {},
  Form: ({ children, ...props }: { children?: ReactNode }) => (
    <form {...props}>{children}</form>
  ),
}));

const { default: StudentOnboarding } = await import('./route');

test('students do not get a terms checkbox', () => {
  const html = renderToStaticMarkup(<StudentOnboarding />);
  expect(html).toContain('Create account');
  expect(html).not.toContain('acceptTerms');
  expect(html).not.toContain('Terms of Service');
  expect(html).not.toContain('competing product');
});
