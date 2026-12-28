import { clearToken, getToken } from "./auth";
import { AUTH_ERRORS } from "./authValidation";
import { isCollectionStats } from "./collectionStats";
import { localToday } from "./gameDates";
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
  NewGame,
  Suggestion,
  SuggestionMode,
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

const DATABASE_DOWN = "The database isn't connected. Check MONGODB_URI and restart the server.";
const UNREACHABLE = "Can't reach the server. Check your connection and try again.";

const PROFILE_MISSING = "The profile service isn't reachable. Restart the server and try again.";
const STATS_MISSING = "The stats service isn't reachable. Restart the server and try again.";
const YEAR_IN_REVIEW_MISSING = "Year in review isn't reachable. Restart the server and try again.";
const FILTERS_MISSING = "Platform and Genre filters aren't reachable. Restart the server and try again.";
const EXPORT_MISSING = "Export isn't reachable. Restart the server and try again.";
const SUGGESTIONS_MISSING = "Suggestions aren't reachable. Restart the server and try again.";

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

export function createVaultedClient({ fetch, getToken, today, onSessionExpired }: VaultedClientDeps) {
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
    if (response.status === 401 && token) onSessionExpired();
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
        if (igdbIds.length === 0) return [];
        return request<CollectionStatus[]>("GET", "/api/games/statuses", {
          fallback: "Your Collection couldn't be checked. Try again.",
        }, { query: { igdbIds: igdbIds.join(",") } });
      },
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
      stats: async (): Promise<CollectionStats> => {
        const data = await request<unknown>("GET", "/api/games/stats", {
          fallback: "Your stats couldn't be loaded. Try again.",
          notFound: STATS_MISSING,
        });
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
    },
  };
}

export type VaultedClient = ReturnType<typeof createVaultedClient>;

/** Dispatched on `window` when the server ends the session. */
export const LOGOUT_EVENT = "vaulted:logout";

/** The browser's client: the token lives in localStorage, and an expired session logs out. */
export const vaulted: VaultedClient = createVaultedClient({
  fetch: (input, init) => window.fetch(input, init),
  getToken,
  today: localToday,
  onSessionExpired: () => {
    clearToken();
    window.dispatchEvent(new Event(LOGOUT_EVENT));
  },
});
