import { Page } from '@playwright/test';
import { AuthStrategy } from '@core/auth/AuthStrategy';
import { ClientDefinition } from '@core/client/ClientDefinition';
import { Logger } from '@core/Logger';
import { DynamicPage } from '@core/page/DynamicPage';
import { SharedData } from '@core/SharedData';
import { adminRoomsPage } from '../pages/AdminRoomsPage.config';

/**
 * Signs in through the admin form. The app reads the token from the login response and sets the `token` cookie in
 * page script (a session cookie: no expiry, not HttpOnly), so storageState captures it like any other cookie.
 */
export class RestfulBookerAuth implements AuthStrategy {
  constructor(private readonly getClient: () => ClientDefinition) {}

  async login(page: Page, creds: { user: string; password: string }): Promise<void> {
    const { user: username, password } = creds;
    const dynamicPage = new DynamicPage(page, this.getClient(), new Logger('auth'), new SharedData());
    await dynamicPage.goto('adminLogin');
    await dynamicPage.executeSection('form', { username, password, submit: true });
    await page.waitForURL('**/admin/rooms');
  }

  async isLoggedIn(page: Page): Promise<boolean> {
    return adminRoomsPage(page).sections.nav.fields.logout.locator.isVisible();
  }
}
