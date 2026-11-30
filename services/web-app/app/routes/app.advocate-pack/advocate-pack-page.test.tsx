import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { AdvocatePackPage } from './advocate-pack-page';

function render() {
  return renderToStaticMarkup(
    <StaticRouter location="/app/advocate-pack">
      <AdvocatePackPage />
    </StaticRouter>
  );
}

test('Advocate Pack page can be closed', () => {
  const html = render();
  expect(html).toContain('aria-label="Close"');
  expect(html).toContain('href="/app"');
  expect(html).toContain('Advocate Pack');
});

test('Advocate Pack page is only for the administrator pitch', () => {
  const html = render();
  // Site-license schools may not get an Advocate Pack at all.
  expect(html).not.toContain('Unlimited with a site license');
  // Referring a colleague is its own action on the dashboard.
  expect(html).not.toContain('Refer a colleague');
});

test('"Need more? Talk to us" is a button that opens email options, not a bare mailto', () => {
  const html = render();
  expect(html).toMatch(/<button[^>]*>Need more\? Talk to us<\/button>/);
  expect(html).not.toContain('href="mailto:');
});
