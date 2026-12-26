import { useState, useRef, useEffect } from "react";
import { Search, LogOut, User, BarChart2, Plus } from "lucide-react";
import { cn } from "../lib/utils";

interface HeaderProps {
  search: string;
  onSearch: (search: string) => void;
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
  const buttonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (restoreFocus = false) => {
    setMenuOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu(true);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={menuRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        className={cn(
          "min-h-10 max-w-[7rem] truncate rounded-full px-3 text-[10px] font-bold uppercase tracking-widest transition-colors sm:max-w-[10rem] sm:px-3",
          menuOpen ? "bg-white/10 text-white" : "text-muted hover:bg-white/5 hover:text-white"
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
            className="min-w-[9rem] overflow-hidden rounded-xl border border-white/10 bg-raised py-1 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
          >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onProfileClick();
            }}
            className="flex w-full items-center gap-2 min-h-11 px-4 text-left text-[10px] font-bold uppercase tracking-widest text-muted transition-colors hover:bg-white/5 hover:text-white focus-visible:bg-white/5 focus-visible:text-white"
          >
            <User className="size-3.5" aria-hidden />
            Profile
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onStatsClick();
            }}
            className="flex w-full items-center gap-2 min-h-11 px-4 text-left text-[10px] font-bold uppercase tracking-widest text-muted transition-colors hover:bg-white/5 hover:text-white focus-visible:bg-white/5 focus-visible:text-white"
          >
            <BarChart2 className="size-3.5" aria-hidden />
            Stats
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onLogout();
            }}
            className="flex w-full items-center gap-2 min-h-11 px-4 text-left text-[10px] font-bold uppercase tracking-widest text-muted transition-colors hover:bg-white/5 hover:text-white focus-visible:bg-white/5 focus-visible:text-white"
          >
            <LogOut className="size-3.5" aria-hidden />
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
  onSearch,
  user,
  onLoginClick,
  onAddClick,
  onProfileClick,
  onStatsClick,
  onLogout,
}: HeaderProps) {
  return (
    <header className="shrink-0 border-b border-white/10 bg-surface">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-5 sm:px-6 lg:px-10">
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-white sm:size-8" aria-hidden>
            <div className="h-3.5 w-3.5 rotate-45 bg-black sm:h-4 sm:w-4" />
          </div>
          <h1 className="truncate text-base font-bold uppercase tracking-tighter sm:text-xl">Vaulted</h1>
        </div>

        <span className="hidden h-6 w-px shrink-0 bg-white/10 md:block" aria-hidden />

        <div className="hidden min-w-0 max-w-[520px] flex-1 md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <input
              type="search"
              aria-label="Search your collection"
              placeholder={user ? "Search your collection…" : "Log in to search your collection"}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              disabled={!user}
              className="w-full rounded-lg border border-white/10 bg-white/5 min-h-10 py-2 pl-10 pr-4 text-sm transition-colors placeholder:text-subtle focus:border-white/30 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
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
                aria-label="Add Game"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-white px-4 text-[10px] font-bold uppercase tracking-widest text-black transition-colors hover:bg-gray-200 sm:px-5 sm:text-xs"
              >
                <Plus className="size-3.5" strokeWidth={2.75} aria-hidden />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add Game</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onLoginClick}
              className="inline-flex min-h-10 items-center rounded-lg bg-white px-5 text-[10px] font-bold uppercase tracking-widest text-black transition-colors hover:bg-gray-200 sm:text-xs"
            >
              Login
            </button>
          )}
        </div>
      </div>

      <div className="border-t border-white/5 px-4 pb-3 md:hidden sm:px-6">
        <div className="relative mx-auto w-full max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            type="search"
            aria-label="Search your collection"
            placeholder={user ? "Search your collection…" : "Log in to search"}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            disabled={!user}
            className="w-full rounded-lg border border-white/10 bg-white/5 min-h-10 py-2 pl-10 pr-4 text-sm transition-colors focus:border-white/30 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>
      </div>
    </header>
  );
}
