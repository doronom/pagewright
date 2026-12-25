/**
 * Runs one client's tests in the Docker image:
 *
 *   CLIENT=restful-booker npm run docker:test
 *   npm run docker:test -- --project=api
 *
 * Builds the Dockerfile's test target (dependencies plus the source) first; with nothing changed, Docker's layer
 * cache makes that a no-op. Credentials come from the environment or env/.env.<TEST_ENV>, like a local run, and are
 * passed by name only (-e NAME), so their values never show up in the docker command line.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { clientName, testEnv } from '@core/env';

const IMAGE = 'pagewright-tests';
const root = path.resolve(__dirname, '..');

function docker(args: string[]): number {
  const { status, error } = spawnSync('docker', args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, CLIENT: clientName, TEST_ENV: testEnv },
  });
  if (error) throw error;
  return status ?? 1;
}

// Everything the env file defines, plus what may be set only in the environment. Importing @core/env loaded the file.
const envFile = path.join(root, 'env', `.env.${testEnv}`);
const fromFile = fs.existsSync(envFile) ? Object.keys(dotenv.parse(fs.readFileSync(envFile))) : [];
const optional = ['APP_EMAIL', 'APP_PASSWORD', 'RBP_USERNAME', 'RBP_PASSWORD', 'LOG_LEVEL', 'CI'];
const names = new Set(['CLIENT', 'TEST_ENV', ...[...fromFile, ...optional].filter((k) => process.env[k])]);

const mounts = ['test-results', 'playwright-report'].flatMap((dir) => {
  fs.mkdirSync(path.join(root, dir), { recursive: true });
  return ['-v', `${path.join(root, dir)}:/app/${dir}`];
});

const built = docker(['build', '--target', 'test', '-t', IMAGE, '.']);
if (built !== 0) process.exit(built);

// --init and --ipc=host: https://playwright.dev/docs/docker#recommended-docker-configuration
process.exit(
  docker([
    'run',
    '--rm',
    '--init',
    '--ipc=host',
    ...[...names].flatMap((name) => ['-e', name]),
    ...mounts,
    IMAGE,
    'npx',
    'playwright',
    'test',
    ...process.argv.slice(2),
  ]),
);
