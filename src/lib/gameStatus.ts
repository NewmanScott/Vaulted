import { GameStatus, GAME_STATUSES, StatusFilter } from "../types";

export const STATUS_OPTIONS: { value: GameStatus; label: string }[] = [
  { value: "playing", label: "Playing" },
  { value: "complete", label: "Complete" },
  { value: "backlog", label: "Backlog" },
  { value: "dropped", label: "Dropped" },
];

export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All Games" },
  { value: "playing", label: "Playing" },
  { value: "complete", label: "Completed" },
  { value: "backlog", label: "Backlog" },
  { value: "dropped", label: "Dropped" },
];

export function isValidGameStatus(value: unknown): value is GameStatus {
  return typeof value === "string" && (GAME_STATUSES as readonly string[]).includes(value);
}
