import { Search, Download, Upload, LogOut, User, BarChart2, Compass, Plus, ChevronDown } from "lucide-react";
import type { ExportFormat } from "../lib/collectionExport";
import { cn } from "../lib/utils";
import { usePopover } from "../lib/usePopover";
import { VaultMark } from "./VaultMark";

interface HeaderProps {
  search: string;
  onSearch: (search: string) => void;
  user: { username: string } | null;
  onLoginClick: () => void;
  onAddClick: () => void;
  onProfileClick: () => void;
  onRecommendClick: () => void;
  onStatsClick: () => void;
  onExport: (format: ExportFormat) => void;
  onImportClick: () => void;
  onLogout: () => void;
}

const NAV_BUTTON =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold uppercase tracking-widest text-muted transition-colors hover:bg-white/5 hover:text-white sm:px-3 md:px-2 lg:px-3";

const MENU_ITEM =
  "flex w-full items-center gap-2 min-h-11 px-4 text-left text-xs font-bold uppercase tracking-widest text-muted transition-colors hover:bg-white/5 hover:text-white focus-visible:bg-white/5 focus-visible:text-white";

function UserMenu({
  username,
  onProfileClick,
  onExport,
  onImportClick,
  onLogout,
}: {
  username: string;
  onProfileClick: () => void;
  onExport: (format: ExportFormat) => void;
  onImportClick: () => void;
  onLogout: () => void;
}) {
  const { open, setOpen, close, rootRef, triggerRef } = usePopover((root) =>
    root.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={cn(
          "group inline-flex min-h-11 items-center gap-2 rounded-full px-1.5 transition-colors sm:pr-2 lg:pr-3",
          open ? "bg-white/10 text-white" : "text-muted hover:bg-white/5 hover:text-white"
        )}
        aria-label={`Account: ${username}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-raised text-xs font-bold uppercase text-ink"
          aria-hidden
        >
          {username.charAt(0)}
        </span>
        <span className="hidden max-w-[8rem] truncate text-xs font-bold uppercase tracking-widest lg:block" aria-hidden>
          {username}
        </span>
        <ChevronDown
          className={cn("hidden size-3.5 shrink-0 text-subtle transition-transform sm:block group-hover:text-white", open && "rotate-180 text-white")}
          aria-hidden
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 pt-2">
          <div
            role="menu"
            className="min-w-[9rem] overflow-hidden rounded-xl border border-white/10 bg-raised py-1 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
          >
            <p className="truncate border-b border-white/5 px-4 pb-2 pt-1.5 text-xs text-subtle lg:hidden">{username}</p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onProfileClick();
              }}
              className={MENU_ITEM}
            >
              <User className="size-3.5" aria-hidden />
              Profile
            </button>
            {(["csv", "json"] as const).map((format) => (
              <button
                key={format}
                type="button"
                role="menuitem"
                onClick={() => {
                  close(true);
                  onExport(format);
                }}
                className={MENU_ITEM}
              >
                <Download className="size-3.5" aria-hidden />
                Export {format.toUpperCase()}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                // Focus goes to the trigger, so the dialog can give it back on closing.
                close(true);
                onImportClick();
              }}
              className={MENU_ITEM}
            >
              <Upload className="size-3.5" aria-hidden />
              Import CSV
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className={MENU_ITEM}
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

function SearchField({ search, onSearch, enabled, placeholder }: { search: string; onSearch: (s: string) => void; enabled: boolean; placeholder: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden />
      <input
        type="search"
        data-collection-search
        aria-label="Search your collection"
        aria-keyshortcuts={enabled ? "/" : undefined}
        placeholder={placeholder}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        disabled={!enabled}
        className="peer w-full rounded-lg border border-white/10 bg-white/5 min-h-11 py-2 pl-10 pr-10 text-sm transition-colors placeholder:text-subtle focus:border-white/30 disabled:cursor-not-allowed disabled:opacity-60"
      />
      {enabled && (
        <kbd
          className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-white/15 px-1.5 font-sans text-xs leading-5 text-subtle peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden [@media(hover:hover)]:block"
          aria-hidden
          title="Press / to search"
        >
          /
        </kbd>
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
  onRecommendClick,
  onStatsClick,
  onExport,
  onImportClick,
  onLogout,
}: HeaderProps) {
  return (
    <header className="shrink-0 border-b border-white/10 bg-surface">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-5 sm:px-6 lg:px-10">
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <VaultMark className="size-7 shrink-0 sm:size-8" />
          <h1 className="truncate text-base font-bold uppercase tracking-tighter sm:text-xl">Vaulted</h1>
        </div>

        <span className="hidden h-6 w-px shrink-0 bg-white/10 md:block" aria-hidden />

        <div className="hidden min-w-0 max-w-[520px] flex-1 md:block">
          <SearchField
            search={search}
            onSearch={onSearch}
            enabled={user !== null}
            placeholder={user ? "Search your collection…" : "Log in to search your collection"}
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {user ? (
            <>
              <button
                type="button"
                onClick={onRecommendClick}
                aria-label="Recommend a Game"
                title="Recommend a Game"
                className={NAV_BUTTON}
              >
                <Compass className="size-4" aria-hidden />
                <span className="hidden xl:inline">Recommend</span>
              </button>
              <button
                type="button"
                onClick={onStatsClick}
                aria-label="Stats"
                className={NAV_BUTTON}
              >
                <BarChart2 className="size-4" aria-hidden />
                <span className="hidden sm:inline md:hidden lg:inline">Stats</span>
              </button>
              <UserMenu username={user.username} onProfileClick={onProfileClick} onExport={onExport} onImportClick={onImportClick} onLogout={onLogout} />
              <button
                type="button"
                onClick={onAddClick}
                aria-label="Add Game"
                aria-keyshortcuts="a"
                title="Add Game (A)"
                className="ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-bold uppercase tracking-widest text-black transition-colors hover:bg-gray-200 sm:ml-2 sm:px-5"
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
              className="inline-flex min-h-11 items-center rounded-lg bg-white px-5 text-xs font-bold uppercase tracking-widest text-black transition-colors hover:bg-gray-200"
            >
              Login
            </button>
          )}
        </div>
      </div>

      <div className="border-t border-white/5 px-4 pb-3 pt-3 md:hidden sm:px-6">
        <div className="mx-auto w-full max-w-md">
          <SearchField
            search={search}
            onSearch={onSearch}
            enabled={user !== null}
            placeholder={user ? "Search your collection…" : "Log in to search"}
          />
        </div>
      </div>
    </header>
  );
}
