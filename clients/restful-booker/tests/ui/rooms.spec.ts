import { test, expect } from '../../fixtures';

// Runs with the setup project's storageState: the admin session cookie from the sign-in form.
test.describe('Admin rooms', () => {
  test('the signed-in admin sees a room in the room list', async ({ dynamicPage, rooms }) => {
    // The demo's other rooms belong to everyone and can change at any time: look only for the room this test made.
    const room = await rooms.create();

    await dynamicPage.goto('adminRooms');
    await dynamicPage.assertElementVisible(dynamicPage.getLocator('nav', 'logout'));
    const row = dynamicPage.getLocator('rooms', 'listing').filter({ hasText: room.roomName });
    await expect(row).toBeVisible();
    await expect(row).toContainText(String(room.roomPrice));
  });
});
