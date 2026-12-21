import { serverUrl } from "./protocol.ts";
export interface RelayFetchOptions {
  readonly serverUrl: string;
  readonly sessionToken: string;
  readonly category: "ai" | "media";
  readonly fetchFn?: typeof fetch;
}

/**
 * Creates a drop-in `fetch`-compatible wrapper that forwards requests through
 * the Worker's stateless anti-CORS relay (`/api/v1/relay/ai` or `/media`).
 * Keys are sent only in memory for the single request and never stored server-side.
 */
export function createRelayFetch(options: RelayFetchOptions): typeof fetch {
  const baseUrl = serverUrl.parse(options.serverUrl).replace(/\/+$/, "");
  const relayUrl = `${baseUrl}/api/v1/relay/${options.category}`;
  const innerFetch = options.fetchFn ?? fetch;

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const targetUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? "GET").toUpperCase() === "GET" ? "GET" : "POST";

    const headersRecord: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((value, key) => {
        headersRecord[key] = value;
      });
    }

    const body = typeof init?.body === "string" ? init.body : undefined;

    return innerFetch(relayUrl, {
      redirect:"error", credentials:"omit", cache:"no-store",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.sessionToken}`,
      },
      body: JSON.stringify({
        url: targetUrl,
        method,
        headers: headersRecord,
        body,
      }),
      signal: init?.signal,
    });
  };
}
