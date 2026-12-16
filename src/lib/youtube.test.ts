import { describe, expect, it } from "vitest";
import { youtubeEmbedUrl, youtubeId } from "./youtube";

describe("youtube", () => {
  it("extracts ids from common URL shapes", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://example.com/watch?v=short")).toBeNull();
    expect(youtubeId("nonsense")).toBeNull();
  });

  it("builds privacy-enhanced embed URLs", () => {
    expect(youtubeEmbedUrl("dQw4w9WgXcQ", 42.7)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&playsinline=1&start=42",
    );
  });
});
