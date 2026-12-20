import { requireEnv } from '@core/env';
import { test as base, expect } from '@core/fixtures';
import { Room, RoomRequest, RestfulBookerApiClient } from './api/RestfulBookerApiClient';
import { RoomFactory } from './data/factories/RoomFactory';

interface RoomTracker {
  /** Creates a room as admin and deletes it when the test ends, passed or failed. */
  create(overrides?: Partial<RoomRequest>): Promise<Room>;
}

interface Fixtures {
  /** Not signed in. */
  api: RestfulBookerApiClient;
  /** Signed in with a fresh session of its own, logged out after the test. Never the setup project's session. */
  adminApi: RestfulBookerApiClient;
  rooms: RoomTracker;
}

export const test = base.extend<Fixtures>({
  api: async ({ apiClient }, use) => {
    if (!(apiClient instanceof RestfulBookerApiClient)) {
      throw new Error('apiClient is not a RestfulBookerApiClient (check CLIENT env)');
    }
    await use(apiClient);
  },

  adminApi: async ({ client, logger }, use) => {
    const adminApi = client.createApiClient?.(logger);
    if (!(adminApi instanceof RestfulBookerApiClient)) {
      throw new Error('createApiClient did not return a RestfulBookerApiClient (check CLIENT env)');
    }
    const token = await adminApi.loginAs(requireEnv('RBP_USERNAME'), requireEnv('RBP_PASSWORD'));
    await use(adminApi);
    // Logging out invalidates only this token, so the shared setup session is never affected.
    await adminApi.logout(token);
  },

  rooms: async ({ adminApi, logger }, use) => {
    const created: Room[] = [];
    await use({
      async create(overrides = {}) {
        const { status, data } = await adminApi.createRoom(new RoomFactory().build(overrides));
        expect(status, 'POST /room').toBe(201);
        created.push(data);
        return data;
      },
    });
    for (const { roomid, roomName } of created) {
      // Delete by id only while the id still holds this test's room: the demo resets its data from time to time and
      // then hands the same ids out again, so after a reset the id may belong to someone else's room. A room the test
      // already deleted reads as 500 today (see rooms.spec.ts), and is skipped the same way.
      const current = await adminApi.getRoom(roomid);
      if (current.status !== 200 || current.data.roomName !== roomName) continue;
      const { status } = await adminApi.deleteRoom(roomid);
      if (status !== 202) {
        logger.warn(
          `Cleanup: DELETE /room/${roomid} -> ${status}; room "${roomName}" may be left on the demo`,
        );
      }
    }
  },
});

export { expect };
