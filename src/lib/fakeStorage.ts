/** Stand-ins for `localStorage` in tests, which run without a browser. */
export function fakeStorage(items: Record<string, string> = {}) {
  const stored = new Map(Object.entries(items));
  return {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  };
}

/** Throws on every use, as when the browser blocks storage. */
export function blockedStorage() {
  const blocked = () => {
    throw new Error("Storage is blocked");
  };
  return { getItem: blocked, setItem: blocked, removeItem: blocked };
}
