import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '..', '..');
const run = (cmd: string, args: string[], env: NodeJS.ProcessEnv = {}) =>
  execFileSync(cmd, args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', stdio: 'pipe' });

// Generates a client into clients/, checks it the way a new user would, and always deletes it. No network.
test.describe('new-client', () => {
  test.describe.configure({ timeout: 120_000 });

  const name = `zz-unit-${process.pid}`;
  const dir = path.join(root, 'clients', name);
  test.afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('creates a blank client that passes typecheck, lint and its own spec', ({}, testInfo) => {
    run('npx', ['tsx', 'scripts/new-client.ts', name]);

    const files = execFileSync('find', ['.', '-type', 'f'], { cwd: dir, encoding: 'utf8' })
      .trim()
      .split('\n')
      .sort();
    expect(files).toEqual([
      './api/ZzUnit' + process.pid + 'ApiClient.ts',
      './auth/ZzUnit' + process.pid + 'Auth.ts',
      './client.ts',
      './fixtures.ts',
      './pages/HomePage.config.ts',
      './tests/api/client.spec.ts',
      './tests/auth.setup.ts',
    ]);
    // Nothing from another client comes along.
    for (const file of files) {
      expect(fs.readFileSync(path.join(dir, file), 'utf8')).not.toMatch(/toolshop/i);
    }

    run('npx', ['tsc', '--noEmit']);
    run('npx', ['eslint', `clients/${name}`]);
    // The nested run gets an output folder of its own: Playwright empties its output folder when a run starts, and the
    // shared test-results/ still holds the traces this run's other tests are writing.
    run(
      'npx',
      [
        'playwright',
        'test',
        '--project=api',
        '--reporter=line',
        '--workers=1',
        `--output=${testInfo.outputPath('nested')}`,
      ],
      { CLIENT: name },
    );
  });

  test('refuses a name that already exists, and leaves that client alone', () => {
    expect(() => run('npx', ['tsx', 'scripts/new-client.ts', 'toolshop'])).toThrow(/already exists/);
    expect(fs.existsSync(path.join(root, 'clients', 'toolshop', 'client.ts'))).toBe(true);
  });
});
