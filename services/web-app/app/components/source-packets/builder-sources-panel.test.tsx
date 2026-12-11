import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AP_LANG_RHETORICAL_ANALYSIS_PACKETS } from '~/domain/source-packets/ap-lang-rhetorical-analysis/packets';
import { AP_LANG_SYNTHESIS_PACKETS } from '~/domain/source-packets/ap-lang-synthesis/packets';
import { BuilderSourcesPanel } from './builder-sources-panel';

describe('BuilderSourcesPanel', () => {
  test('Synthesis: labeled with the sources, showing every source tab', () => {
    const packet = AP_LANG_SYNTHESIS_PACKETS[0];
    const html = renderToStaticMarkup(<BuilderSourcesPanel packet={packet} />);
    expect(html).toContain('View the sources your students will see.');
    expect(html).toContain('These will appear to the right of students&#x27; documents.');
    expect(html).toContain('data-testid="source-packet-column"');
    for (const source of packet.sources) {
      expect(html).toContain(`Source ${source.label}`);
    }
    // Read-only preview: no collapse button in the builder.
    expect(html).not.toContain('aria-label="Hide sources"');
  });

  test('Rhetorical Analysis: one source is "the passage"', () => {
    const html = renderToStaticMarkup(
      <BuilderSourcesPanel packet={AP_LANG_RHETORICAL_ANALYSIS_PACKETS[0]} />
    );
    expect(html).toContain('View the passage your students will see.');
    expect(html).toContain('It will appear to the right of students&#x27; documents.');
    expect(html).not.toContain('View the sources');
  });
});
