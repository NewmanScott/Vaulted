import { useState, useRef, useEffect } from "react";
import { Search, LogOut, User, BarChart2 } from "lucide-react";
import { cn } from "../lib/utils";

interface HeaderProps {
  search: string;
  setSearch: (val: string) => void;
  setPage: (val: number) => void;
  user: { username: string } | null;
  onLoginClick: () => void;
  onAddClick: () => void;
  onProfileClick: () => void;
  onStatsClick: () => void;
  onLogout: () => void;
}

function UserMenu({
  username,
  onProfileClick,
  onStatsClick,
  onLogout,
}: {
  username: string;
  onProfileClick: () => void;
  onStatsClick: () => void;
  onLogout: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  return (
    <div
      ref={menuRef}
      className="relative"
      onMouseEnter={() => setMenuOpen(true)}
      onMouseLeave={() => setMenuOpen(false)}
    >
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        className={cn(
          "max-w-[7rem] truncate rounded-full px-2 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors sm:max-w-[10rem] sm:px-3",
          menuOpen ? "bg-white/10 text-white" : "text-gray-400 hover:bg-white/5 hover:text-white"
        )}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
      >
        {username}
      </button>

      {menuOpen && (
        <div className="absolute right-0 top-full z-50 pt-2">
          <div
            role="menu"
            className="min-w-[9rem] overflow-hidden rounded-xl border border-white/10 bg-[#141414] py-1 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
          >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onProfileClick();
            }}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-widest text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <User className="h-3.5 w-3.5" />
            Profile
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onStatsClick();
            }}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-widest text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <BarChart2 className="h-3.5 w-3.5" />
            Stats
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onLogout();
            }}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-widest text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Header({
  search,
  setSearch,
  setPage,
  user,
  onLoginClick,
  onAddClick,
  onProfileClick,
  onStatsClick,
  onLogout,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-50 shrink-0 border-b border-white/10 bg-[#0f0f0f]">
      <div className="relative mx-auto flex max-w-7xl items-center px-4 py-3 sm:px-6 lg:px-10">
        <div className="relative z-10 flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-white sm:h-8 sm:w-8">
            <div className="h-3.5 w-3.5 rotate-45 bg-black sm:h-4 sm:w-4" />
          </div>
          <span className="truncate text-base font-bold uppercase tracking-tighter sm:text-xl">
            Vaulted
          </span>
        </div>

        <div className="absolute left-1/2 top-1/2 hidden w-full max-w-md -translate-x-1/2 -translate-y-1/2 px-4 md:block">
          <div className="relative">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-gray-500" />
            <input
              type="text"
              placeholder={user ? "Search your collection..." : "Log in to search your collection"}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              disabled={!user}
              className="w-full rounded-full border border-white/10 bg-white/5 py-2 pl-10 pr-4 text-sm transition-colors focus:border-white/30 focus:outline-none disabled:opacity-40"
            />
          </div>
        </div>

        <div className="relative z-10 ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
          {user ? (
            <>
              <UserMenu
                username={user.username}
                onProfileClick={onProfileClick}
                onStatsClick={onStatsClick}
                onLogout={onLogout}
              />
              <button
                type="button"
                onClick={onAddClick}
                className="rounded-full bg-white px-3 py-1.5 text-[10px] font-bold uppercase text-black transition-colors hover:bg-gray-200 sm:px-5 sm:py-2 sm:text-xs"
              >
                <span className="sm:hidden">+ Add</span>
                <span className="hidden sm:inline">+ Add Game</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onLoginClick}
              className="rounded-full bg-white px-4 py-1.5 text-[10px] font-bold uppercase text-black transition-colors hover:bg-gray-200 sm:px-5 sm:py-2 sm:text-xs"
            >
              Login
            </button>
          )}
        </div>
      </div>

      <div className="border-t border-white/5 px-4 pb-3 md:hidden sm:px-6">
        <div className="relative mx-auto w-full max-w-md">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-gray-500" />
          <input
            type="text"
            placeholder={user ? "Search your collection..." : "Log in to search"}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            disabled={!user}
            className="w-full rounded-full border border-white/10 bg-white/5 py-2 pl-10 pr-4 text-sm transition-colors focus:border-white/30 focus:outline-none disabled:opacity-40"
          />
        </div>
      </div>
    </header>
  );
}
