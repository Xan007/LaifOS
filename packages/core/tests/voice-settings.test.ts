import { describe, expect, it } from "vitest";
import {
  DEFAULT_USER_SETTINGS,
  DEFAULT_VOICE_SETTINGS,
  DEFAULT_WORKOUT_VOICE_PREFS,
  WORKOUT_VOICE_PROFILES,
  applyWorkoutVoiceProfile,
  effectiveWorkoutVoicePrefs,
  normalizeWorkoutVoicePrefs,
  packProviderApiKeys,
  resolveFishApiKeys,
  resolveProviderApiKeys,
  resolveSpokenCueText,
  resolveVoiceProviderOrder,
  resolveWorkoutVoiceProfile,
  runWithFallback,
  upsertSavedFishVoice,
  userSettingsSchema,
  voiceSettingsSchema,
} from "../src/index.ts";

describe("voice-settings", () => {
  it("keeps DEFAULT_USER_SETTINGS free of hardcoded API keys", () => {
    expect(DEFAULT_USER_SETTINGS.voice).toBeUndefined();
    expect(DEFAULT_USER_SETTINGS.apiKeys).toEqual({});
  });

  it("validates speed bounds and reference_id inside voiceSettingsSchema", () => {
    const valid = voiceSettingsSchema.parse({
      provider: "fish",
      fishApiKey: "sk-test-secret",
      fishModel: "s3-pro-free",
      fishVoiceId: "voice_abc_123",
      speed: 1.2,
    });
    expect(valid.speed).toBe(1.2);
    expect(valid.fishVoiceId).toBe("voice_abc_123");

    expect(() => voiceSettingsSchema.parse({ speed: 0.5 })).toThrow();
    expect(() => voiceSettingsSchema.parse({ speed: 1.8 })).toThrow();
    expect(voiceSettingsSchema.parse({})).toEqual(DEFAULT_VOICE_SETTINGS);
  });

  it("accepts userSettings with optional encrypted voice settings", () => {
    const parsed = userSettingsSchema.parse({
      ...DEFAULT_USER_SETTINGS,
      voice: { provider: "gemini", geminiVoice: "Puck", speed: 0.95 },
    });
    expect(parsed.voice?.provider).toBe("gemini");
    expect(parsed.voice?.geminiVoice).toBe("Puck");
    expect(parsed.voice?.speed).toBe(0.95);
  });

  it("temporarily simplifies guidance without erasing a custom countdown", () => {
    const prefs = normalizeWorkoutVoicePrefs({ minimal: true, countdown: "5", volume: 0 });
    expect(effectiveWorkoutVoicePrefs(prefs)).toMatchObject({
      transitions: false, halfway: false, restWarnings: false, countdown: "3", volume: 0,
    });
    expect(effectiveWorkoutVoicePrefs({ ...prefs, minimal: false }).countdown).toBe("5");
  });

  it("normalizes restWarnings safely in WorkoutVoicePrefs", () => {
    expect(normalizeWorkoutVoicePrefs({}).restWarnings).toBe(DEFAULT_WORKOUT_VOICE_PREFS.restWarnings);
    expect(normalizeWorkoutVoicePrefs({ restWarnings: false }).restWarnings).toBe(false);
  });

  it("resolves explicit providerOrder and falls back cleanly for legacy vaults", () => {
    expect(resolveVoiceProviderOrder({ provider: "fish", geminiFallback: true })).toEqual(["fish", "gemini", "device"]);
    expect(resolveVoiceProviderOrder({ provider: "fish", geminiFallback: false })).toEqual(["fish", "device", "gemini"]);
    expect(resolveVoiceProviderOrder({ provider: "gemini", geminiFallback: true })).toEqual(["gemini", "device", "fish"]);
    expect(resolveVoiceProviderOrder({
      provider: "gemini",
      providerOrder: ["gemini", "fish", "device"],
      geminiFallback: true,
    })).toEqual(["gemini", "fish", "device"]);
  });

  it("deduplicates and packs multiple provider API keys cleanly", () => {
    expect(resolveProviderApiKeys(" k1 ", ["k1", "k2", "  ", "k3"])).toEqual(["k1", "k2", "k3"]);
    expect(packProviderApiKeys(["k1"])).toEqual({ apiKey: "k1", apiKeys: undefined });
    expect(packProviderApiKeys(["k1", "k2"])).toEqual({ apiKey: "k1", apiKeys: ["k1", "k2"] });
    expect(resolveFishApiKeys({ fishApiKey: "f1", fishApiKeys: ["f1", "f2"] })).toEqual(["f1", "f2"]);
  });

  it("rotates across multiple keys of the same AI provider on 429/401 before falling back", async () => {
    const seenKeys: string[] = [];
    const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const key = headers.get("x-goog-api-key") ?? "";
      seenKeys.push(key);
      if (key === "gem-bad") {
        return Response.json({ error: { message: "Quota exceeded" } }, { status: 429 });
      }
      return Response.json({
        candidates: [{ content: { parts: [{ text: "ok-from-key-2" }] } }],
      });
    }) as typeof fetch;

    const res = await runWithFallback(
      { messages: [{ role: "user", content: "hola" }] },
      {
        chain: [{ id: "1", provider: "gemini", model: "gemini-2.5-flash", enabled: true }],
        providers: {
          gemini: { enabled: true, apiKey: "gem-bad", apiKeys: ["gem-bad", "gem-good"] },
        },
        fetchFn,
      },
    );
    expect(res.content).toBe("ok-from-key-2");
    expect(seenKeys).toEqual(["gem-bad", "gem-good"]);
  });

  it("manages saved Fish voices and custom spoken cue overrides", () => {
    const list1 = upsertSavedFishVoice(undefined, { id: "v1", name: "Valentino" });
    const list2 = upsertSavedFishVoice(list1, { id: "v2", name: "Sofía" });
    const list3 = upsertSavedFishVoice(list2, { id: "v1", name: "Valentino" });
    expect(list3).toEqual([
      { id: "v1", name: "Valentino" },
      { id: "v2", name: "Sofía" },
    ]);
    expect(resolveSpokenCueText("Mitad.", { "Mitad.": "¡Vas por la mitad!" })).toBe("¡Vas por la mitad!");
    expect(resolveSpokenCueText("Tres", { "Mitad.": "¡Vas por la mitad!" })).toBe("Tres");
  });

  it("supports multiple simultaneous custom OpenAI-compatible providers in runWithFallback", async () => {
    const calledUrls: string[] = [];
    const fetchFn = (async (url: string | URL | Request) => {
      const str = String(url);
      calledUrls.push(str);
      if (str.includes("nvidia.com")) {
        return Response.json({ error: { message: "Rate limit" } }, { status: 429 });
      }
      return Response.json({
        choices: [{ message: { content: "ok-from-custom-2" } }],
      });
    }) as typeof fetch;

    const res = await runWithFallback(
      { messages: [{ role: "user", content: "hola" }] },
      {
        chain: [
          { id: "1", provider: "custom:nvidia", model: "meta/llama-3.3-70b-instruct", enabled: true },
          { id: "2", provider: "custom:deepseek", model: "deepseek-chat", enabled: true },
        ],
        providers: {
          "custom:nvidia": {
            enabled: true,
            label: "NVIDIA NIM",
            baseUrl: "https://integrate.api.nvidia.com/v1",
            apiKey: "nv-key",
          },
          "custom:deepseek": {
            enabled: true,
            label: "DeepSeek",
            baseUrl: "https://api.deepseek.com/v1",
            apiKey: "ds-key",
          },
        },
        fetchFn,
      },
    );
    expect(res.content).toBe("ok-from-custom-2");
    expect(res.provider).toBe("custom:deepseek");
    expect(calledUrls).toEqual([
      "https://integrate.api.nvidia.com/v1/chat/completions",
      "https://api.deepseek.com/v1/chat/completions",
    ]);
  });

  it("maps the 3 simplified workout voice profiles cleanly", () => {
    expect(WORKOUT_VOICE_PROFILES.map((p) => p.label)).toEqual([
      "Guía completa",
      "Solo avisos cortos",
      "Silencio",
    ]);

    const full = normalizeWorkoutVoicePrefs({ ...DEFAULT_WORKOUT_VOICE_PREFS, ...applyWorkoutVoiceProfile("full") });
    expect(resolveWorkoutVoiceProfile(full)).toBe("full");
    expect(full.mode).toBe("voice");
    expect(full.minimal).toBe(false);
    expect(full.transitions).toBe(true);
    expect(full.restWarnings).toBe(true);
    expect(full.cheers).toBe(false);

    const short = normalizeWorkoutVoicePrefs({ ...DEFAULT_WORKOUT_VOICE_PREFS, ...applyWorkoutVoiceProfile("short") });
    expect(resolveWorkoutVoiceProfile(short)).toBe("short");
    expect(short.mode).toBe("voice");
    expect(short.minimal).toBe(true);
    expect(short.countdown).toBe("3");
    expect(short.cheers).toBe(false);

    const silent = normalizeWorkoutVoicePrefs({ ...DEFAULT_WORKOUT_VOICE_PREFS, ...applyWorkoutVoiceProfile("silent") });
    expect(resolveWorkoutVoiceProfile(silent)).toBe("silent");
    expect(silent.mode).toBe("muted");
    expect(silent.cheers).toBe(false);

    expect(resolveWorkoutVoiceProfile({ mode: "beeps", minimal: false })).toBe("short");
  });
});
