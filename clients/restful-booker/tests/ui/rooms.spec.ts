import { test, expect } from '../../fixtures';

// Runs with the setup project's storageState: the admin session cookie from the sign-in form.
test.describe('Admin rooms', () => {
  test('the signed-in admin sees a room in the room list', async ({ page, dynamicPage, rooms }) => {
    // The demo's other rooms belong to everyone and can change at any time: look only for the room this test made.
    const room = await rooms.create();

    // The admin page loads the list from GET /ui-api/room. Wait for that response, registered before navigating so it
    // can't be missed, and check it, so a slow or failing server shows up as such instead of as a missing row. CI
    // runners are slower than a laptop, so they get longer.
    const timeout = process.env.CI ? 30_000 : 10_000;
    const roomList = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/ui-api/room' && response.request().method() === 'GET',
      { timeout },
    );

    await dynamicPage.goto('adminRooms');

    const response = await roomList;
    expect(response.ok(), `GET /ui-api/room returned ${response.status()}`).toBeTruthy();

    await dynamicPage.assertElementVisible(dynamicPage.getLocator('nav', 'logout'));
    const row = dynamicPage.getLocator('rooms', 'listing').filter({ hasText: room.roomName });
    await expect(row).toBeVisible({ timeout });
    await expect(row).toContainText(String(room.roomPrice));
  });
});
