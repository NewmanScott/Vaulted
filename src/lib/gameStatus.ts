import { GameStatus, GAME_STATUSES, StatusFilter } from "../types";

export const STATUS_OPTIONS: { value: GameStatus; label: string }[] = [
  { value: "playing", label: "Playing" },
  { value: "complete", label: "Complete" },
  { value: "backlog", label: "Backlog" },
  { value: "dropped", label: "Dropped" },
];

export const statusLabel = (status: GameStatus) => STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

/** The fill that marks each Status, on its dot and its bar. */
export const STATUS_COLORS: Record<GameStatus, string> = {
  playing: "bg-playing",
  complete: "bg-complete",
  backlog: "bg-backlog",
  dropped: "bg-dropped",
};

export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All Games" },
  { value: "playing", label: "Playing" },
  { value: "complete", label: "Complete" },
  { value: "backlog", label: "Backlog" },
  { value: "dropped", label: "Dropped" },
];

export function isValidGameStatus(value: unknown): value is GameStatus {
  return typeof value === "string" && (GAME_STATUSES as readonly string[]).includes(value);
}
