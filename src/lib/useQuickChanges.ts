import { useCallback, useRef, useState } from "react";
import type { Game, GameChanges, StatusFilter } from "../types";
import type { ToastOptions } from "../components/Toast";
import { vaulted, VaultedClientError } from "./vaultedClient";
import { describeQuickChange, type QuickValues } from "./quickChange";

interface QuickChangeDeps {
  showToast: (options: ToastOptions) => void;
  /** Loads the current page again; resolves once it has. */
  refresh: () => Promise<void>;
  statusFilter: StatusFilter;
  /** Called before a Game leaves the view, so focus can move off its card. */
  onLeaving: (id: string) => void;
}

export interface QuickChangeOptions {
  /**
   * Keep the Game in view after saving, because the card asks a follow-up question (Complete
   * opens the Rating). The next change, or `release`, ends the hold; its toast covers both.
   */
  hold?: boolean;
}

/**
 * Status and Rating changes made straight from a card. Each one shows on the card at once, saves
 * in the background, and offers Undo. If it can't be saved the card goes back to what was saved.
 */
export function useQuickChanges({ showToast, refresh, statusFilter, onLeaving }: QuickChangeDeps) {
  /** Values shown on a card until the page is loaded again after the change. */
  const [overrides, setOverrides] = useState<Readonly<Record<string, QuickValues>>>({});
  /** Games held in view during a follow-up, with their values from before it began. */
  const holds = useRef(new Map<string, QuickValues>());
  // The filter can change while a save is out; the latest one decides whether a card leaves.
  const filter = useRef(statusFilter);
  filter.current = statusFilter;

  const setOverride = (id: string, values: QuickValues) => setOverrides((all) => ({ ...all, [id]: values }));
  const clearOverride = (id: string) =>
    setOverrides((all) => {
      if (!(id in all)) return all;
      const { [id]: _dropped, ...rest } = all;
      return rest;
    });

  /** Loads the page again now that the server has the change; the card may leave a filtered view. */
  const settle = async (id: string, values: QuickValues) => {
    if (filter.current !== "all" && filter.current !== values.status) onLeaving(id);
    await refresh();
    clearOverride(id);
  };

  const failed = async (id: string, err: unknown, fallback: string) => {
    holds.current.delete(id);
    clearOverride(id);
    showToast({ tone: "error", message: err instanceof VaultedClientError ? err.message : fallback });
    await refresh();
  };

  const revert = async (game: Game, before: QuickValues) => {
    holds.current.delete(game._id);
    setOverride(game._id, before);
    try {
      await vaulted.games.update(game._id, before);
    } catch (err) {
      await failed(game._id, err, `${game.title} wasn't changed back. Try again.`);
      return;
    }
    await settle(game._id, before);
  };

  /** `game` is the Game as its card shows it. */
  const change = async (game: Game, changes: GameChanges, { hold = false }: QuickChangeOptions = {}) => {
    const id = game._id;
    const before = holds.current.get(id) ?? { status: game.status, rating: game.rating };
    if (hold) holds.current.set(id, before);
    else holds.current.delete(id);

    const after: QuickValues = {
      status: changes.status ?? game.status,
      rating: "rating" in changes ? (changes.rating ?? null) : game.rating,
    };
    setOverride(id, after);

    try {
      await vaulted.games.update(id, changes);
    } catch (err) {
      await failed(id, err, `${game.title} wasn't changed. Try again.`);
      return;
    }

    showToast({
      message: describeQuickChange(game.title, before, after),
      action: { label: "Undo", onAction: () => void revert(game, before) },
    });
    if (!hold) await settle(id, after);
  };

  /** The follow-up closed with nothing more to change: the Game may leave the view now. */
  const release = async (game: Game) => {
    if (!holds.current.delete(game._id)) return;
    await settle(game._id, { status: game.status, rating: game.rating });
  };

  const apply = useCallback(
    (games: Game[]) => games.map((game) => (overrides[game._id] ? { ...game, ...overrides[game._id] } : game)),
    [overrides]
  );

  return { apply, change, release };
}
