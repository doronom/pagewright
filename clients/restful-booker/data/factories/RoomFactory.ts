import { faker } from '@faker-js/faker';
import { BaseFactory } from '@core/data/BaseFactory';
import { RoomRequest } from '../../api/RestfulBookerApiClient';

/** Prefix of every room Pagewright creates, so a leftover from a killed run is easy to recognise on the shared demo. */
export const ROOM_NAME_PREFIX = 'pw-';

/**
 * A room with a unique name. The demo's data is shared with everyone using it, so tests find their own room by
 * this name and never rely on rooms they didn't create.
 */
export class RoomFactory extends BaseFactory<RoomRequest> {
  protected defaults(): RoomRequest {
    return {
      roomName: `${ROOM_NAME_PREFIX}${Date.now().toString(36)}-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}`,
      type: faker.helpers.arrayElement(['Single', 'Twin', 'Double', 'Family', 'Suite'] as const),
      accessible: faker.datatype.boolean(),
      roomPrice: faker.number.int({ min: 50, max: 500 }),
      features: faker.helpers.arrayElements(['WiFi', 'TV', 'Radio', 'Refreshments', 'Safe', 'Views'], {
        min: 1,
        max: 3,
      }),
      description: 'Created by a Pagewright test and deleted when the test ends.',
      image: '/images/room1.jpg',
    };
  }
}
