import axios, { AxiosError, AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { ClientDefinition } from '../client/ClientDefinition';
import { testEnv } from '../env';
import { Logger } from '../Logger';
import { sleep } from '../RetryHelper';

export interface ApiResponse<T> {
  data: T;
  status: number;
}

export interface RequestOptions {
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  withStatus?: boolean;
  expectError?: boolean;
  /**
   * Retry a POST or PATCH on a 5xx, a dropped connection or a timeout, like the other methods. Off by default: if the
   * server processed the request and only the response was lost, sending it again would run it twice. Set it only
   * for an endpoint where repeating is known to be harmless.
   */
  retry?: boolean;
}

type WithStatus = RequestOptions & ({ withStatus: true } | { expectError: true });
type RetryableConfig = InternalAxiosRequestConfig & { retryCount?: number; retry?: boolean };

const MAX_RETRIES = 3;
const RETRYABLE_CODES = ['ECONNRESET', 'ECONNABORTED'];
/** Methods that are safe to send twice, so they are retried without asking. */
const SAFE_TO_REPEAT = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];
const SENSITIVE_HEADER = /authorization|token|secret|api-key|cookie/i;
const PASSWORD = /password/i;

export class BaseApiClient {
  protected readonly http: AxiosInstance;
  private readonly authHeader: (token: string) => Record<string, string>;

  constructor(
    client: ClientDefinition,
    protected readonly logger: Logger,
  ) {
    if (!client.apiBaseUrl) {
      throw new Error(`Client "${client.name}" does not define apiBaseUrl`);
    }
    this.authHeader = client.authHeader ?? ((token) => ({ Authorization: `Bearer ${token}` }));
    this.http = axios.create({
      baseURL: client.apiBaseUrl(testEnv),
      timeout: process.env.CI ? 90000 : 30000,
      headers: { 'Content-Type': 'application/json', ...client.defaultHeaders },
    });
    this.http.interceptors.request.use((config) => {
      this.logger.debug(this.toCurl(config));
      return config;
    });
    this.http.interceptors.response.use(undefined, (error: AxiosError) => this.retryRequest(error));
  }

  /** Sends the token on every later request, in the client's authHeader or as `Authorization: Bearer`. */
  setAuthToken(token: string): void {
    Object.assign(this.http.defaults.headers.common, this.authHeader(token));
  }

  get<T>(url: string, options: WithStatus): Promise<ApiResponse<T>>;
  get<T>(url: string, options?: RequestOptions): Promise<T>;
  get<T>(url: string, options?: RequestOptions): Promise<T | ApiResponse<T>> {
    return this.send<T>({ method: 'GET', url }, options);
  }

  post<T>(url: string, data: unknown, options: WithStatus): Promise<ApiResponse<T>>;
  post<T>(url: string, data: unknown, options?: RequestOptions): Promise<T>;
  post<T>(url: string, data: unknown, options?: RequestOptions): Promise<T | ApiResponse<T>> {
    return this.send<T>({ method: 'POST', url, data }, options);
  }

  put<T>(url: string, data: unknown, options: WithStatus): Promise<ApiResponse<T>>;
  put<T>(url: string, data: unknown, options?: RequestOptions): Promise<T>;
  put<T>(url: string, data: unknown, options?: RequestOptions): Promise<T | ApiResponse<T>> {
    return this.send<T>({ method: 'PUT', url, data }, options);
  }

  patch<T>(url: string, data: unknown, options: WithStatus): Promise<ApiResponse<T>>;
  patch<T>(url: string, data: unknown, options?: RequestOptions): Promise<T>;
  patch<T>(url: string, data: unknown, options?: RequestOptions): Promise<T | ApiResponse<T>> {
    return this.send<T>({ method: 'PATCH', url, data }, options);
  }

  delete<T>(url: string, options: WithStatus): Promise<ApiResponse<T>>;
  delete<T>(url: string, options?: RequestOptions): Promise<T>;
  delete<T>(url: string, options?: RequestOptions): Promise<T | ApiResponse<T>> {
    return this.send<T>({ method: 'DELETE', url }, options);
  }

