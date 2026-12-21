import { getErrorRef, setError } from "../context.js";

/** Preview error with optional Nuxt status, payload and fatal flag. */
export interface NuxtError extends Error {
  data?: unknown;
  fatal?: boolean;
  statusCode?: number;
  statusMessage?: string;
}

/** Create an error from a message or a partial Nuxt error without displaying it. */
export function createError(input: string | Partial<NuxtError>): NuxtError {
  const message =
    typeof input === "string" ? input : (input.message ?? input.statusMessage ?? "Error");
  const error = new Error(message) as NuxtError;
  if (typeof input === "object") {
    Object.assign(error, input);
  }
  return error;
}

/** Create and store the active preview error. */
export function showError(input: string | Partial<NuxtError>): NuxtError {
  const error = createError(input);
  setError(error);
  return error;
}

/** Clear the active error without navigating away from the preview. */
export function clearError(_options?: { redirect?: string }): Promise<void> {
  setError(null);
  return Promise.resolve();
}

/** Return the shared ref for the active preview error. */
export function useError() {
  return getErrorRef();
}
