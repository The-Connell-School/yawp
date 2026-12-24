import { afterEach, describe, expect, test } from 'bun:test';
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const scriptPath = path.resolve('scripts/sync-production-db-to-local.sh');
const restorePath = path.resolve('scripts/restore-local-from-s3.sh');
const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true })
    )
  );
});

async function makeHarness() {
  const root = await mkdtemp(path.join(tmpdir(), 'yawp-sanitized-local-sync-'));
  temporaryDirectories.push(root);
  const bin = path.join(root, 'bin');
  const log = path.join(root, 'commands.log');
  await mkdir(bin);

  async function executable(name: string, contents: string) {
    const target = path.join(bin, name);
    await writeFile(target, `#!/usr/bin/env bash\nset -euo pipefail\n${contents}`);
    await chmod(target, 0o755);
  }

  await executable(
    'aws',
    `printf 'aws' >> "$COMMAND_LOG"; printf ' %q' "$@" >> "$COMMAND_LOG"; printf '\\n' >> "$COMMAND_LOG"
if [[ " $* " == *" head-object "* ]]; then
  if [[ "\${DUMP_OBJECT_MISSING:-}" == "1" ]]; then
    echo 'Not Found' >&2
    exit 1
  fi
  exit 0
fi
if [[ " $* " == *" s3 cp "* ]]; then
  printf '%s\\n' '-- sanitized SQL' 'CREATE TABLE safe (id int);'
fi`
  );
  await executable(
    'bunx',
    `printf 'bunx' >> "$COMMAND_LOG"; printf ' %q' "$@" >> "$COMMAND_LOG"; printf '\\n' >> "$COMMAND_LOG"`
  );
  await executable(
    'psql',
    `printf 'psql' >> "$COMMAND_LOG"; printf ' %q' "$@" >> "$COMMAND_LOG"; printf '\\n' >> "$COMMAND_LOG"
cat >/dev/null || true`
  );
  await executable(
    'ssh',
    `printf 'ssh' >> "$COMMAND_LOG"; printf ' %q' "$@" >> "$COMMAND_LOG"; printf '\\n' >> "$COMMAND_LOG"
echo 'ssh should not run for sanitized local sync' >&2
exit 42`
  );

  return {
    root,
    log,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      COMMAND_LOG: log,
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5432/yawp_local',
      AWS_PROFILE: 'yawp',
      YAWP_SKIP_MIGRATE: '1',
    },
  };
}

function run(
  script: string,
  env: Record<string, string | undefined>
) {
  return Bun.spawnSync({
    cmd: ['bash', script],
    cwd: path.resolve('.'),
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
}

function output(result: ReturnType<typeof run>) {
  return {
    stdout: new TextDecoder().decode(result.stdout),
    stderr: new TextDecoder().decode(result.stderr),
  };
}

describe('sanitized local production data restore', () => {
  test('sync restores the sanitized dump and never opens a bastion session', async () => {
    const harness = await makeHarness();
    const result = run(scriptPath, harness.env);
    const { stdout, stderr } = output(result);
    const commands = await readFile(harness.log, 'utf8');

    expect(result.exitCode).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('sanitized-preview.dump');
    expect(commands).toContain('s3://yawp-preview-videos/sanitized-preview.dump');
    expect(commands).not.toContain('ssh');
    expect(commands).not.toContain('pg_dump');
    expect(commands).not.toContain('production-live-');
  });

  test('sync refuses a production.dump URI', async () => {
    const harness = await makeHarness();
    const result = run(scriptPath, {
      ...harness.env,
      PREVIEW_DB_DUMP_S3_URI: 's3://yawp-preview-videos/production.dump',
    });
    const { stderr } = output(result);

    expect(result.exitCode).not.toBe(0);
    expect(stderr).toContain('production.dump');
    expect(stderr).toContain('PREVIEW_DB_DUMP_S3_URI');
    expect(stderr).toContain('scripts/production-sync.env');
    expect(stderr).toContain('s3://yawp-preview-videos/sanitized-preview.dump');
    expect(await readFile(harness.log, 'utf8').catch(() => '')).not.toContain(
      's3 cp'
    );
    expect(await readFile(harness.log, 'utf8').catch(() => '')).not.toContain(
      'DROP DATABASE'
    );
  });

  test('sync checks the sanitized object exists before dropping the local database', async () => {
    const harness = await makeHarness();
    const result = run(scriptPath, {
      ...harness.env,
      DUMP_OBJECT_MISSING: '1',
    });
    const { stderr } = output(result);
    const commands = await readFile(harness.log, 'utf8').catch(() => '');

    expect(result.exitCode).not.toBe(0);
    expect(stderr).toContain('sanitized-preview.dump');
    expect(stderr).toContain('does not exist');
    expect(commands).toContain('head-object');
    expect(commands).not.toContain('DROP DATABASE');
    expect(commands).not.toContain('s3 cp');
  });

  test('restore-local-from-s3 defaults to the sanitized dump', async () => {
    const harness = await makeHarness();
    const result = run(restorePath, harness.env);
    const commands = await readFile(harness.log, 'utf8');

    expect(result.exitCode).toBe(0);
    expect(commands).toContain('s3://yawp-preview-videos/sanitized-preview.dump');
    expect(commands).toContain('head-object');
    expect(commands).not.toContain('Mar03260636.dump');
    expect(commands).not.toContain('production.dump');
  });

  test('restore-local-from-s3 fails clearly when the sanitized object is missing', async () => {
    const harness = await makeHarness();
    const result = run(restorePath, {
      ...harness.env,
      DUMP_OBJECT_MISSING: '1',
    });
    const { stderr } = output(result);
    const commands = await readFile(harness.log, 'utf8').catch(() => '');

    expect(result.exitCode).not.toBe(0);
    expect(stderr).toContain('sanitized-preview.dump');
    expect(stderr).toContain('does not exist');
    expect(commands).toContain('head-object');
    expect(commands).not.toContain('s3 cp');
  });
});
