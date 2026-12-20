import { ApiResponse, BaseApiClient } from '@core/api/BaseApiClient';

// Shapes as observed on automationintesting.online (Restful Booker Platform). apiBaseUrl ends in /api, so the paths
// here are relative to it: /auth/login is POST https://automationintesting.online/api/auth/login.

export type RoomType = 'Single' | 'Twin' | 'Double' | 'Family' | 'Suite';

/** Body of POST /room. The API answers with the same fields plus the new roomid. */
export interface RoomRequest {
  roomName: string;
  type: RoomType;
  accessible: boolean;
  roomPrice: number;
  features: string[];
  description: string;
  image: string;
}

export interface Room extends RoomRequest {
  roomid: number;
}

export interface LoginResult {
  status: number;
  /** The value of the `token` cookie, or undefined when the response set none. */
  token?: string;
  /** The raw Set-Cookie line for `token`, attributes included, so tests can check how the cookie is issued. */
  setCookie?: string;
}

export class RestfulBookerApiClient extends BaseApiClient {
  /**
   * POST /auth/login answers 200 with an empty body and the session token only in `Set-Cookie: token=...; Path=/`.
   * BaseApiClient's methods return data and status, never headers, so this goes through the protected axios
   * instance. Any status is returned rather than thrown: the caller decides what a 401 means.
   */
  async login(username: string, password: string): Promise<LoginResult> {
    const response = await this.http.post(
      '/auth/login',
      { username, password },
      { validateStatus: () => true },
    );
    this.logger.info(`POST /auth/login -> ${response.status}`);
    const cookies: string[] = response.headers['set-cookie'] ?? [];
    const setCookie = cookies.find((line) => line.startsWith('token='));
    const token = setCookie?.split(';')[0].slice('token='.length) || undefined;
    return { status: response.status, token, setCookie };
  }

  /** Logs in and authenticates every later request with the session cookie. Throws if no token came back. */
  async loginAs(username: string, password: string): Promise<string> {
    const { status, token } = await this.login(username, password);
    if (!token) {
      throw new Error(`POST /auth/login returned ${status} without a token cookie`);
    }
    this.setAuthToken(token);
    return token;
  }

  /**
   * The API accepts the session only as a cookie: `Authorization: Bearer` and a `token` header both get 403.
   * BaseApiClient masks the Cookie header in its request log like any other credential.
   */
  override setAuthToken(token: string): void {
    this.http.defaults.headers.common.Cookie = `token=${token}`;
  }

  clearAuthToken(): void {
    delete this.http.defaults.headers.common.Cookie;
  }

  /** Invalidates only the given token: other sessions of the same user, the setup project's included, keep working. */
  logout(token: string): Promise<ApiResponse<unknown>> {
    return this.post<unknown>('/auth/logout', { token }, { expectError: true });
  }

  createRoom(room: RoomRequest): Promise<ApiResponse<Room>> {
    return this.post<Room>('/room', room, { expectError: true });
  }

  /**
   * Any status comes back as { data, status }. A missing room answers 500 today, and expectError keeps the 5xx retry
   * in BaseApiClient from running (three retries, about 14 seconds of backoff) before the test sees it.
   */
  getRoom(id: number): Promise<ApiResponse<Room>> {
    return this.get<Room>(`/room/${id}`, { expectError: true });
  }

  getRooms(): Promise<ApiResponse<{ rooms: Room[] }>> {
    return this.get<{ rooms: Room[] }>('/room', { withStatus: true });
  }

  deleteRoom(id: number): Promise<ApiResponse<unknown>> {
    return this.delete<unknown>(`/room/${id}`, { expectError: true });
  }

  /** Bookings for one room. Needs the session cookie: 403 without it. */
  getBookings(roomId: number): Promise<ApiResponse<unknown>> {
    return this.get<unknown>('/booking', { params: { roomid: roomId }, expectError: true });
  }
}
