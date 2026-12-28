import { useCallback, useRef, useState } from "react";
import type { Game, GameChanges, StatusFilter } from "../types";
import type { ToastOptions } from "../components/Toast";
import { vaulted, VaultedClientError } from "./vaultedClient";
import { localToday } from "./gameDates";
import { describeQuickChange, quickValues, valuesAfter, type QuickValues } from "./quickChange";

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
  /** The values each Game's newest unsettled change set. An older change must not touch them. */
  const latest = useRef(new Map<string, QuickValues>());
  /** Games held in view during a follow-up, with their values from before it began. */
  const holds = useRef(new Map<string, QuickValues>());
  /** Changes the server hasn't answered yet. */
  const saving = useRef(new Set<QuickValues>());
  // The filter can change while a save is out; the latest one decides whether a card leaves.
  const filter = useRef(statusFilter);
  filter.current = statusFilter;

  const setOverride = (id: string, values: QuickValues) => {
    latest.current.set(id, values);
    setOverrides((all) => ({ ...all, [id]: values }));
  };
  /** Compared by identity: each change makes its own object, even when the values are equal. */
  const isLatest = (id: string, values: QuickValues) => latest.current.get(id) === values;
  /** Clears the values one change set, unless a newer change has replaced them. */
  const clearOverride = (id: string, values: QuickValues) => {
    if (!isLatest(id, values)) return;
    latest.current.delete(id);
    setOverrides(({ [id]: _dropped, ...rest }) => rest);
  };

  /** Loads the page again now that the server has the change; the card may leave a filtered view. */
  const settle = async (id: string, values: QuickValues) => {
    const { status } = latest.current.get(id) ?? values;
    if (filter.current !== "all" && filter.current !== status) onLeaving(id);
    await refresh();
    clearOverride(id, values);
  };

  const failed = async (id: string, values: QuickValues, err: unknown, fallback: string) => {
    if (isLatest(id, values)) holds.current.delete(id);
    clearOverride(id, values);
    showToast({ tone: "error", message: err instanceof VaultedClientError ? err.message : fallback });
    await refresh();
  };

  const revert = async (game: Game, previous: QuickValues) => {
    // Its own object, since the toasts of a hold and its follow-up share one `before`.
    const before = { ...previous };
    holds.current.delete(game._id);
    setOverride(game._id, before);
    try {
      await vaulted.games.update(game._id, before);
    } catch (err) {
      await failed(game._id, before, err, `${game.title} wasn't changed back. Try again.`);
      return;
    }
    await settle(game._id, before);
  };

  /** `game` is the Game as its card shows it. */
  const change = async (game: Game, changes: GameChanges, { hold = false }: QuickChangeOptions = {}) => {
    const id = game._id;
    const before = holds.current.get(id) ?? quickValues(game);
    if (hold) holds.current.set(id, before);
    else holds.current.delete(id);

    const after = valuesAfter(game, changes, localToday());
    setOverride(id, after);

    saving.current.add(after);
    try {
      await vaulted.games.update(id, changes);
    } catch (err) {
      await failed(id, after, err, `${game.title} wasn't changed. Try again.`);
      return;
    } finally {
      saving.current.delete(after);
    }

    showToast({
      message: describeQuickChange(game.title, before, after),
      action: { label: "Undo", onAction: () => void revert(game, before) },
    });
    // A hold released while this was saving left the settling to here.
    if (!hold || (isLatest(id, after) && !holds.current.has(id))) await settle(id, after);
  };

  /** The follow-up closed with nothing more to change: the Game may leave the view now. */
  const release = async (game: Game) => {
    const held = latest.current.get(game._id);
    if (!holds.current.delete(game._id) || !held || saving.current.has(held)) return;
    await settle(game._id, held);
  };

  const apply = useCallback(
    (games: Game[]) => games.map((game) => (overrides[game._id] ? { ...game, ...overrides[game._id] } : game)),
    [overrides]
  );

  return { apply, change, release };
}
