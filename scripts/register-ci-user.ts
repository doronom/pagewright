/**
 * One-time setup: registers the dedicated Toolshop user that CI logs in with.
 *
 *   TOOLSHOP_CI_EMAIL=... TOOLSHOP_CI_PASSWORD=... npx tsx scripts/register-ci-user.ts
 *
 * Reads the credentials from the environment and never prints the password. If the user already exists, it says
 * so and exits with 0. It never logs in, so it can't send a wrong password to any account.
 *
 * CI runs it before the Toolshop tests (test-execution.yml, register_ci_user), because Toolshop clears its demo data
 * regularly and the user disappears with it.
 */
import { requireEnv } from '@core/env';
import { Logger } from '@core/Logger';
import toolshop from '@clients/toolshop/client';
import { ToolshopApiClient } from '@clients/toolshop/api/ToolshopApiClient';
import { CiUserFactory } from '@clients/toolshop/data/factories/CiUserFactory';

/** BaseApiClient logs each request as a curl line at debug level, body included. Drop it: the body has the password. */
class NoDebugLogger extends Logger {
  override debug(): void {}
}

function alreadyExists(status: number, data: unknown): boolean {
  if (status === 409) return true;
  const errors = (data as { email?: unknown } | null)?.email;
  return (
    status === 422 && Array.isArray(errors) && errors.some((e) => /already|taken|exists/i.test(String(e)))
  );
}

async function main(): Promise<void> {
  const email = requireEnv('TOOLSHOP_CI_EMAIL');
  const password = requireEnv('TOOLSHOP_CI_PASSWORD');
  const api = toolshop.createApiClient!(new NoDebugLogger('register-ci-user')) as ToolshopApiClient;

  const { status, data } = await api.register({ ...new CiUserFactory().build(), email, password });

  if (status === 201) {
    console.log(`Registered ${email}.`);
  } else if (alreadyExists(status, data)) {
    console.log(`${email} is already registered. Nothing to do.`);
  } else {
    // Validation errors name the failing fields; Toolshop doesn't echo the password back.
    console.error(`Registration failed with ${status}: ${JSON.stringify(data)}`);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
