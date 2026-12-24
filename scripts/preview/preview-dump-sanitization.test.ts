import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dir, '../..');
const guardPath = path.join(repoRoot, 'scripts/lib/preview-dump-guard.sh');

function runGuard(uri: string, extraEnv: Record<string, string> = {}) {
  return spawnSync(
    'bash',
    [
      '-c',
      'source "$1"; assert_preview_dump_is_sanitized "$2"',
      'preview-dump-guard',
      guardPath,
      uri,
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, ...extraEnv },
    }
  );
}

describe('preview dump sanitization guard', () => {
  test('deploy and workflow defaults point at the sanitized dump object', () => {
    const deployScript = readFileSync(
      path.join(repoRoot, 'scripts/preview/deploy.sh'),
      'utf8'
    );
    const workflow = readFileSync(
      path.join(repoRoot, '.github/workflows/preview-environments.yml'),
      'utf8'
    );

    expect(deployScript).toContain(
      's3://yawp-preview-videos/sanitized-preview.dump'
    );
    expect(deployScript).toContain('ALLOW_UNSANITIZED_PREVIEW_DUMP');
    expect(deployScript).toContain(
      'Refusing to restore production.dump into preview without ALLOW_UNSANITIZED_PREVIEW_DUMP=true'
    );
    expect(workflow).toContain(
      "vars.PREVIEW_DB_DUMP_S3_URI || 's3://yawp-preview-videos/sanitized-preview.dump'"
    );
    expect(workflow).not.toContain('production.dump');
  });

  test('refuses production.dump unless unsanitized restore is explicitly allowed', () => {
    const refused = runGuard('s3://yawp-preview-videos/production.dump');
    expect(refused.status).not.toBe(0);
    expect(refused.stderr).toContain('production.dump');
    expect(refused.stderr).toContain('ALLOW_UNSANITIZED_PREVIEW_DUMP');
    expect(refused.stderr).toContain('PREVIEW_DB_DUMP_S3_URI');
    expect(refused.stderr).toContain(
      's3://yawp-preview-videos/sanitized-preview.dump'
    );

    const allowed = runGuard('s3://yawp-preview-videos/production.dump', {
      ALLOW_UNSANITIZED_PREVIEW_DUMP: 'true',
    });
    expect(allowed.status).toBe(0);
  });

  test('allows the sanitized preview dump object', () => {
    const result = runGuard(
      's3://yawp-preview-videos/sanitized-preview.dump'
    );
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });
});
