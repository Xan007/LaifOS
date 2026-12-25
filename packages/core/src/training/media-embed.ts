import type { TrainingMediaPlatform } from "../schemas/training.ts";

export interface ParsedTrainingMedia {
  url: string;
  platform: TrainingMediaPlatform;
  embedUrl: string | null;
  canEmbed: boolean;
  isVertical: boolean;
  labelEs: string;
}

const URL_REGEX = /https:\/\/[^\s<>()"']+/i;
const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const IG_CODE_REGEX = /^[A-Za-z0-9_-]{5,32}$/;
const TIKTOK_ID_REGEX = /^\d{8,24}$/;

/** Extracts the first HTTPS URL from shared text (Instagram/TikTok/YouTube share sheets). */
export function extractUrlFromSharedText(text: string): string | null {
  const match = URL_REGEX.exec(text.trim());
  if (!match) return null;
  return match[0].replace(/[.,;!?]+$/, "");
}

function parseYouTube(parsed: URL): { embedUrl: string; isVertical: boolean } | null {
  const host = parsed.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  let videoId: string | null = null;
  let isVertical = false;
  if (host === "youtu.be") {
    videoId = parsed.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parsed.pathname === "/watch") {
      videoId = parsed.searchParams.get("v");
    } else if (parts[0] === "shorts") {
      videoId = parts[1] ?? null;
      isVertical = true;
    } else if (parts[0] === "embed" || parts[0] === "live") {
      videoId = parts[1] ?? null;
    }
  }
  if (!videoId || !YOUTUBE_ID_REGEX.test(videoId)) return null;
  return { embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`, isVertical };
}

function parseInstagram(parsed: URL): { embedUrl: string; isVertical: boolean } | null {
  const host = parsed.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  if (host !== "instagram.com") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  const kind = parts[0];
  const code = parts[1];
  if ((kind === "p" || kind === "reel" || kind === "reels") && code && IG_CODE_REGEX.test(code)) {
    const normalizedKind = kind === "reels" ? "reel" : kind;
    return {
      embedUrl: `https://www.instagram.com/${normalizedKind}/${code}/embed/`,
      isVertical: normalizedKind === "reel",
    };
  }
  return null;
}

function parseTikTok(parsed: URL): { embedUrl: string; isVertical: boolean } | null {
  const host = parsed.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  if (host !== "tiktok.com") return null;
  const parts = parsed.pathname.split("/").filter(Boolean);
  const videoIdx = parts.indexOf("video");
  const videoId = videoIdx >= 0 ? parts[videoIdx + 1] : null;
  if (videoId && TIKTOK_ID_REGEX.test(videoId)) {
    return {
      embedUrl: `https://www.tiktok.com/player/v1/${videoId}?controls=1`,
      isVertical: true,
    };
  }
  return null;
}

export function detectTrainingMediaPlatform(rawUrl: string): TrainingMediaPlatform {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\.|^m\./, "").toLowerCase();
    if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
      return "youtube";
    }
    if (host === "instagram.com" || host === "instagr.am") return "instagram";
    if (host === "tiktok.com" || host === "vm.tiktok.com" || host === "vt.tiktok.com") {
      return "tiktok";
    }
    return "other";
  } catch {
    return "other";
  }
}

export function platformLabelEs(platform: TrainingMediaPlatform): string {
  if (platform === "youtube") return "YouTube";
  if (platform === "instagram") return "Instagram";
  if (platform === "tiktok") return "TikTok";
  return "Enlace";
}

/** Validates an HTTPS URL and returns platform metadata plus safe embed URL when supported. */
export function parseTrainingMediaUrl(raw: string): ParsedTrainingMedia | null {
  const extracted = extractUrlFromSharedText(raw) ?? raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(extracted);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const platform = detectTrainingMediaPlatform(parsed.href);
  const resolved =
    platform === "youtube"
      ? parseYouTube(parsed)
      : platform === "instagram"
        ? parseInstagram(parsed)
        : platform === "tiktok"
          ? parseTikTok(parsed)
          : null;
  return {
    url: parsed.href,
    platform,
    embedUrl: resolved?.embedUrl ?? null,
    canEmbed: Boolean(resolved?.embedUrl),
    isVertical: resolved?.isVertical ?? platform === "tiktok",
    labelEs: platformLabelEs(platform),
  };
}
