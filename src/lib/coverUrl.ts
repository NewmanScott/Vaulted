const withImageSize = (url: string, size: string) =>
  url.includes("images.igdb.com/igdb/image/upload/") ? url.replace(/\/t_[^/]+\//, `/${size}/`) : url;

/** IGDB cover URLs embed a size token (e.g. t_thumb, t_cover_big). Use 2x cover for sharp grid display. */
export function getHighResCoverUrl(coverUrl: string | null | undefined): string | null {
  return coverUrl ? withImageSize(coverUrl, "t_cover_big_2x") : null;
}

/** A screenshot 569px wide, or up to 1920px when `large`. */
export function getScreenshotUrl(url: string, large = false): string {
  return withImageSize(url, large ? "t_1080p" : "t_screenshot_med");
}
