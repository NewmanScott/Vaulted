import { getHighResCoverUrl } from "../../src/lib/coverUrl.ts";
import type { CatalogTag } from "../../src/types.ts";
import type { Catalog, CatalogResult } from "./catalog.ts";

/** The slice of an HTTP client the IGDB adapter needs. `axios.post` satisfies it. */
export type HttpPost = (
  url: string,
  body: string | URLSearchParams,
  options?: { headers?: Record<string, string> }
) => Promise<{ data: unknown }>;

export interface IgdbCatalogOptions {
  clientId: string;
  clientSecret: string;
  post: HttpPost;
  /** Clock for token expiry, in milliseconds. Defaults to `Date.now`. */
  now?: () => number;
}

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const GAMES_URL = "https://api.igdb.com/v4/games";
/** Refresh the token this long before IGDB says it expires. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;

interface IgdbGame {
  id: number;
  name: string;
  cover?: { url?: string };
  first_release_date?: number;
  genres?: IgdbTag[];
  platforms?: IgdbTag[];
}

/** A bare id when IGDB can't expand the reference. */
type IgdbTag = number | { id: number; name?: string };

/** Drops tags without a name: there would be nothing to show for them. */
function toTags(tags: IgdbTag[] = []): CatalogTag[] {
  return tags.flatMap((tag) => (typeof tag === "object" && tag.name ? [{ id: tag.id, name: tag.name }] : []));
}

function escapeIgdbSearch(query: string): string {
  return query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function toCatalogResult(game: IgdbGame): CatalogResult {
  return {
    igdbId: game.id,
    title: game.name,
    coverUrl: game.cover?.url ? getHighResCoverUrl(`https:${game.cover.url}`) : null,
    releaseYear: game.first_release_date
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : null,
    genres: toTags(game.genres),
    platforms: toTags(game.platforms),
  };
}

/** The Catalog backed by IGDB, authenticating through Twitch's client-credentials flow. */
export function createIgdbCatalog({
  clientId,
  clientSecret,
  post,
  now = Date.now,
}: IgdbCatalogOptions): Catalog {
  let token: string | null = null;
  let tokenExpiry = 0;

  async function accessToken(): Promise<string> {
    const requestedAt = now();
    if (token && requestedAt < tokenExpiry) return token;

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
    });
    const { data } = (await post(TOKEN_URL, body)) as {
      data: { access_token: string; expires_in: number };
    };

    token = data.access_token;
    tokenExpiry = requestedAt + data.expires_in * 1000 - TOKEN_EXPIRY_MARGIN_MS;
    return token;
  }

  return {
    async search(query) {
      if (!clientId || !clientSecret) {
        throw new Error("IGDB credentials missing");
      }

      const { data } = await post(
        GAMES_URL,
        `search "${escapeIgdbSearch(query)}"; fields name, cover.url, first_release_date, genres.name, platforms.name; limit 10;`,
        { headers: { "Client-ID": clientId, Authorization: `Bearer ${await accessToken()}` } }
      );

      return (data as IgdbGame[]).map(toCatalogResult);
    },
  };
}
