import { Page } from '@playwright/test';
import { PageConfig } from '@core/page/types';

export const adminLoginPage = (page: Page): PageConfig => ({
  url: '/admin',
  sections: {
    form: {
      fields: {
        username: { locator: page.locator('#username'), actions: [{ action: 'fill' }] },
        password: { locator: page.locator('#password'), actions: [{ action: 'fill' }] },
        submit: { locator: page.locator('#doLogin'), actions: [{ action: 'click' }] },
      },
    },
  },
});
