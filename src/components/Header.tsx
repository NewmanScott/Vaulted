import { Search, Download, Upload, LogOut, User, BarChart2, Compass, Plus, ChevronDown } from "lucide-react";
import type { ExportFormat } from "../lib/collectionExport";
import { followInApp, navigate, STATS_PATH } from "../lib/pageUrl";
import { cn } from "../lib/utils";
import { usePopover } from "../lib/usePopover";
import { fieldInputClass, menuItemClass, menuPanelClass, pageWidthClass, primaryButtonClass, quietButtonClass } from "./controlStyles";
import { VaultMark } from "./VaultMark";

interface HeaderProps {
  search: string;
  onSearch: (search: string) => void;
  /** Off where the Collection isn't on screen to search. */
  showSearch: boolean;
  user: { username: string } | null;
  onLoginClick: () => void;
  onAddClick: () => void;
  onProfileClick: () => void;
  onRecommendClick: () => void;
  onExport: (format: ExportFormat) => void;
  onImportClick: () => void;
  onLogout: () => void;
}

const NAV_BUTTON = cn(quietButtonClass, "px-2 sm:px-3 md:px-2 lg:px-3");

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
    <div
      ref={rootRef}
      className="relative"
      // Tabbing out closes it: left open, it could cover the control that has focus.
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        className={cn(
          quietButtonClass,
          "group gap-2 px-2 lg:pr-3",
          open && "bg-line text-ink"
        )}
        aria-label={`Account: ${username}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-xs font-semibold uppercase text-ink"
          aria-hidden
        >
          {username.charAt(0)}
        </span>
        <span className="hidden max-w-[8rem] truncate text-xs font-semibold lg:block" aria-hidden>
          {username}
        </span>
        <ChevronDown
          className={cn("hidden size-3.5 shrink-0 text-muted transition-transform sm:block group-hover:text-ink", open && "rotate-180 text-ink")}
          aria-hidden
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 pt-2">
          <div
            role="menu"
            className={cn(menuPanelClass, "min-w-[11rem]")}
          >
            <p className="truncate border-b border-line mb-1 px-3 pb-2 pt-1.5 text-xs text-muted lg:hidden">{username}</p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                // Focus goes to the trigger, so the dialog can give it back on closing.
                close(true);
                onProfileClick();
              }}
              className={menuItemClass}
            >
              <User className="size-4" aria-hidden />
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
                className={menuItemClass}
              >
                <Download className="size-4" aria-hidden />
                Export {format.toUpperCase()}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close(true);
                onImportClick();
              }}
              className={menuItemClass}
            >
              <Upload className="size-4" aria-hidden />
              Import CSV
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className={menuItemClass}
            >
              <LogOut className="size-4" aria-hidden />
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
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        data-collection-search
        aria-label="Search your collection"
        aria-keyshortcuts={enabled ? "/" : undefined}
        placeholder={placeholder}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        disabled={!enabled}
        className={cn(fieldInputClass, "peer text-ellipsis pl-10 placeholder-shown:pr-10")}
      />
      {enabled && (
        <kbd
          className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-lg border border-line px-1.5 font-sans text-xs leading-5 text-muted peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden [@media(hover:hover)]:block"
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
  showSearch,
  user,
  onLoginClick,
  onAddClick,
  onProfileClick,
  onRecommendClick,
  onExport,
  onImportClick,
  onLogout,
}: HeaderProps) {
  return (
    <header className="shrink-0 border-b border-line bg-canvas">
      <div className={cn(pageWidthClass, "flex items-center gap-3 py-3 sm:gap-5 md:py-4")}>
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <VaultMark className="size-7 shrink-0 sm:size-8" />
          <h1 className="truncate text-xl font-semibold">Vaulted</h1>
        </div>

        {showSearch && (
          <>
            <span className="hidden h-6 w-px shrink-0 bg-line md:block" aria-hidden />

            <div className="hidden min-w-0 max-w-[520px] flex-1 md:block">
              <SearchField
                search={search}
                onSearch={onSearch}
                enabled={user !== null}
                placeholder={user ? "Search your collection…" : "Log in to search your collection"}
              />
            </div>
          </>
        )}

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
              <a
                href={STATS_PATH}
                onClick={(e) => followInApp(e, () => navigate(STATS_PATH))}
                aria-label="Stats"
                className={NAV_BUTTON}
              >
                <BarChart2 className="size-4" aria-hidden />
                <span className="hidden sm:inline md:hidden lg:inline">Stats</span>
              </a>
              <UserMenu username={user.username} onProfileClick={onProfileClick} onExport={onExport} onImportClick={onImportClick} onLogout={onLogout} />
              <button
                type="button"
                onClick={onAddClick}
                aria-label="Add Game"
                aria-keyshortcuts="a"
                title="Add Game (A)"
                className={cn(primaryButtonClass, "ml-1 min-w-11 px-0 sm:ml-2 sm:px-4")}
              >
                <Plus className="size-4" strokeWidth={2.75} aria-hidden />
                <span className="hidden sm:inline">Add Game</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onLoginClick}
              className={primaryButtonClass}
            >
              Login
            </button>
          )}
        </div>
      </div>

      {showSearch && (
        <div className="border-t border-line px-4 pb-3 pt-3 md:hidden sm:px-6">
          <div className="mx-auto w-full max-w-md">
            <SearchField
              search={search}
              onSearch={onSearch}
              enabled={user !== null}
              placeholder={user ? "Search your collection…" : "Log in to search"}
            />
          </div>
        </div>
      )}
    </header>
  );
}
