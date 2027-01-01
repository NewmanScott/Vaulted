import { clearToken, getToken } from "./auth";
import { AUTH_ERRORS } from "./authValidation";
import { isCollectionStats } from "./collectionStats";
import { localToday } from "./gameDates";
import { MAX_CATALOG_LOOKUP, MAX_STATUS_LOOKUP } from "../types";
import type {
  Account,
  AuthSession,
  CollectionQuery,
  CollectionStats,
  CollectionStatus,
  FilterChoices,
  Game,
  GameChanges,
  GamePage,
  IGDBGame,
  ImportedGame,
  ImportResult,
  NewGame,
  Recommendations,
  Suggestion,
  SuggestionMode,
  TitleDetails,
  TitlePreview,
  TitleTotals,
  UserProfile,
  YearInReview,
} from "../types";

/** A failed call to the Vaulted server, with a message ready to show the user. */
export class VaultedClientError extends Error {
  /** The HTTP status, or null when the server couldn't be reached. */
  readonly status: number | null;

  constructor(status: number | null, message: string) {
    super(message);
    this.name = "VaultedClientError";
    this.status = status;
  }
}

export interface VaultedClientDeps {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  getToken: () => string | null;
  /** The day it is where the player is, as YYYY-MM-DD. The server dates Status changes by it. */
  today: () => string;
  /** The time zone the player is in, as an IANA name. Stats count the Games added in each month by it. */
  timeZone: () => string;
  /** Called when the server rejects the session token. */
  onSessionExpired: () => void;
}

/** How to word a failure of one route. */
interface Failure {
  /** Shown when the server gives no message of its own. */
  fallback: string;
  /** Shown for a 404, meaning the route itself is missing: the server is out of date. */
  notFound?: string;
}

const PASSWORD_PATH = "/api/auth/password";

const DATABASE_DOWN = "The database isn't connected. Check MONGODB_URI and restart the server.";
const UNREACHABLE = "Can't reach the server. Check your connection and try again.";

const PROFILE_MISSING = "The profile service isn't reachable. Restart the server and try again.";
const STATS_MISSING = "The stats service isn't reachable. Restart the server and try again.";
const YEAR_IN_REVIEW_MISSING = "Year in review isn't reachable. Restart the server and try again.";
const FILTERS_MISSING = "Platform and Genre filters aren't reachable. Restart the server and try again.";
const EXPORT_MISSING = "Export isn't reachable. Restart the server and try again.";
const IMPORT_MISSING = "Import isn't reachable. Restart the server and try again.";
const SUGGESTIONS_MISSING = "Suggestions aren't reachable. Restart the server and try again.";
const RECOMMENDATIONS_MISSING = "Recommendations aren't reachable. Restart the server and try again.";
const TITLES_MISSING = "Title pages aren't reachable. Restart the server and try again.";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function serverMessage(data: unknown): string | null {
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string" && data.error) {
    return data.error;
  }
  return null;
}

function describeFailure(status: number, data: unknown, failure: Failure): string {
  if (status === 503) return DATABASE_DOWN;
  if (status === 404 && failure.notFound) return failure.notFound;
  return serverMessage(data) ?? failure.fallback;
}

