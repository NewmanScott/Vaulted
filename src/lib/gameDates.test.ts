import { describe, expect, it } from "vitest";
import { formatReleaseDate, formatWait, localToday } from "./gameDates.ts";

describe("localToday", () => {
  // Built from local parts, so one end of the day falls on another UTC day in any zone but UTC.
  it("names the player's own calendar day, first minute to last", () => {
    expect(localToday(new Date(2026, 0, 5, 0, 0))).toBe("2026-01-05");
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localToday(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});

describe("formatReleaseDate", () => {
  it.each([
    ["2015-05-19", "May 19, 2015"],
    ["2024-01-01", "January 1, 2024"],
    ["2015-05", "May 2015"],
    ["2015-Q2", "Q2 2015"],
  ])("writes %s as %s", (releaseDate, expected) => {
    expect(formatReleaseDate(releaseDate, "en-US")).toBe(expected);
  });
});

describe("formatWait", () => {
  // Built from local parts, since it counts the player's own calendar days.
  const since = (addedAt: Date, now: Date) => formatWait(addedAt.toISOString(), now);

  it.each([
    ["Added today", new Date(2026, 7, 31, 0, 5)],
    ["1 day", new Date(2026, 7, 30, 23, 59)],
    ["30 days", new Date(2026, 7, 1)],
    ["1 month", new Date(2026, 6, 31)],
    ["8 months", new Date(2025, 11, 31)],
    ["11 months", new Date(2025, 8, 1)],
    ["1 year", new Date(2025, 7, 31)],
    ["3 years", new Date(2022, 9, 1)],
  ])("says %s", (wait, addedAt) => {
    expect(since(addedAt, new Date(2026, 7, 31, 12, 0))).toBe(wait);
  });

  it("counts a month only once its day comes round", () => {
    expect(since(new Date(2026, 0, 31), new Date(2026, 1, 28))).toBe("28 days");
    expect(since(new Date(2026, 0, 15), new Date(2026, 2, 14))).toBe("1 month");
  });

  it("takes a date ahead of this device's clock as today", () => {
    expect(since(new Date(2026, 7, 31), new Date(2026, 6, 1))).toBe("Added today");
  });

  it("says so when the date isn't known", () => {
    expect(formatWait(null)).toBe("Date added unknown");
  });
});
