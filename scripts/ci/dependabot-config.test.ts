import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.join(import.meta.dir, '../..');
const configPath = path.join(repoRoot, '.github/dependabot.yml');

function readConfig() {
  return fs.readFileSync(configPath, 'utf8');
}

function ecosystemBlock(config: string, ecosystem: string) {
  const pattern = new RegExp(
    `- package-ecosystem:\\s*${ecosystem}\\b[\\s\\S]*?(?=\\n  - package-ecosystem:|$)`
  );
  const match = config.match(pattern);
  if (!match) {
    throw new Error(`Missing Dependabot ecosystem: ${ecosystem}`);
  }
  return match[0];
}

test('Dependabot still updates GitHub Actions weekly and ignores majors', () => {
  const actions = ecosystemBlock(readConfig(), 'github-actions');
  expect(actions).toContain('directory: /');
  expect(actions).toContain('interval: weekly');
  expect(actions).toContain('dependency-name: "*"');
  expect(actions).toContain('version-update:semver-major');
});

test('Dependabot proposes weekly Bun dependency updates without automatic majors', () => {
  const bun = ecosystemBlock(readConfig(), 'bun');
  expect(bun).toContain('directory: /');
  expect(bun).toContain('interval: weekly');
  expect(bun).toContain('dependency-name: "*"');
  expect(bun).toContain('version-update:semver-major');
});
