import { useState, useEffect, useCallback } from "react";
import { api } from "./lib/api";
import { isCollectionStats } from "./lib/collectionStats";
import { getToken, setToken, clearToken } from "./lib/auth";
import {
  Game,
  GameStatus,
  IGDBGame,
  User,
  UserProfile,
  CollectionStats,
  ViewMode,
  SortOption,
  SortOrder,
  StatusFilter,
} from "./types";
import { AddGameModal } from "./components/AddGameModal";
import { EditGameModal } from "./components/EditGameModal";
import { AuthModal } from "./components/AuthModal";
import { ProfileModal } from "./components/ProfileModal";
import { StatsModal } from "./components/StatsModal";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { SubNavigation } from "./components/SubNavigation";
import { GameGrid } from "./components/GameGrid";

type FetchGamesOptions = {
  page?: number;
  status?: StatusFilter;
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("addedAt");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [limit, setLimit] = useState(10);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [error, setError] = useState<string | null>(null);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);

  const fetchGames = useCallback(
    async (overrides?: FetchGamesOptions) => {
      if (!getToken()) {
        setGames([]);
        setTotal(0);
        setLoading(false);
        return;
      }

      const nextPage = overrides?.page ?? page;
      const nextStatus = overrides?.status ?? statusFilter;

      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get("/api/games", {
          params: { page: nextPage, search, sort, order, limit, status: nextStatus },
        });
        setGames(data.games || []);
        setTotal(data.total || 0);
      } catch (err: any) {
        console.error("Failed to fetch games:", err);
        if (err.response?.status !== 401) {
          setError(err.response?.data?.error || "An unexpected error occurred while fetching games.");
        }
      } finally {
        setLoading(false);
      }
    },
    [page, search, sort, order, limit, statusFilter]
  );

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const { data } = await api.get("/api/auth/me");
      setUser({ id: data.id, username: data.username });
    } catch {
      clearToken();
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const onLogout = () => {
      setUser(null);
      setGames([]);
      setTotal(0);
    };
    window.addEventListener("vaulted:logout", onLogout);
    return () => window.removeEventListener("vaulted:logout", onLogout);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setGames([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      fetchGames();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchGames, user, authLoading]);

  const handleLogin = async (username: string, password: string) => {
    const { data } = await api.post("/api/auth/login", { username, password });
    setToken(data.token);
    setUser(data.user);
    setPage(1);
    setError(null);
  };

  const handleRegister = async (username: string, password: string) => {
    const { data } = await api.post("/api/auth/register", { username, password });
    setToken(data.token);
    setUser(data.user);
    setPage(1);
    setError(null);
  };

  const loadProfile = useCallback(async (): Promise<UserProfile> => {
    const { data } = await api.get("/api/auth/me");
    return {
      username: data.username,
      firstName: data.firstName || "",
      lastName: data.lastName || "",
      email: data.email || "",
      dateOfBirth: data.dateOfBirth || "",
    };
  }, []);

  const saveProfile = async (profile: Omit<UserProfile, "username">) => {
    await api.patch("/api/auth/profile", profile);
  };

  const loadStats = useCallback(async (): Promise<CollectionStats> => {
    const { data } = await api.get("/api/games/stats");
    if (!isCollectionStats(data)) {
      throw new Error("Stats API unavailable. Restart the dev server and try again.");
    }
    return data;
  }, []);

  const handleLogout = () => {
    clearToken();
    setUser(null);
    setGames([]);
    setTotal(0);
    setIsAddModalOpen(false);
    setIsProfileModalOpen(false);
    setIsStatsModalOpen(false);
    setIsEditModalOpen(false);
    setSelectedGame(null);
  };

  const handleAddGame = async (gameData: IGDBGame) => {
    const status = gameData.status ?? "playing";
    try {
      await api.post("/api/games", {
        igdbId: gameData.igdbId,
        title: gameData.title,
        coverUrl: gameData.coverUrl,
        releaseYear: gameData.releaseYear,
        status,
      });
      setIsAddModalOpen(false);
      setStatusFilter(status);
      setPage(1);
      await fetchGames({ page: 1, status });
    } catch (err: any) {
      console.error("Failed to add game:", err);
      const message = err.response?.data?.error;
      if (err.response?.status === 503) {
        alert("Database not connected. Check MONGODB_URI and restart the server.");
      } else {
        alert(message || "Failed to add game to the database.");
      }
      throw err;
    }
  };

  const handleUpdateGame = async (id: string, updates: Partial<Game>) => {
    try {
      await api.patch(`/api/games/${id}`, updates);
      setIsEditModalOpen(false);
      setSelectedGame(null);
      await fetchGames();
    } catch (err: any) {
      console.error("Failed to update game:", err);
      alert(err.response?.data?.error || "Failed to save changes to the database.");
    }
  };

  const handleDeleteGame = async (id: string) => {
    if (!confirm("Are you sure you want to remove this game?")) return;
    try {
      await api.delete(`/api/games/${id}`);
      await fetchGames();
    } catch (err: any) {
      console.error("Failed to delete game:", err);
      alert(err.response?.data?.error || "Failed to remove game.");
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-gray-500 text-[10px] uppercase font-bold tracking-widest">
        Loading...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen min-w-[375px] flex-col bg-[#0a0a0a] text-gray-100 font-sans selection:bg-white selection:text-black">
      <Header
        search={search}
        setSearch={setSearch}
        setPage={setPage}
        user={user}
        onLoginClick={() => setIsAuthModalOpen(true)}
        onAddClick={() => setIsAddModalOpen(true)}
        onProfileClick={() => setIsProfileModalOpen(true)}
        onStatsClick={() => setIsStatsModalOpen(true)}
        onLogout={handleLogout}
      />

      <SubNavigation
        viewMode={viewMode}
        setViewMode={setViewMode}
        sort={sort}
        order={order}
        setSort={setSort}
        setOrder={setOrder}
        setPage={setPage}
        limit={limit}
        setLimit={setLimit}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-10">
        <div className="max-w-7xl mx-auto">
          {error && (
            <div className="mb-8 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs font-bold uppercase tracking-widest flex items-center justify-between">
              <span>Error: {error}</span>
              <button type="button" onClick={() => setError(null)} className="hover:text-white transition-colors">
                Dismiss
              </button>
            </div>
          )}
          <GameGrid
            loading={loading}
            games={games}
            viewMode={viewMode}
            onEdit={(game) => {
              setSelectedGame(game);
              setIsEditModalOpen(true);
            }}
            onDelete={handleDeleteGame}
          />
        </div>
      </main>

      {user && (
        <Footer page={page} total={total} totalPages={totalPages} setPage={setPage} limit={limit} />
      )}

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />

      {user && (
        <ProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          onLoad={loadProfile}
          onSave={saveProfile}
        />
      )}

      {user && (
        <StatsModal isOpen={isStatsModalOpen} onClose={() => setIsStatsModalOpen(false)} onLoad={loadStats} />
      )}

      {user && (
        <AddGameModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleAddGame}
          defaultStatus="playing"
        />
      )}

      {isEditModalOpen && selectedGame && user && (
        <EditGameModal
          game={selectedGame}
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setSelectedGame(null);
          }}
          onUpdate={handleUpdateGame}
        />
      )}
    </div>
  );
}
