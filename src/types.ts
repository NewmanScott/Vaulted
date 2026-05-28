export const NOTES_MAX_LENGTH = 500;

export const GAME_STATUSES = ["playing", "complete", "backlog", "dropped"] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];
export type StatusFilter = "all" | GameStatus;

export interface Game {
  _id: string;
  igdbId: number;
  title: string;
  coverUrl: string | null;
  rating: number | null;
  notes: string;
  status: GameStatus;
  releaseYear: number | null;
  addedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface IGDBGame {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  status?: GameStatus;
}

export interface User {
  id: string;
  username: string;
}

export interface UserProfile {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: string;
}

export type ViewMode = "grid" | "list";
export type SortOption = "addedAt" | "rating" | "title";
export type SortOrder = "asc" | "desc";

export interface CollectionStats {
  totalGames: number;
  byStatus: Record<GameStatus, number>;
  ratedCount: number;
  unratedCount: number;
  averageRating: number | null;
  topRated: { title: string; rating: number } | null;
  bottomRated: { title: string; rating: number } | null;
  withNotesCount: number;
}
