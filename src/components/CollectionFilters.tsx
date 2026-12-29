import type { CatalogTag, FilterChoices } from "../types";
import { NavSelect } from "./NavSelect";

interface CollectionFiltersProps {
  choices: FilterChoices;
  platform: CatalogTag | null;
  genre: CatalogTag | null;
  onFilterByPlatform: (platform: CatalogTag | null) => void;
  onFilterByGenre: (genre: CatalogTag | null) => void;
  onClear: () => void;
}

interface TagFilterProps {
  name: "Platform" | "Genre";
  choices: CatalogTag[];
  selected: CatalogTag | null;
  onSelect: (tag: CatalogTag | null) => void;
}

function TagFilter({ name, choices, selected, onSelect }: TagFilterProps) {
  // The last Game with the selected one may be gone, but it still filters the view, so it still shows.
  const tags = selected && !choices.some(({ id }) => id === selected.id) ? [selected, ...choices] : choices;
  if (tags.length === 0) return null;

  const select = (value: string) => {
    onSelect(tags.find(({ id }) => String(id) === value) ?? null);
    // With no choices left this filter goes away once cleared, so focus moves to the collection.
    if (!value && choices.length === 0) document.querySelector<HTMLElement>("main")?.focus();
  };

  return (
    <NavSelect
      ariaLabel={`Filter by ${name}`}
      value={String(selected?.id ?? "")}
      options={[{ value: "", label: `Any ${name}` }, ...tags.map((tag) => ({ value: String(tag.id), label: tag.name || `Chosen ${name}` }))]}
      onChange={select}
      className="min-w-28 flex-1 sm:w-52 sm:flex-none"
    />
  );
}

/** Narrows the Collection to one Platform, one Genre or both. Shows nothing when there is nothing to choose. */
export function CollectionFilters({
  choices,
  platform,
  genre,
  onFilterByPlatform,
  onFilterByGenre,
  onClear,
}: CollectionFiltersProps) {
  return (
    <>
      <TagFilter name="Platform" choices={choices.platforms} selected={platform} onSelect={onFilterByPlatform} />
      <TagFilter name="Genre" choices={choices.genres} selected={genre} onSelect={onFilterByGenre} />
      {(platform || genre) && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear Platform and Genre filters"
          className="inline-flex min-h-12 shrink-0 items-center rounded-md px-3 text-xs font-bold uppercase tracking-widest text-muted transition-colors hover:bg-white/5 hover:text-white"
        >
          Clear
        </button>
      )}
    </>
  );
}
