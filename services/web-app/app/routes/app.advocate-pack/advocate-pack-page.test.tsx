import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { AdvocatePackPage } from './advocate-pack-page';

test('Share with a colleague can be closed', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app/advocate-pack">
      <AdvocatePackPage />
    </StaticRouter>
  );
  expect(html).toContain('aria-label="Close"');
  expect(html).toContain('href="/app"');
  expect(html).toContain('Advocate Pack');
  expect(html).toContain('Refer a colleague');
});
