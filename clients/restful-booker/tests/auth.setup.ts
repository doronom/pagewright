import { clientName, requireEnv, storageStatePath } from '@core/env';
import { test as setup, expect } from '../fixtures';

// Per-client variable names, so they never clash with Toolshop's APP_EMAIL / APP_PASSWORD in a shared env file.
setup('authenticate', async ({ page, client }) => {
  const { auth } = client;
  if (!auth) {
    return setup.skip(true, `Client "${client.name}" has no auth strategy`);
  }
  await auth.login(page, { user: requireEnv('RBP_USERNAME'), password: requireEnv('RBP_PASSWORD') });
  await expect.poll(() => auth.isLoggedIn(page)).toBe(true);
  await page.context().storageState({ path: storageStatePath(clientName) });
});
