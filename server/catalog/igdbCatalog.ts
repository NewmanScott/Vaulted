import { getHighResCoverUrl } from "../../src/lib/coverUrl.ts";
import { MAX_CATALOG_LOOKUP, type CatalogTag } from "../../src/types.ts";
import {
  HIGH_CATALOG_RATING,
  MAX_SCREENSHOTS,
  MIN_CATALOG_RATINGS,
  type Catalog,
  type CatalogResult,
  type RatedTitle,
} from "./catalog.ts";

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
  /** Clock for token expiry and the rate limit, in milliseconds. Defaults to `Date.now`. */
  now?: () => number;
}

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const GAMES_URL = "https://api.igdb.com/v4/games";
/** Refresh the token this long before IGDB says it expires. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;
/** IGDB allows four requests per second. */
const REQUEST_INTERVAL_MS = 250;
const FIELD_NAMES = "name, cover.url, first_release_date, genres.name, platforms.name";
const GAME_FIELDS = `fields ${FIELD_NAMES};`;
const DETAIL_FIELDS = `fields ${FIELD_NAMES}, release_dates.date, release_dates.date_format.format, involved_companies.developer, involved_companies.publisher, involved_companies.company.name, summary, screenshots.url;`;
const RATED_FIELDS = `fields ${FIELD_NAMES}, total_rating, total_rating_count;`;

interface IgdbGame {
  id: number;
  name: string;
  cover?: { url?: string };
  first_release_date?: number;
  genres?: IgdbTag[];
  platforms?: IgdbTag[];
  total_rating?: number;
  total_rating_count?: number;
  similar_games?: number[];
  summary?: string;
  screenshots?: (number | { url?: string })[];
  release_dates?: (number | { date?: number; date_format?: number | { format?: string } })[];
  involved_companies?: (number | { developer?: boolean; publisher?: boolean; company?: IgdbTag })[];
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

/** IGDB gives a full timestamp even when it knows only the month, quarter or year, and says which in the date's format. */
function toReleaseDate({ first_release_date: first, release_dates = [] }: IgdbGame): string | null {
  if (!first) return null;
  const formats = release_dates.flatMap((release) =>
    typeof release === "object" && release.date === first && typeof release.date_format === "object"
      ? [release.date_format.format]
      : []
  );
  const day = new Date(first * 1000).toISOString().slice(0, 10);
  if (formats.includes("YYYYMMMMDD")) return day;
  if (formats.includes("YYYYMMMM")) return day.slice(0, 7);
  const quarter = formats.find((format) => /^YYYYQ[1-4]$/.test(format ?? ""));
  return quarter ? `${day.slice(0, 4)}-${quarter.slice(4)}` : null;
}

function companyNames(companies: IgdbGame["involved_companies"] = [], role: "developer" | "publisher"): string[] {
  const inRole = companies.flatMap((involved) =>
    typeof involved === "object" && involved[role] && involved.company ? [involved.company] : []
  );
  return [...new Set(toTags(inRole).map(({ name }) => name))];
}

function toRatedTitle(game: IgdbGame): RatedTitle {
  return {
    ...toCatalogResult(game),
    catalogRating: game.total_rating ?? null,
    ratingCount: game.total_rating_count ?? 0,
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
  let nextRequestAt = 0;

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

  /** Waits for the next free request slot. Slots are spaced out, so callers at the same moment queue up. */
  async function requestSlot(): Promise<void> {
    const requestedAt = now();
    const slot = Math.max(requestedAt, nextRequestAt);
    nextRequestAt = slot + REQUEST_INTERVAL_MS;
    if (slot > requestedAt) await new Promise((resolve) => setTimeout(resolve, slot - requestedAt));
  }

  async function queryGames(query: string): Promise<IgdbGame[]> {
    if (!clientId || !clientSecret) {
      throw new Error("IGDB credentials missing");
    }

    const headers = { "Client-ID": clientId, Authorization: `Bearer ${await accessToken()}` };
    await requestSlot();
    const { data } = await post(GAMES_URL, query, { headers });

    return data as IgdbGame[];
  }

  return {
    async search(query) {
      const games = await queryGames(`search "${escapeIgdbSearch(query)}"; ${GAME_FIELDS} limit 10;`);
      return games.map(toCatalogResult);
    },
    async lookup(igdbIds) {
      if (igdbIds.length === 0) return [];
      const games = await queryGames(`where id = (${igdbIds.join(",")}); ${GAME_FIELDS} limit ${igdbIds.length};`);
      return games.map(toCatalogResult);
    },
    async details(igdbId) {
      const [game] = await queryGames(`where id = ${igdbId}; ${DETAIL_FIELDS} limit 1;`);
      return game
        ? {
            ...toCatalogResult(game),
            releaseDate: toReleaseDate(game),
            developers: companyNames(game.involved_companies, "developer"),
            publishers: companyNames(game.involved_companies, "publisher"),
            summary: game.summary?.trim() || null,
            screenshots: (game.screenshots ?? [])
              .flatMap((shot) => (typeof shot === "object" && shot.url ? [`https:${shot.url}`] : []))
              .slice(0, MAX_SCREENSHOTS),
          }
        : null;
    },
    async highlyRated(genreIds = []) {
      const filters = [
        `total_rating >= ${HIGH_CATALOG_RATING}`,
        `total_rating_count >= ${MIN_CATALOG_RATINGS}`,
        // Without these the list fills up with special editions and DLC of the same few titles.
        "version_parent = null",
        "parent_game = null",
        ...(genreIds.length > 0 ? [`genres = (${genreIds.join(",")})`] : []),
      ];
      const games = await queryGames(
        `where ${filters.join(" & ")}; ${RATED_FIELDS} sort total_rating desc; limit ${MAX_CATALOG_LOOKUP};`
      );
      return games.map(toRatedTitle);
    },
    async similarTo(igdbIds) {
      if (igdbIds.length === 0) return [];
      const sources = await queryGames(
        `where id = (${igdbIds.join(",")}); fields similar_games; limit ${igdbIds.length};`
      );
      const ids = [...new Set(sources.flatMap((source) => source.similar_games ?? []))].slice(0, MAX_CATALOG_LOOKUP);
      if (ids.length === 0) return [];
      const games = await queryGames(`where id = (${ids.join(",")}); ${RATED_FIELDS} limit ${ids.length};`);
      return games.map((game) => ({
        ...toRatedTitle(game),
        similarTo: sources.filter((source) => source.similar_games?.includes(game.id)).map((source) => source.id),
      }));
    },
  };
}