export function createVaultedClient({ fetch, getToken, today, timeZone, onSessionExpired }: VaultedClientDeps) {
  /** While it changes, the server refuses the old token before this browser has the new one. */
  let changingPassword = false;

  async function request<T>(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    failure: Failure,
    options: { query?: Record<string, string | number | null>; body?: unknown; keepalive?: boolean } = {}
  ): Promise<T> {
    const headers = new Headers();
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let url = path;
    if (options.query) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== null) params.set(key, String(value));
      }
      url = `${path}?${params}`;
    }

    let body: string | undefined;
    if (options.body !== undefined) {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await fetch(url, { method, headers, body, ...(options.keepalive ? { keepalive: true } : {}) });
    } catch {
      throw new VaultedClientError(null, UNREACHABLE);
    }

    const data = await readJson(response);
    // A newer token means the password changed while this was on its way, and that session goes on.
    if (response.status === 401 && token && token === getToken() && (!changingPassword || path === PASSWORD_PATH)) {
      onSessionExpired();
    }
    if (!response.ok) {
      throw new VaultedClientError(response.status, describeFailure(response.status, data, failure));
    }
    return data as T;
  }

  return {
    auth: {
      register: (username: string, password: string) =>
        request<AuthSession>("POST", "/api/auth/register", { fallback: AUTH_ERRORS.generic }, {
          body: { username, password },
        }),
      login: (username: string, password: string) =>
        request<AuthSession>("POST", "/api/auth/login", { fallback: AUTH_ERRORS.generic }, {
          body: { username, password },
        }),
      me: () =>
        request<Account>("GET", "/api/auth/me", {
          fallback: "Your profile couldn't be loaded. Try again.",
          notFound: PROFILE_MISSING,
        }),
      updateProfile: (profile: Omit<UserProfile, "username">) =>
        request<Account>("PATCH", "/api/auth/profile", {
          fallback: "Your profile couldn't be saved. Try again.",
          notFound: PROFILE_MISSING,
        }, { body: profile }),
      /** Ends every session, this one's token included, and answers a new token for this one. */
      changePassword: async (currentPassword: string, newPassword: string) => {
        changingPassword = true;
        try {
          return await request<Pick<AuthSession, "token">>("POST", PASSWORD_PATH, {
            fallback: "Your password wasn't changed. Try again.",
            notFound: PROFILE_MISSING,
          }, { body: { currentPassword, newPassword } });
        } finally {
          changingPassword = false;
        }
      },
      /** Deletes the account and its whole Collection, for good, and ends every session. */
      deleteAccount: (password: string) =>
        request<{ message: string }>("POST", "/api/auth/delete", {
          fallback: "Your account wasn't deleted. Try again.",
          notFound: PROFILE_MISSING,
        }, { body: { password } }).then(() => undefined),
    },
    games: {
      list: (query: CollectionQuery) =>
        request<GamePage>("GET", "/api/games", { fallback: "Your games couldn't be loaded. Try again." }, {
          query: { ...query },
        }),
      /** Every Game in the Collection, earliest added first, for an export. */
      all: async (): Promise<Game[]> => {
        const data = await request<Game[] | undefined>("GET", "/api/games/all", {
          fallback: "Your Collection couldn't be exported. Try again.",
          notFound: EXPORT_MISSING,
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, EXPORT_MISSING);
        return data;
      },
      /** The Platforms and Genres the Collection can be filtered by. */
      filterChoices: async (): Promise<FilterChoices> => {
        const data = await request<FilterChoices | undefined>("GET", "/api/games/filter-choices", {
          fallback: "Your Platform and Genre filters couldn't be loaded. Try again.",
          notFound: FILTERS_MISSING,
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, FILTERS_MISSING);
        return data;
      },
      add: (game: NewGame) =>
        request<Game>("POST", "/api/games", { fallback: `${game.title} wasn't added. Try again.` }, {
          body: { ...game, today: today() },
        }),
      update: (id: string, changes: GameChanges) =>
        request<Game>("PATCH", `/api/games/${encodeURIComponent(id)}`, {
          fallback: "Your changes weren't saved. Try again.",
        }, { body: { ...changes, today: today() } }),
      // keepalive lets a removal sent as the page closes still reach the server.
      remove: (game: Pick<Game, "_id" | "title">) =>
        request<{ message: string }>("DELETE", `/api/games/${encodeURIComponent(game._id)}`, {
          fallback: `${game.title} wasn't removed. Try again.`,
        }, { keepalive: true }).then(() => undefined),
      /** Which of these Catalog titles are already in the Collection, and with what Status. */
      statusesOf: async (igdbIds: readonly number[]): Promise<CollectionStatus[]> => {
        const found: CollectionStatus[] = [];
        for (let start = 0; start < igdbIds.length; start += MAX_STATUS_LOOKUP) {
          const batch = igdbIds.slice(start, start + MAX_STATUS_LOOKUP);
          found.push(
            ...(await request<CollectionStatus[]>("GET", "/api/games/statuses", {
              fallback: "Your Collection couldn't be checked. Try again.",
            }, { query: { igdbIds: batch.join(",") } }))
          );
        }
        return found;
      },
      /** The Game the player has for a Catalog title, or null. */
      ofTitle: async (igdbId: number): Promise<Game | null> => {
        const data = await request<Game | null | undefined>("GET", `/api/games/title/${igdbId}`, {
          fallback: "Your Collection couldn't be checked. Try again.",
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (data === undefined) throw new VaultedClientError(null, TITLES_MISSING);
        return data;
      },
      /** What every player has made of a Catalog title. */
      titleTotals: async (igdbId: number): Promise<TitleTotals> => {
        const data = await request<TitleTotals | undefined>("GET", `/api/games/title/${igdbId}/totals`, {
          fallback: "The totals for all players couldn't be loaded. Try again.",
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, TITLES_MISSING);
        return data;
      },
      /** Adds up to MAX_CATALOG_LOOKUP Games at once, answering for each in order. */
      import: (games: readonly ImportedGame[]) =>
        request<ImportResult[]>("POST", "/api/games/import", {
          fallback: "These Games weren't imported. Try again.",
          notFound: IMPORT_MISSING,
        }, { body: { games } }),
      /** A Backlog Game to play next: not `after`, the one just shown, unless it is the only one. */
      suggest: async ({
        mode,
        after = "",
        exclude,
      }: {
        mode: SuggestionMode;
        after?: string;
        /** Ids of removed Games the server may still hold. */
        exclude: Iterable<string>;
      }): Promise<Suggestion> => {
        const data = await request<Suggestion | undefined>("GET", "/api/games/suggestion", {
          fallback: "A Game couldn't be suggested. Try again.",
          notFound: SUGGESTIONS_MISSING,
        }, { query: { mode, after, exclude: [...exclude].join(",") } });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, SUGGESTIONS_MISSING);
        return data;
      },
      /** Catalog titles to add, none of them in `shown`, the Catalog ids already offered. */
      recommend: (shown: Iterable<number>) =>
        request<Recommendations>("POST", "/api/games/recommendations", {
          fallback: "Recommendations couldn't be loaded. Try again.",
          notFound: RECOMMENDATIONS_MISSING,
        }, { body: { shown: [...shown] } }),
      /** `exclude` has the ids of removed Games the server may still hold, to leave out of those waiting longest. */
      stats: async ({ exclude }: { exclude: Iterable<string> }): Promise<CollectionStats> => {
        const data = await request<unknown>("GET", "/api/games/stats", {
          fallback: "Your stats couldn't be loaded. Try again.",
          notFound: STATS_MISSING,
        }, { query: { timeZone: timeZone(), exclude: [...exclude].join(",") } });
        if (!isCollectionStats(data)) throw new VaultedClientError(null, STATS_MISSING);
        return data;
      },
      yearInReview: async (): Promise<YearInReview> => {
        const data = await request<YearInReview | undefined>("GET", "/api/games/year-in-review", {
          fallback: "Your Year in review couldn't be loaded. Try again.",
          notFound: YEAR_IN_REVIEW_MISSING,
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, YEAR_IN_REVIEW_MISSING);
        return data;
      },
    },
    catalog: {
      search: (query: string) =>
        request<IGDBGame[]>("POST", "/api/igdb/search", {
          fallback: "Search isn't working right now. Check your connection and try again.",
        }, { body: { query } }),
      /** One title with everything its page shows. Fails with a 404 when the Catalog doesn't have it. */
      title: async (igdbId: number): Promise<TitleDetails> => {
        const data = await request<TitleDetails | undefined>("GET", `/api/igdb/titles/${igdbId}`, {
          fallback: "This title couldn't be loaded. Try again.",
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, TITLES_MISSING);
        return data;
      },
      /** Up to six titles the Catalog lists as similar to this one, best first. */
      similar: async (igdbId: number): Promise<TitlePreview[]> => {
        const data = await request<TitlePreview[] | undefined>("GET", `/api/igdb/titles/${igdbId}/similar`, {
          fallback: "Similar titles couldn't be loaded. Try again.",
        });
        // A server without this route answers with the page itself, which isn't JSON.
        if (!data) throw new VaultedClientError(null, TITLES_MISSING);
        return data;
      },
      /** Finds titles by Catalog id, leaving out any the Catalog doesn't have. */
      lookup: async (igdbIds: readonly number[]): Promise<IGDBGame[]> => {
        const found: IGDBGame[] = [];
        for (let start = 0; start < igdbIds.length; start += MAX_CATALOG_LOOKUP) {
          found.push(
            ...(await request<IGDBGame[]>("POST", "/api/igdb/lookup", {
              fallback: "The Catalog isn't answering right now. Try again.",
              notFound: IMPORT_MISSING,
            }, { body: { igdbIds: igdbIds.slice(start, start + MAX_CATALOG_LOOKUP) } }))
          );
        }
        return found;
      },
    },
  };
}

export type VaultedClient = ReturnType<typeof createVaultedClient>;

/** Dispatched on `window` when the server ends the session. */
export const LOGOUT_EVENT = "vaulted:logout";

/** The browser's client: the token is kept in the browser, and an expired session logs out. */
export const vaulted: VaultedClient = createVaultedClient({
  fetch: (input, init) => window.fetch(input, init),
  getToken,
  today: localToday,
  timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  onSessionExpired: () => {
    clearToken();
    window.dispatchEvent(new Event(LOGOUT_EVENT));
  },
});
