import { reactive, ref, type Ref } from "vue";

import type {
  NuxtMuseaNavigationTarget,
  NuxtMuseaOptions,
  NuxtMuseaRouteLocation,
  NuxtMuseaRouteQueryValue,
} from "./types.js";

const DEFAULT_REQUEST_URL = "http://localhost:3000/";

const routeState = reactive<NuxtMuseaRouteLocation>(createRoute({}));
const runtimeConfigState = reactive<Record<string, unknown>>({ public: {} });
const appConfigState = reactive<Record<string, unknown>>({});
const requestState = reactive<{ url: string; headers: Record<string, string> }>({
  url: DEFAULT_REQUEST_URL,
  headers: {},
});

const stateRefs = new Map<string, Ref<unknown>>();
const cookieRefs = new Map<string, Ref<unknown>>();
const callOnceKeys = new Set<string>();
const fetchMocksState: Record<string, unknown> = {};
const errorRef = ref<Error | null>(null);
let idCounter = 0;

/** Replace preview data from the supplied options, restoring defaults for omitted sections. */
export function configureNuxtMuseaMocks(options: NuxtMuseaOptions = {}): void {
  setRouteConfig(options.route ?? {});
  setRuntimeConfig(options.runtimeConfig ?? {});
  setAppConfig(options.appConfig ?? {});
  setFetchMocks(options.fetchMocks ?? {});
  setStateMocks(options.stateMocks ?? {});
  setCookieMocks(options.cookieMocks ?? {});
  setRequestConfig(options.request ?? {});
}

/** Restore preview defaults and clear cached refs, errors, call-once keys and the ID counter. */
export function resetNuxtMuseaMocks(): void {
  setRouteConfig({});
  setRuntimeConfig({});
  setAppConfig({});
  setFetchMocks({});
  setRequestConfig({});
  stateRefs.clear();
  cookieRefs.clear();
  callOnceKeys.clear();
  errorRef.value = null;
  idCounter = 0;
}

/** Return the reactive route shared by preview navigation and useRoute. */
export function getRouteState(): NuxtMuseaRouteLocation {
  return routeState;
}

/** Update the current route in place, deriving missing fields from the path. */
export function setRouteConfig(config: Partial<NuxtMuseaRouteLocation>): void {
  Object.assign(routeState, createRoute(config));
}

/** Normalize a path or route object without changing the current route. */
export function resolveNavigationTarget(target: NuxtMuseaNavigationTarget): NuxtMuseaRouteLocation {
  if (typeof target === "string") {
    return createRoute({ path: target });
  }

  return createRoute({
    path: target.path,
    name: target.name ?? null,
    params: target.params,
    query: target.query,
    hash: target.hash,
    meta: typeof target.meta === "object" && target.meta != null ? target.meta : undefined,
  });
}

/** Return the reactive runtime configuration shared by preview components. */
export function getRuntimeConfigState(): Record<string, unknown> {
  return runtimeConfigState;
}

/** Replace the runtime configuration and supply an empty public section when omitted. */
export function setRuntimeConfig(config: NuxtMuseaOptions["runtimeConfig"]): void {
  replaceRecord(runtimeConfigState, { public: {}, ...config });
}

/** Return the reactive application configuration. */
export function getAppConfigState(): Record<string, unknown> {
  return appConfigState;
}

/** Replace all application configuration keys in place. */
export function setAppConfig(config: Record<string, unknown>): void {
  replaceRecord(appConfigState, config);
}

/** Merge top-level keys into the current application configuration. */
export function updateAppConfigState(config: Record<string, unknown>): void {
  Object.assign(appConfigState, config);
}

/** Return the current mapping from request patterns to mock responses. */
export function getFetchMocks(): Record<string, unknown> {
  return fetchMocksState;
}

/** Replace all request patterns and their mock responses. */
export function setFetchMocks(mocks: Record<string, unknown>): void {
  replaceRecord(fetchMocksState, mocks);
}

/** Return a shared state ref, running the initializer only for a new key. */
export function getStateRef<T>(key: string, init?: () => T): Ref<T | undefined> {
  const existing = stateRefs.get(key);
  if (existing) {
    return existing as Ref<T | undefined>;
  }

  const value = init ? init() : undefined;
  const state = ref(value) as Ref<T | undefined>;
  stateRefs.set(key, state as Ref<unknown>);
  return state;
}

