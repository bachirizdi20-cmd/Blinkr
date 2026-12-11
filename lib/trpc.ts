import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "@/server/routers";
import { getApiBaseUrl } from "@/constants/oauth";
import * as Auth from "@/lib/_core/auth";

/**
 * tRPC React client for type-safe API calls.
 *
 * IMPORTANT (tRPC v11): The `transformer` must be inside `httpBatchLink`,
 * NOT at the root createClient level. This ensures client and server
 * use the same serialization format (superjson).
 */
export const trpc = createTRPCReact<AppRouter>();

function getBrowserCsrfToken() {
  if (typeof document === "undefined") return undefined;
  const cookie = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("blinkr_csrf="));
  return cookie ? decodeURIComponent(cookie.slice("blinkr_csrf=".length)) : undefined;
}

/**
 * Creates the tRPC client with proper configuration.
 * Call this once in your app's root layout.
 */
export function createTRPCClient(options: { credentials?: RequestCredentials; includeAuth?: boolean } = {}) {
  const credentials = options.credentials ?? "include";
  const includeAuth = options.includeAuth ?? true;
  return trpc.createClient({
    links: [
      httpBatchLink({
        url: `${getApiBaseUrl()}/api/trpc`,
        // tRPC v11: transformer MUST be inside httpBatchLink, not at root
        transformer: superjson,
        async headers() {
          if (!includeAuth) return {};
          const token = await Auth.getSessionToken();
          const csrf = getBrowserCsrfToken();
          return {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(csrf ? { "X-CSRF-Token": csrf } : {}),
          };
        },
        // Custom fetch to include credentials for cookie-based auth
        fetch(url, options) {
          return fetch(url, {
            ...options,
            credentials,
          });
        },
      }),
    ],
  });
}
