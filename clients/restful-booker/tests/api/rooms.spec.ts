import { test, expect } from '../../fixtures';

test.describe('Rooms API', () => {
  test('creates, reads and deletes a room', async ({ api, adminApi, rooms }) => {
    const room = await rooms.create();

    const read = await api.getRoom(room.roomid);
    expect(read.status).toBe(200);
    expect(read.data).toMatchObject({
      roomid: room.roomid,
      roomName: room.roomName,
      roomPrice: room.roomPrice,
    });

    const deleted = await adminApi.deleteRoom(room.roomid);
    expect(deleted.status).toBe(202);

    const { data: list } = await api.getRooms();
    expect(list.rooms.map((r) => r.roomName)).not.toContain(room.roomName);
  });

  // Documents current behaviour, not the desired one: the demo answers 500 for a room that doesn't exist, where 404
  // is expected. If this starts failing because the demo returns 404, the defect is fixed: update the expectation.
  test('a missing room answers 500 (known defect of the demo)', async ({ api, adminApi, rooms }) => {
    test.info().annotations.push({
      type: 'known defect',
      description: 'GET /api/room/{id} for a missing room returns 500 Internal Server Error instead of 404',
    });
    // A room this test created and deleted is certain not to exist; a made-up id might.
    const room = await rooms.create();
    expect((await adminApi.deleteRoom(room.roomid)).status).toBe(202);

    const missing = await api.getRoom(room.roomid);
    expect(missing.status).toBe(500);
  });
});
