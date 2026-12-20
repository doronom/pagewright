import { Page } from '@playwright/test';
import { PageConfig } from '@core/page/types';

export const adminRoomsPage = (page: Page): PageConfig => ({
  url: '/admin/rooms',
  sections: {
    nav: {
      fields: {
        logout: { locator: page.getByRole('button', { name: 'Logout' }), actions: [{ action: 'click' }] },
      },
    },
    rooms: {
      fields: {
        /** Every room row. Filter it by the room name a test created: the demo's other rooms belong to everyone. */
        listing: { locator: page.locator('[data-testid="roomlisting"]'), actions: [] },
      },
    },
  },
});
