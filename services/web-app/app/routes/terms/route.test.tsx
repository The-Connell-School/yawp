import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatTermsUpdatedLabel } from '~/domain/terms/terms-version';
import TermsRoute from './route';
import * as route from './route';

describe('terms route', () => {
  test('is a public page with launch-ready terms copy', () => {
    const html = renderToStaticMarkup(<TermsRoute />);

    expect('loader' in route).toBe(false);
    expect('action' in route).toBe(false);
    expect(html).toContain('Terms of Service');
    expect(html).toContain('Free classroom access');
    expect(html).toContain('automated feedback');
    expect(html).toContain(`Last updated ${formatTermsUpdatedLabel()}.`);
  });

  test('protects Yawp! intellectual property', () => {
    const html = renderToStaticMarkup(<TermsRoute />);

    expect(html).toContain('Ownership of Yawp!');
    expect(html).toContain('The Connell School of Writing, LLC');
    expect(html).toContain('limited license');
    expect(html).toContain('keep ownership of the writing');
    expect(html).toContain('Prohibited Uses');
    expect(html).toContain('scrape, crawl');
    expect(html).toContain('reverse engineer');
    expect(html).toContain('competing product or AI model');
    expect(html).toContain('on behalf of a competing business');
    expect(html).toContain('Suspension and Termination');
    expect(html).toContain('Remedies');
    expect(html).toContain('injunction');
    expect(html).toContain('November 28, 2026');
  });
});
