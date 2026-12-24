import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('client resolve.conditions stay import and require', () => {
  const source = readFileSync(resolve(import.meta.dir, 'vite.config.ts'), 'utf8');
  expect(source).toContain("conditions: ['import', 'require']");
  expect(source).not.toContain('defaultClientConditions');
});
