/**
 * A single query parameter, including repeated and absent values.
 */
export type NuxtMuseaRouteQueryValue = string | string[] | null | undefined;

/** Normalized route exposed to preview components and navigation mocks. */
export interface NuxtMuseaRouteLocation {
  path: string;
  name: string | null;
  params: Record<string, string | string[]>;
  query: Record<string, NuxtMuseaRouteQueryValue>;
  hash: string;
  fullPath: string;
  meta: Record<string, unknown>;
  matched: unknown[];
  redirectedFrom?: unknown;
}

/** Path or route fields accepted by preview links and navigation helpers. */
export type NuxtMuseaNavigationTarget =
  | string
  | {
      path?: string;
      name?: string;
      params?: Record<string, string | string[]>;
      query?: Record<string, NuxtMuseaRouteQueryValue>;
      hash?: string;
      replace?: boolean;
      [key: string]: unknown;
    };

/** Initial values for the Nuxt composables used in a Musea preview. */
export interface NuxtMuseaOptions {
  /**
   * Mock route data.
   * @default { path: "/" }
   */
  route?: Partial<NuxtMuseaRouteLocation>;

  /**
   * Mock runtime config.
   * @default { public: {} }
   */
  runtimeConfig?: {
    public?: Record<string, unknown>;
    [key: string]: unknown;
  };

  /**
   * Mock useFetch / useAsyncData default responses.
   * Key is the URL/key pattern, value is the mock response data.
   * @default {}
   */
  fetchMocks?: Record<string, unknown>;

  /**
   * Mock useState initial values.
   * Key is the state key, value is the initial state.
   * @default {}
   */
  stateMocks?: Record<string, unknown>;

  /**
   * Mock useCookie initial values.
   * Key is the cookie name, value is the initial cookie value.
   * @default {}
   */
  cookieMocks?: Record<string, unknown>;

  /**
   * Mock app config exposed through useAppConfig().
   * @default {}
   */
  appConfig?: Record<string, unknown>;

  /**
   * Request information exposed by server-oriented composables.
   * @default { url: "http://localhost:3000/", headers: {} }
   */
  request?: {
    url?: string;
    headers?: Record<string, string>;
  };
}
