import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dir, '../..');
const helperPath = path.join(
  repoRoot,
  'scripts/preview/data-source-fingerprint.sh'
);

describe('preview data-source fingerprint', () => {
  test('deploy.sh uses the seed-safe fingerprint helper', () => {
    const deploy = readFileSync(
      path.join(repoRoot, 'scripts/preview/deploy.sh'),
      'utf8'
    );
    expect(deploy).toContain('data-source-fingerprint.sh');
    expect(deploy).toContain('preview_data_source_fingerprint');
    expect(deploy).toContain('preview_data_source_fingerprints_match');
  });

  test('seed mode fingerprint ignores the dump URI default', () => {
    const result = spawnSync(
      'bash',
      [
        '-c',
        'source "$1"; DATA_MODE=seed DUMP_URI="$2" DUMP_VERSION=unversioned preview_data_source_fingerprint',
        'fingerprint',
        helperPath,
        's3://yawp-preview-videos/sanitized-preview.dump',
      ],
      { encoding: 'utf8' }
    );

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('seed');
    expect(result.stdout).not.toContain('sanitized-preview.dump');
    expect(result.stdout).not.toContain('production.dump');
  });

  test('legacy demo seed fingerprint still matches after the dump URI default change', () => {
    const result = spawnSync(
      'bash',
      [
        '-c',
        `source "$1"
         current='seed:s3://yawp-preview-videos/production.dump:unversioned'
         requested="$(DATA_MODE=seed DUMP_URI=s3://yawp-preview-videos/sanitized-preview.dump DUMP_VERSION=unversioned preview_data_source_fingerprint)"
         preview_data_source_fingerprints_match "$current" "$requested"`,
        'fingerprint-match',
        helperPath,
      ],
      { encoding: 'utf8' }
    );

    expect(result.status).toBe(0);
  });

  test('changing demo data mode still counts as a data-source change', () => {
    const result = spawnSync(
      'bash',
      [
        '-c',
        `source "$1"
         current='seed:s3://yawp-preview-videos/production.dump:unversioned'
         requested='sanitized-production:s3://yawp-preview-videos/sanitized-preview.dump:20261224T000000Z-abcd1234'
         preview_data_source_fingerprints_match "$current" "$requested"`,
        'fingerprint-mismatch',
        helperPath,
      ],
      { encoding: 'utf8' }
    );

    expect(result.status).not.toBe(0);
  });
});
