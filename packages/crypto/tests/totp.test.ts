import { describe, expect, it } from "vitest";
import {
  buildOtpAuthUri,
  fromBase32,
  generateTotpCode,
  generateTotpSecret,
  toBase32,
  verifyTotpCode,
} from "../src/index.ts";

// RFC 6238 Appendix B test vector seed for SHA-1: ASCII "12345678901234567890"
const RFC6238_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("totp", () => {
  it("matches official RFC 6238 SHA-1 test vectors (8 digits)", async () => {
    const vectors: ReadonlyArray<readonly [number, string]> = [
      [59, "94287082"],
      [1_111_111_109, "07081804"],
      [1_111_111_111, "14050471"],
      [1_234_567_890, "89005924"],
      [2_000_000_000, "69279037"],
      [20_000_000_000, "65353130"],
    ];

    for (const [seconds, expected] of vectors) {
      const code = await generateTotpCode(RFC6238_SECRET, seconds * 1000, {
        digits: 8,
        period: 30,
      });
      expect(code).toBe(expected);
    }
  });

  it("round-trips Base32 and builds valid otpauth URI", () => {
    const secret = generateTotpSecret();
    const raw = fromBase32(secret);
    expect(raw.byteLength).toBe(20);
    expect(toBase32(raw)).toBe(secret);

    const uri = buildOtpAuthUri({
      secret,
      issuer: "LaifOS",
      accountName: "usuario@ejemplo.local",
    });
    expect(uri.startsWith("otpauth://totp/LaifOS:usuario%40ejemplo.local?")).toBe(true);
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain("algorithm=SHA1");
    expect(uri).toContain("digits=6");
    expect(uri).toContain("period=30");
  });

  it("accepts ±1 step window and rejects expired or malformed codes", async () => {
    const secret = generateTotpSecret();
    const baseMs = 1_700_000_000_000;

    const currentCode = await generateTotpCode(secret, baseMs);
    const prevStepCode = await generateTotpCode(secret, baseMs - 30_000);
    const nextStepCode = await generateTotpCode(secret, baseMs + 30_000);
    const expiredCode = await generateTotpCode(secret, baseMs - 90_000);

    expect(await verifyTotpCode(secret, currentCode, { timestampMs: baseMs })).toBe(true);
    expect(await verifyTotpCode(secret, prevStepCode, { timestampMs: baseMs })).toBe(true);
    expect(await verifyTotpCode(secret, nextStepCode, { timestampMs: baseMs })).toBe(true);
    expect(await verifyTotpCode(secret, expiredCode, { timestampMs: baseMs })).toBe(false);
    expect(await verifyTotpCode(secret, "abcdef", { timestampMs: baseMs })).toBe(false);
    expect(await verifyTotpCode(secret, "123", { timestampMs: baseMs })).toBe(false);
  });
});
