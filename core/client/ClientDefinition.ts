import { Page } from '@playwright/test';
import { BaseApiClient } from '../api/BaseApiClient';
import { AuthStrategy } from '../auth/AuthStrategy';
import { Logger } from '../Logger';
import { ActionFunction, PageConfig } from '../page/types';

export interface ClientDefinition {
  name: string;
  baseUrl: (env: string) => string;
  apiBaseUrl?: (env: string) => string;
  defaultHeaders?: Record<string, string>;
  /**
   * The headers that carry a session token on API requests, for an API that doesn't take `Authorization: Bearer`,
   * such as one that takes the session as a cookie: `(token) => ({ Cookie: 'token=' + token })`. Leave it out for
   * `Authorization: Bearer <token>`.
   */
  authHeader?: (token: string) => Record<string, string>;
  pages: Record<string, (page: Page) => PageConfig>;
  auth?: AuthStrategy;
  actions?: Record<string, ActionFunction>;
  onPageInit?: (page: Page) => Promise<void>;
  createApiClient?: (logger: Logger) => BaseApiClient;
}
