import fs from 'fs';
import path from 'path';

const name = process.argv[2];
if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error('Usage: npm run new-client <name>   (lowercase letters, digits and dashes)');
  process.exit(1);
}

const target = path.resolve(__dirname, '..', 'clients', name);
if (fs.existsSync(target)) {
  console.error(`Client "${name}" already exists at ${target}`);
  process.exit(1);
}

/** my-app -> MyApp, for class names. */
const pascal = name
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join('');
/** my-app -> MY_APP, for env variable names: per client, so they never clash with another client's. */
const envPrefix = name.replace(/-/g, '_').toUpperCase();

/**
 * A blank client: every file the template expects, nothing from another client. It passes typecheck and lint as
 * generated, and `CLIENT=<name> npm test` passes without a real application: auth isn't wired up yet, so the setup
 * project skips, and the one spec checks only the client's own config.
 */
const files: Record<string, string> = {
  'client.ts': `import { ClientDefinition } from '@core/client/ClientDefinition';
import { ${pascal}ApiClient } from './api/${pascal}ApiClient';
import { homePage } from './pages/HomePage.config';

const client: ClientDefinition = {
  name: '${name}',
  // TODO: your application's addresses. The env argument is TEST_ENV (dev by default).
  baseUrl: () => 'https://example.com',
  apiBaseUrl: () => 'https://api.example.com',
  pages: {
    home: homePage,
  },
  // Once ${pascal}Auth signs in, wire it up here: auth: new ${pascal}Auth(() => client),
  // and import it from './auth/${pascal}Auth'. Until then the setup project skips.
  // If the API doesn't take Authorization: Bearer, set authHeader as well.
  createApiClient: (logger) => new ${pascal}ApiClient(client, logger),
};

export default client;
`,

  'pages/HomePage.config.ts': `import { PageConfig } from '@core/page/types';

/**
 * Locators live only in page configs. Take the page and add sections, for example:
 *
 *   export const homePage = (page: Page): PageConfig => ({
 *     url: '/',
 *     sections: {
 *       search: {
 *         fields: {
 *           query: { locator: page.locator('#search'), actions: [{ action: 'fill' }] },
 *         },
 *       },
 *     },
 *   });
 */
export const homePage = (): PageConfig => ({
  url: '/',
  sections: {},
});
`,

  [`auth/${pascal}Auth.ts`]: `import { AuthStrategy } from '@core/auth/AuthStrategy';

/**
 * Signs in for the setup project, which saves the session as storageState for the ui project. Implement both
 * methods, then set \`auth\` in client.ts. The README's "Adding an auth strategy" section shows a sign-in form
 * driven through DynamicPage.
 */
export class ${pascal}Auth implements AuthStrategy {
  async login(): Promise<void> {
    throw new Error('${pascal}Auth.login is not implemented yet');
  }

  async isLoggedIn(): Promise<boolean> {
    throw new Error('${pascal}Auth.isLoggedIn is not implemented yet');
  }
}
`,

  [`api/${pascal}ApiClient.ts`]: `import { BaseApiClient } from '@core/api/BaseApiClient';

/** Add one method per endpoint, built on get, post, put, patch and delete from BaseApiClient. */
export class ${pascal}ApiClient extends BaseApiClient {}
`,

  'fixtures.ts': `import { test as base } from '@core/fixtures';
import { ${pascal}ApiClient } from './api/${pascal}ApiClient';

export const test = base.extend<{ api: ${pascal}ApiClient }>({
  api: async ({ apiClient }, use) => {
    if (!(apiClient instanceof ${pascal}ApiClient)) {
      throw new Error('apiClient is not a ${pascal}ApiClient (check CLIENT env)');
    }
    await use(apiClient);
  },
});

export { expect } from '@core/fixtures';
`,

  'tests/auth.setup.ts': `import { clientName, requireEnv, storageStatePath } from '@core/env';
import { test as setup, expect } from '../fixtures';

// Per-client variable names, so they never clash with another client's in a shared env file.
setup('authenticate', async ({ page, client }) => {
  const { auth } = client;
  if (!auth) {
    return setup.skip(true, \`Client "\${client.name}" has no auth strategy\`);
  }
  await auth.login(page, {
    user: requireEnv('${envPrefix}_USERNAME'),
    password: requireEnv('${envPrefix}_PASSWORD'),
  });
  await expect.poll(() => auth.isLoggedIn(page)).toBe(true);
  await page.context().storageState({ path: storageStatePath(clientName) });
});
`,

  'tests/api/client.spec.ts': `import { ${pascal}ApiClient } from '../../api/${pascal}ApiClient';
import { test, expect } from '../../fixtures';

// Checks only this client's own config, so it passes before there is an application to test.
// Replace it with real specs under tests/api and tests/ui.
test.describe('${name} client', () => {
  test('loads, with an API client of its own', async ({ client, api }) => {
    expect(client.name).toBe('${name}');
    expect(Object.keys(client.pages).length).toBeGreaterThan(0);
    expect(api).toBeInstanceOf(${pascal}ApiClient);
  });
});
`,
};

for (const [file, content] of Object.entries(files)) {
  const full = path.join(target, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

console.log(`Created clients/${name}

Next steps:
  1. Set baseUrl and apiBaseUrl in clients/${name}/client.ts
  2. Add your application's page configs in clients/${name}/pages and register them in client.ts
  3. Implement clients/${name}/auth/${pascal}Auth.ts and set auth in client.ts
  4. Add endpoint methods to clients/${name}/api/${pascal}ApiClient.ts
  5. Add ${envPrefix}_USERNAME and ${envPrefix}_PASSWORD to env/.env.<TEST_ENV> (and to CI secrets)
  6. Replace tests/api/client.spec.ts with real specs and run: CLIENT=${name} npm test
`);
