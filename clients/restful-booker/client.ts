import { ClientDefinition } from '@core/client/ClientDefinition';
import { RestfulBookerApiClient } from './api/RestfulBookerApiClient';
import { RestfulBookerAuth } from './auth/RestfulBookerAuth';
import { adminLoginPage } from './pages/AdminLoginPage.config';
import { adminRoomsPage } from './pages/AdminRoomsPage.config';

const client: ClientDefinition = {
  name: 'restful-booker',
  baseUrl: () => 'https://automationintesting.online',
  apiBaseUrl: () => 'https://automationintesting.online/api',
  defaultHeaders: { Accept: 'application/json' },
  pages: {
    adminLogin: adminLoginPage,
    adminRooms: adminRoomsPage,
  },
  auth: new RestfulBookerAuth(() => client),
  createApiClient: (logger) => new RestfulBookerApiClient(client, logger),
};

export default client;
