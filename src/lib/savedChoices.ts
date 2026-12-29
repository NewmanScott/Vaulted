import { DEFAULT_PAGE_SIZE, PAGE_SIZES, type ViewMode } from "../types";
import { readStored, store } from "./browserStorage";

// The layout and page size belong to the browser, not the account, so logging out keeps them.
const LAYOUT_KEY = "vaulted_layout";
const PAGE_SIZE_KEY = "vaulted_page_size";

export function savedLayout(): ViewMode {
  return readStored(LAYOUT_KEY) === "list" ? "list" : "grid";
}

export function saveLayout(layout: ViewMode) {
  store(LAYOUT_KEY, layout);
}

export function savedPageSize(): number {
  const saved = readStored(PAGE_SIZE_KEY);
  return PAGE_SIZES.find((size) => String(size) === saved) ?? DEFAULT_PAGE_SIZE;
}

export function savePageSize(size: number) {
  store(PAGE_SIZE_KEY, String(size));
}
