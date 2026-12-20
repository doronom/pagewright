import { test, expect } from '@playwright/test';
import { AxiosAdapter, AxiosError, AxiosResponse } from 'axios';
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
  readonly errorLines: string[] = [];
  override warn(): void {}
  override error(message: string): void {
    this.errorLines.push(message);
  }
}

/**
 * Answers every request locally, so nothing leaves the machine: with the given statuses in order, then 200.
 * `calls` counts how many requests reached the "server", retries included.
 */
class OfflineApiClient extends BaseApiClient {
  calls = 0;
  /** Headers of the last request that reached the "server". */
  lastHeaders: Record<string, unknown> = {};

  constructor(
    logger: Logger,
    statuses: number[] = [],
    body: unknown = {},
    overrides: Partial<ClientDefinition> = {},
  ) {
    const client: ClientDefinition = {
      name: 'unit',
      baseUrl: () => 'https://example.test',
      apiBaseUrl: () => 'https://api.example.test',
      pages: {},
      ...overrides,
    };
    super(client, logger);
    const adapter: AxiosAdapter = async (config) => {
      this.calls++;
      this.lastHeaders = config.headers.toJSON();
      const status = statuses.shift() ?? 200;
      const response: AxiosResponse = {
        data: status >= 400 ? body : {},
        status,
        statusText: String(status),
        headers: {},
        config,
      };
      if (config.validateStatus && !config.validateStatus(status)) {
        throw new AxiosError(
          `Request failed with status code ${status}`,
          'ERR_BAD_RESPONSE',
          config,
          null,
          response,
        );
      }
      return response;
    };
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

test.describe('query logging', () => {
  test('masks sensitive query parameters and keeps the others readable', async () => {
    const logger = new CapturingLogger();
    const api = new OfflineApiClient(logger);
    const password = 'Qp4!mZt8@Lr2';

    await api.get('/reset', {
      params: { email: 'someone@example.test', password, reset_token: 'rst_1234567890abcdef', page: 2 },
    });
    await api.get('/plain', { params: { q: 'hammer drill', page: 1 } });

    const [masked, plain] = logger.debugLines;
    const url = new URL(/curl -X GET "([^"]+)"/.exec(masked)![1]);
    expect(url.searchParams.get('password')).toBe('****');
    expect(url.searchParams.get('reset_token')).toBe('rst_****cdef');
    expect(url.searchParams.get('email')).toBe('someone@example.test');
    expect(url.searchParams.get('page')).toBe('2');
    expectNoPartOf(password, masked);
    expect(plain).toContain('"https://api.example.test/plain?q=hammer+drill&page=1"');
  });
});

// A retry waits 2 seconds before the second attempt, so each retried call here takes about that long.
test.describe('retries', () => {
  test('a POST that gets 503 is not retried', async () => {
    const api = new OfflineApiClient(new CapturingLogger(), [503]);
    await expect(api.post('/orders', { item: 1 })).rejects.toThrow('status code 503');
    expect(api.calls).toBe(1);
  });

  test('a PATCH that gets 503 is not retried', async () => {
    const api = new OfflineApiClient(new CapturingLogger(), [503]);
    await expect(api.patch('/orders/1', { item: 2 })).rejects.toThrow('status code 503');
    expect(api.calls).toBe(1);
  });

  test('a GET that gets 503 is retried and succeeds', async () => {
    const api = new OfflineApiClient(new CapturingLogger(), [503]);
    const { status } = await api.get('/products', { withStatus: true });
    expect(status).toBe(200);
    expect(api.calls).toBe(2);
  });

  test('a POST with retry: true is retried and succeeds', async () => {
    const api = new OfflineApiClient(new CapturingLogger(), [503]);
    const { status } = await api.post('/search', { q: 'hammer' }, { withStatus: true, retry: true });
    expect(status).toBe(200);
    expect(api.calls).toBe(2);
  });

  test('a 4xx is not retried, even for a GET', async () => {
    const api = new OfflineApiClient(new CapturingLogger(), [404]);
    await expect(api.get('/products/missing')).rejects.toThrow('status code 404');
    expect(api.calls).toBe(1);
  });
});

test.describe('error logging', () => {
  test('masks sensitive fields in a logged error response', async () => {
    const logger = new CapturingLogger();
    const body = {
      message: 'Session expired',
      access_token: 'eyJhbGciOiJIUzI1NiJ9.expired.sig1234',
      user: { email: 'someone@example.test', password: 'Pw-In-Response-77!' },
    };
    const api = new OfflineApiClient(logger, [401], body);

    await expect(api.get('/users/me')).rejects.toThrow('status code 401');

    expect(logger.errorLines).toHaveLength(1);
    const logged = JSON.parse(logger.errorLines[0]);
    expect(logged).toMatchObject({ method: 'GET', url: '/users/me', status: 401, code: 'ERR_BAD_RESPONSE' });
    expect(logged.data).toEqual({
      message: 'Session expired',
      access_token: 'eyJh****1234',
      user: { email: 'someone@example.test', password: '****' },
    });
    expectNoPartOf('Pw-In-Response-77!', logger.errorLines[0]);
  });
});

test.describe('auth header', () => {
  test('without authHeader the token is sent as Authorization: Bearer', async () => {
    const api = new OfflineApiClient(new CapturingLogger());
    api.setAuthToken('session-token-1234');

    await api.get('/me');

    expect(api.lastHeaders.Authorization).toBe('Bearer session-token-1234');
    expect(api.lastHeaders.Cookie).toBeUndefined();
  });

  test("a client's authHeader replaces the Bearer header", async () => {
    const logger = new CapturingLogger();
    const api = new OfflineApiClient(
      logger,
      [],
      {},
      {
        authHeader: (token) => ({ Cookie: `token=${token}` }),
      },
    );
    api.setAuthToken('session-token-1234');

    await api.get('/me');

    expect(api.lastHeaders.Cookie).toBe('token=session-token-1234');
    expect(api.lastHeaders.Authorization).toBeUndefined();
    expect(logger.debugLines[0]).toContain('-H "Cookie: toke****1234"');
  });
});
