import { requireEnv } from '@core/env';
import { test, expect } from '../../fixtures';

test.describe('Auth API', () => {
  test('login returns the session token as a cookie', async ({ api }) => {
    const login = await api.login(requireEnv('RBP_USERNAME'), requireEnv('RBP_PASSWORD'));
    try {
      expect(login.status).toBe(200);
      expect(login.token).toEqual(expect.any(String));
      expect(login.setCookie).toMatch(/^token=[^;]+; Path=\//);
    } finally {
      // A fresh token of this test's own: logging it out leaves the setup session alone.
      if (login.token) await api.logout(login.token);
    }
  });

  test('a protected endpoint answers 403 without the cookie and 200 with it', async ({
    api,
    adminApi,
    rooms,
  }) => {
    const room = await rooms.create();

    const anonymous = await api.getBookings(room.roomid);
    expect(anonymous.status).toBe(403);

    const signedIn = await adminApi.getBookings(room.roomid);
    expect(signedIn.status).toBe(200);
  });
});
