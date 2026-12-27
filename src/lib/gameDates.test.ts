import { describe, expect, it } from "vitest";
import { localToday } from "./gameDates.ts";

describe("localToday", () => {
  // Built from local parts, so one end of the day falls on another UTC day in any zone but UTC.
  it("names the player's own calendar day, first minute to last", () => {
    expect(localToday(new Date(2026, 0, 5, 0, 0))).toBe("2026-01-05");
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localToday(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});
