/**
 * Counts attempts by key, allowing `max` in each window, which starts with the first attempt.
 * shortcut: counts are in this process's memory, so move them to MongoDB before running more than one instance.
 */
export function createAttemptLimit({ max, windowMs }: { max: number; windowMs: number }) {
  const windows = new Map<string, { count: number; endsAt: number }>();

  return {
    /** Counts one attempt. Answers 0 when it is allowed, or how many seconds to wait. */
    attempt(key: string): number {
      const now = Date.now();
      for (const [other, { endsAt }] of windows) {
        if (endsAt <= now) windows.delete(other);
      }

      const current = windows.get(key) ?? { count: 0, endsAt: now + windowMs };
      if (current.count >= max) return Math.ceil((current.endsAt - now) / 1000);
      current.count++;
      windows.set(key, current);
      return 0;
    },
    /** Forgets a key's attempts, once one succeeds. */
    reset(key: string): void {
      windows.delete(key);
    },
  };
}