/** Discard cached state refs and seed a new ref for every supplied key. */
export function setStateMocks(mocks: Record<string, unknown>): void {
  stateRefs.clear();
  for (const [key, value] of Object.entries(mocks)) {
    stateRefs.set(key, ref(value));
  }
}

/** Forget the specified state keys or clear the entire state cache when omitted. */
export function clearStateRefs(keys?: string | string[]): void {
  if (keys == null) {
    stateRefs.clear();
    return;
  }

  for (const key of Array.isArray(keys) ? keys : [keys]) {
    stateRefs.delete(key);
  }
}

/** Return a shared in-memory cookie ref, initializing it on first access. */
export function getCookieRef<T>(name: string, init?: () => T): Ref<T | undefined> {
  const existing = cookieRefs.get(name);
  if (existing) {
    return existing as Ref<T | undefined>;
  }

  const value = init ? init() : undefined;
  const cookie = ref(value) as Ref<T | undefined>;
  cookieRefs.set(name, cookie as Ref<unknown>);
  return cookie;
}

/** Replace the cookie cache with refs for the supplied names. */
export function setCookieMocks(mocks: Record<string, unknown>): void {
  cookieRefs.clear();
  for (const [key, value] of Object.entries(mocks)) {
    cookieRefs.set(key, ref(value));
  }
}

/** Return the reactive URL and headers used by the preview request. */
export function getRequestState(): { url: string; headers: Record<string, string> } {
  return requestState;
}

/** Replace request headers and use the local preview URL when no URL is supplied. */
export function setRequestConfig(request: NonNullable<NuxtMuseaOptions["request"]>): void {
  requestState.url = request.url ?? DEFAULT_REQUEST_URL;
  requestState.headers = { ...request.headers };
}

/** Return the shared ref holding the current preview error. */
export function getErrorRef(): Ref<Error | null> {
  return errorRef;
}

/** Set the active error or pass null to clear it. */
export function setError(error: Error | null): void {
  errorRef.value = error;
}

/** Allocate the next sequential preview ID, starting at musea-nuxt-1. */
export function nextNuxtId(): string {
  idCounter += 1;
  return `musea-nuxt-${idCounter}`;
}

/** Reserve the key before invoking the callback and resolve subsequent calls to undefined. */
export async function runCallOnce<T>(
  key: string,
  fn: () => T | Promise<T>,
): Promise<T | undefined> {
  if (callOnceKeys.has(key)) {
    return undefined;
  }

  callOnceKeys.add(key);
  return await fn();
}

function createRoute(config: Partial<NuxtMuseaRouteLocation>): NuxtMuseaRouteLocation {
  const path = config.path ?? "/";
  const query = { ...config.query };
  const hash = normalizeHash(config.hash ?? "");
  return {
    path,
    name: config.name ?? inferRouteName(path),
    params: { ...config.params },
    query,
    hash,
    fullPath: config.fullPath ?? buildFullPath(path, query, hash),
    meta: { ...config.meta },
    matched: [...(config.matched ?? [])],
    redirectedFrom: config.redirectedFrom,
  };
}

function inferRouteName(path: string): string {
  const normalized = path.replace(/^\/+|\/+$/g, "");
  return normalized.length === 0 ? "index" : normalized.replace(/[^A-Za-z0-9_]+/g, "-");
}

function buildFullPath(
  path: string,
  query: Record<string, NuxtMuseaRouteQueryValue>,
  hash: string,
): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        searchParams.append(key, item);
      }
      continue;
    }
    searchParams.set(key, value);
  }

  const search = searchParams.toString();
  return `${path}${search ? `?${search}` : ""}${hash}`;
}

function normalizeHash(hash: string): string {
  if (!hash) return "";
  return hash.startsWith("#") ? hash : `#${hash}`;
}

function replaceRecord(target: Record<string, unknown>, value: Record<string, unknown>): void {
  for (const key of Object.keys(target)) {
    delete target[key];
  }
  Object.assign(target, value);
}
