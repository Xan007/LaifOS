import { describe, expect, it } from "vitest";
import { extractUrlFromSharedText, parseTrainingMediaUrl } from "../src/index.ts";

describe("training media embed parser", () => {
  it("extracts HTTPS URLs from shared social text", () => {
    const url = extractUrlFromSharedText("Mira esta rutina de calistenia https://www.instagram.com/reel/C5xDemo123/ increíble.");
    expect(url).toBe("https://www.instagram.com/reel/C5xDemo123/");
  });

  it("parses YouTube watch, youtu.be, and Shorts with aspect ratio flag", () => {
    const watch = parseTrainingMediaUrl("https://www.youtube.com/watch?v=IODxDxX7oi4");
    expect(watch?.embedUrl).toBe("https://www.youtube-nocookie.com/embed/IODxDxX7oi4?rel=0");
    expect(watch?.isVertical).toBe(false);

    const short = parseTrainingMediaUrl("https://youtube.com/shorts/IODxDxX7oi4");
    expect(short?.embedUrl).toBe("https://www.youtube-nocookie.com/embed/IODxDxX7oi4?rel=0");
    expect(short?.isVertical).toBe(true);

    expect(parseTrainingMediaUrl("https://youtu.be/IODxDxX7oi4")?.embedUrl).toBe(
      "https://www.youtube-nocookie.com/embed/IODxDxX7oi4?rel=0",
    );
  });

  it("parses Instagram reels/posts and TikTok video player/v1 links", () => {
    const reel = parseTrainingMediaUrl("https://www.instagram.com/reel/C5xDemo123/");
    expect(reel?.embedUrl).toBe("https://www.instagram.com/reel/C5xDemo123/embed/");
    expect(reel?.isVertical).toBe(true);

    expect(parseTrainingMediaUrl("https://www.instagram.com/p/AbC12345/")?.embedUrl).toBe(
      "https://www.instagram.com/p/AbC12345/embed/",
    );

    const tiktok = parseTrainingMediaUrl("https://www.tiktok.com/@coach/video/7312345678901234567");
    expect(tiktok?.embedUrl).toBe("https://www.tiktok.com/player/v1/7312345678901234567?controls=1");
    expect(tiktok?.isVertical).toBe(true);
  });

  it("rejects non-HTTPS links and keeps non-embeddable links openable", () => {
    expect(parseTrainingMediaUrl("http://example.com/video")).toBeNull();
    expect(parseTrainingMediaUrl("javascript:alert(1)")).toBeNull();
    const shortTikTok = parseTrainingMediaUrl("https://vm.tiktok.com/ZM12345/");
    expect(shortTikTok?.platform).toBe("tiktok");
    expect(shortTikTok?.canEmbed).toBe(false);
  });
});
