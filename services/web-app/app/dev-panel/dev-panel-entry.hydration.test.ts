import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('DevPanelMount hydration', () => {
  test('lazy-loads dev panel mount without a static dev-panel-mount import', () => {
    const source = readFileSync(join(import.meta.dir, 'dev-panel-entry.tsx'), 'utf8');
    expect(source).toMatch(/\blazy\s*\(/);
    expect(source).toContain('<Suspense');
    expect(source).not.toMatch(
      /import\s+\{[^}]*DevPanelMount[^}]*\}\s+from\s+['"]\.\/dev-panel-mount['"]/
    );
  });

  test('does not server-render the lazy boundary, so root updates cannot hit it mid-hydration', () => {
    const source = readFileSync(join(import.meta.dir, 'dev-panel-entry.tsx'), 'utf8');
    expect(source).toMatch(/useState\(false\)/);
    expect(source).toMatch(/useEffect\(\(\) => \{\s*setHydrated\(true\);/);
    expect(source).toContain('if (!hydrated) return null;');
  });
});
