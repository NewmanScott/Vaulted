import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Game, TitleDetails } from "../types";
import { vaulted, VaultedClientError } from "./vaultedClient";

const messageOf = (err: unknown) => (err instanceof VaultedClientError ? err.message : "This title couldn't be loaded. Try again.");

/**
 * What the page of one title shows: the title from the Catalog, and the Game the player has for it.
 * Loads while `igdbId` isn't null. `collectionGames` is a new list each time the Collection has loaded,
 * so the Game is asked for again then: a change made anywhere may have been to this one.
 */
export function useTitlePage(igdbId: number | null, collectionGames: readonly Game[]) {
  const [title, setTitle] = useState<{ details: TitleDetails | null; unknown: boolean; error: string | null } | null>(null);
  const [owned, setOwned] = useState<{ game: Game | null; error: string | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // An Add or a removal can be answered long after the render it began in.
  const latestId = useRef(igdbId);
  latestId.current = igdbId;

  // Before the first paint, or another title, or another player's Game, would show for a moment.
  useLayoutEffect(() => {
    setTitle(null);
    setOwned(null);
  }, [igdbId, attempt]);

  useEffect(() => {
    if (igdbId === null) return;
    let stale = false;
    vaulted.catalog.title(igdbId).then(
      (details) => !stale && setTitle({ details, unknown: false, error: null }),
      (err) =>
        !stale &&
        setTitle({ details: null, unknown: err instanceof VaultedClientError && err.status === 404, error: messageOf(err) })
    );
    return () => {
      stale = true;
    };
  }, [igdbId, attempt]);

  useEffect(() => {
    if (igdbId === null) return;
    let stale = false;
    vaulted.games.ofTitle(igdbId).then(
      (game) => !stale && setOwned({ game, error: null }),
      // What an earlier load found is still the best answer.
      (err) => !stale && setOwned((known) => (known && !known.error ? known : { game: null, error: messageOf(err) }))
    );
    return () => {
      stale = true;
    };
  }, [igdbId, attempt, collectionGames]);

  return {
    title,
    owned,
    retry: () => setAttempt((n) => n + 1),
    /** Shows the player's Game as just saved, or null once it is deleted, if this is its title's page. */
    gameChanged: (changedId: number, game: Game | null) => {
      if (changedId === latestId.current) setOwned({ game, error: null });
    },
  };
}
