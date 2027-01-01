const withImageSize = (url: string, size: string) =>
  url.includes("images.igdb.com/igdb/image/upload/") ? url.replace(/\/t_[^/]+\//, `/${size}/`) : url;

/** IGDB cover URLs embed a size token (e.g. t_thumb, t_cover_big). Use 2x cover for sharp grid display. */
export function getHighResCoverUrl(coverUrl: string | null | undefined): string | null {
  return coverUrl ? withImageSize(coverUrl, "t_cover_big_2x") : null;
}

const SCREENSHOT_SIZES = { small: "t_screenshot_med", medium: "t_720p", large: "t_1080p" };

export type ScreenshotSize = keyof typeof SCREENSHOT_SIZES;

/** A screenshot 569px wide when small, and up to 1280px when medium or 1920px when large. */
export function getScreenshotUrl(url: string, size: ScreenshotSize): string {
  return withImageSize(url, SCREENSHOT_SIZES[size]);
}
