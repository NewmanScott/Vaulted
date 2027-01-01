import { describe, expect, it } from "vitest";
import { getScreenshotUrl } from "./coverUrl";

describe("getScreenshotUrl", () => {
  const thumb = "https://images.igdb.com/igdb/image/upload/t_thumb/abc.jpg";

  it("asks IGDB for a small image, or a large one", () => {
    expect(getScreenshotUrl(thumb)).toBe("https://images.igdb.com/igdb/image/upload/t_screenshot_med/abc.jpg");
    expect(getScreenshotUrl(thumb, true)).toBe("https://images.igdb.com/igdb/image/upload/t_1080p/abc.jpg");
  });

  it("leaves an image from elsewhere alone", () => {
    expect(getScreenshotUrl("data:image/png;base64,AAAA", true)).toBe("data:image/png;base64,AAAA");
  });
});
