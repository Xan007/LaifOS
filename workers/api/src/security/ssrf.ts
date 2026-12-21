export const AI_HOST_ALLOWLIST = new Set([
  "api.anthropic.com",
  "api.openai.com",
  "generativelanguage.googleapis.com",
  "api.groq.com",
  "api.deepseek.com",
  "openrouter.ai",
]);

export const MEDIA_HOST_ALLOWLIST = new Set(["api.unsplash.com", "api.klipy.com"]);

function isIpLiteralOrLocalhost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".localhost") || lower.endsWith(".local")) {
    return true;
  }
  // IPv4 literal check
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    return true;
  }
  // IPv6 literal check
  if (lower.startsWith("[") || lower.includes(":")) {
    return true;
  }
  return false;
}

/**
 * Validates a relay target URL against strict anti-SSRF rules:
 * - HTTPS only
 * - No userinfo credentials
 * - No localhost or IP literals
 * - Host must match the explicit allowlist for the requested relay category
 */
export function validateRelayTargetUrl(
  rawUrl: string,
  allowlist: ReadonlySet<string>,
): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: "Invalid target URL." };
  }

  if (
    parsed.protocol !== "https:" ||
    parsed.port ||
    !/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?]|$)/i.test(rawUrl) ||
    /[\s\\#]/.test(rawUrl)
  ) {
    return { ok: false, error: "Only HTTPS target URLs are permitted." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Credentials in target URL are not permitted." };
  }
  if (isIpLiteralOrLocalhost(parsed.hostname)) {
    return { ok: false, error: "Private or local target hosts are blocked." };
  }
  if (!allowlist.has(parsed.hostname.toLowerCase())) {
    return { ok: false, error: "Target host is not allowed." };
  }
  return { ok: true, url: parsed };
}
