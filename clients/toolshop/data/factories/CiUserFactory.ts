import { BaseFactory } from '@core/data/BaseFactory';
import { RegisterRequest } from '../../api/ToolshopApiClient';

export type CiUserProfile = Omit<RegisterRequest, 'email' | 'password'>;

/**
 * Profile fields for the dedicated CI user (scripts/register-ci-user.ts). Fixed and obviously fake on purpose: the
 * account exists only so CI doesn't depend on the shared demo login. Email and password come from the environment.
 */
export class CiUserFactory extends BaseFactory<CiUserProfile> {
  protected defaults(): CiUserProfile {
    return {
      first_name: 'Pagewright',
      last_name: 'CI',
      dob: '1990-01-01',
      phone: '0000000000',
      address: {
        street: 'Test Street',
        house_number: '1',
        city: 'Testville',
        state: 'Test State',
        country: 'Testland',
        postal_code: '0000',
      },
    };
  }
}