  private async send<T>(
    config: AxiosRequestConfig,
    options: RequestOptions = {},
  ): Promise<T | ApiResponse<T>> {
    try {
      const response = await this.http.request<T>({
        ...config,
        params: options.params,
        headers: options.headers,
        ...(options.expectError && { validateStatus: () => true }),
        ...(options.retry && { retry: true }),
      });
      this.logger.info(`${config.method} ${config.url} -> ${response.status}`);
      return options.withStatus || options.expectError
        ? { data: response.data, status: response.status }
        : response.data;
    } catch (error) {
      this.logError(error, config);
      throw error;
    }
  }

  private async retryRequest(error: AxiosError): Promise<unknown> {
    const config = error.config as RetryableConfig | undefined;
    const status = error.response?.status ?? 0;
    const temporary = status >= 500 || RETRYABLE_CODES.includes(error.code ?? '');
    const safeToRepeat =
      SAFE_TO_REPEAT.includes(config?.method?.toUpperCase() ?? '') || config?.retry === true;
    if (!config || !temporary || !safeToRepeat || (config.retryCount ?? 0) >= MAX_RETRIES) {
      throw error;
    }
    config.retryCount = (config.retryCount ?? 0) + 1;
    const delay = Math.min(1000 * 2 ** config.retryCount, 10000);
    this.logger.warn(
      `${config.method?.toUpperCase()} ${config.url} retry ${config.retryCount}/${MAX_RETRIES} in ${delay}ms`,
    );
    await sleep(delay);
    return this.http.request(config);
  }

  private logError(error: unknown, config: AxiosRequestConfig): void {
    const details = axios.isAxiosError(error)
      ? {
          status: error.response?.status,
          code: error.code,
          data: this.maskData(error.response?.data),
          message: error.message,
        }
      : { message: String(error) };
    this.logger.error(JSON.stringify({ method: config.method, url: config.url, ...details }));
  }

  private toCurl(config: InternalAxiosRequestConfig): string {
    const url = this.maskQuery(axios.getUri(config));
    const headers = Object.entries(config.headers.toJSON())
      .map(([key, value]) => `-H "${key}: ${this.isSensitive(key) ? this.mask(key, String(value)) : value}"`)
      .join(' ');
    const masked = config.data ? this.maskData(config.data) : undefined;
    const body = config.data ? ` -d '${typeof masked === 'string' ? masked : JSON.stringify(masked)}'` : '';
    return `curl -X ${config.method?.toUpperCase()} "${url}" ${headers}${body}`;
  }

  /** Query parameters with a sensitive name are masked like headers. A URL without one is returned untouched. */
  private maskQuery(url: string): string {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return url;
    }
    const sensitive = [...parsed.searchParams.keys()].filter((key) => this.isSensitive(key));
    if (!sensitive.length) return url;
    for (const key of new Set(sensitive)) {
      const values = parsed.searchParams.getAll(key);
      parsed.searchParams.delete(key);
      for (const value of values) parsed.searchParams.append(key, this.mask(key, value));
    }
    return parsed.toString();
  }

  /**
   * Request and response bodies are logged with sensitive fields masked at any depth. A JSON string is parsed first;
   * a body that isn't JSON is logged as is.
   */
  private maskData(data: unknown): unknown {
    if (typeof data !== 'string') return this.maskFields(data);
    try {
      return this.maskFields(JSON.parse(data));
    } catch {
      return data;
    }
  }

  private maskFields(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((item) => this.maskFields(item));
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, field]) => [
        key,
        this.isSensitive(key)
          ? this.mask(key, typeof field === 'string' ? field : JSON.stringify(field))
          : this.maskFields(field),
      ]),
    );
  }

  private isSensitive(key: string): boolean {
    return SENSITIVE_HEADER.test(key) || PASSWORD.test(key);
  }

  /** Passwords are hidden completely. Tokens and other secrets keep their first and last four characters. */
  private mask(key: string, value: string): string {
    if (PASSWORD.test(key) || value.length <= 8) return '****';
    return `${value.slice(0, 4)}****${value.slice(-4)}`;
  }
}
