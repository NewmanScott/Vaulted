/** IGDB cover URLs embed a size token (e.g. t_thumb, t_cover_big). Use 2x cover for sharp grid display. */
export function getHighResCoverUrl(coverUrl: string | null | undefined): string | null {
  if (!coverUrl) return null;
  if (!coverUrl.includes("images.igdb.com/igdb/image/upload/")) return coverUrl;
  return coverUrl.replace(/\/t_[^/]+\//, "/t_cover_big_2x/");
}
