/** Values the browser wouldn't store, kept until the page is reloaded; null for one it wouldn't remove. */
const unsaved = new Map<string, string | null>();

/** The saved value, or null when there is none or storage can't be read. */
export function readStored(key: string): string | null {
  const value = unsaved.get(key);
  if (value !== undefined) return value;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saves a value in the browser, or removes it when null. */
export function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
}
