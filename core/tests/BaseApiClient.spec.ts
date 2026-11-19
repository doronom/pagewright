import { test, expect } from '@playwright/test';
import { AxiosAdapter } from 'axios';
import { BaseApiClient } from '../api/BaseApiClient';
import { ClientDefinition } from '../client/ClientDefinition';
import { Logger } from '../Logger';

/** Keeps every debug line instead of printing it, so the test sees the curl line at any LOG_LEVEL. */
class CapturingLogger extends Logger {
  readonly debugLines: string[] = [];
  override debug(message: string): void {
    this.debugLines.push(message);
  }
  override info(): void {}
}

/** Answers every request locally with 200, so nothing leaves the machine. */
class OfflineApiClient extends BaseApiClient {
  constructor(logger: Logger) {
    const client: ClientDefinition = {
      name: 'unit',
      baseUrl: () => 'https://example.test',
      apiBaseUrl: () => 'https://api.example.test',
      pages: {},
    };
    super(client, logger);
    const adapter: AxiosAdapter = async (config) => ({
      data: {},
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    this.http.defaults.adapter = adapter;
  }
}

/** Fails if any three consecutive characters of the password show up in the line. */
function expectNoPartOf(password: string, line: string): void {
  for (let i = 0; i + 3 <= password.length; i++) {
    expect(line, `"${password.slice(i, i + 3)}" from the password is in the log`).not.toContain(
      password.slice(i, i + 3),
    );
  }
}

test.describe('request logging', () => {
  test('hides a password in a logged login body completely and keeps other fields readable', async () => {
    const logger = new CapturingLogger();
    const api = new OfflineApiClient(logger);
    const password = 'Qz7#vLm2!Kp9@Wx4';

    await api.post('/users/login', { email: 'someone@example.test', password });

    expect(logger.debugLines).toHaveLength(1);
    const line = logger.debugLines[0];
    expect(line).toContain('curl -X POST "https://api.example.test/users/login"');
    expect(line).toContain('"email":"someone@example.test"');
    expect(line).toContain('"password":"****"');
    expectNoPartOf(password, line);
  });

  test('hides passwords at any depth, in arrays, in string bodies and in headers', async () => {
    const logger = new CapturingLogger();
    const api = new OfflineApiClient(logger);
    const passwords = ['Rf8$nTq3', 'Hy5%bJw1&Zc6^Md0', 'Gk2*sPv7(Lx3)Ne8', 'Vu4!eYr9?Ob1~Ti6'];

    await api.post('/nested', {
      user: { name: 'Ada', Password: passwords[0] },
      changes: [{ current_password: passwords[1], new_password: passwords[2] }],
    });
    await api.post('/string', JSON.stringify({ email: 'a@example.test', password: passwords[3] }));
    await api.get('/header', { headers: { 'X-Admin-Password': passwords[1] } });

    const [nested, string, header] = logger.debugLines;
    expect(nested).toContain('"user":{"name":"Ada","Password":"****"}');
    expect(nested).toContain('"changes":[{"current_password":"****","new_password":"****"}]');
    expect(string).toContain('"email":"a@example.test"');
    expect(header).toContain('-H "X-Admin-Password: ****"');
    for (const password of passwords) expectNoPartOf(password, logger.debugLines.join('\n'));
  });

  test('tokens and other secrets keep their first and last four characters', async () => {
    const logger = new CapturingLogger();
    const api = new OfflineApiClient(logger);
    api.setAuthToken('eyJhbGciOiJIUzI1NiJ9.payload.signature');

    await api.post('/refresh', {
      keys: [{ api_token: 'tok_1234567890abcdef' }],
      client_secret: 'abcdefghijklmnop',
      short_token: 'abc',
    });

    const line = logger.debugLines[0];
    expect(line).toContain('-H "Authorization: Bear****ture"');
    expect(line).toContain('"keys":[{"api_token":"tok_****cdef"}]');
    expect(line).toContain('"client_secret":"abcd****mnop"');
    expect(line).toContain('"short_token":"****"');
  });
});
