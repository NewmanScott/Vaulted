import { describe, expect, it } from "vitest";
import { describeQuickChange } from "./quickChange";

describe("describeQuickChange", () => {
  it("names a new Status", () => {
    expect(describeQuickChange("Hades", { status: "playing", rating: null }, { status: "complete", rating: null })).toBe(
      "Marked Hades Complete."
    );
  });

  it("names a new Rating", () => {
    expect(describeQuickChange("Hades", { status: "playing", rating: 3 }, { status: "playing", rating: 8 })).toBe(
      "Rated Hades 8."
    );
  });

  it("names a Rating of 0 as a Rating", () => {
    expect(describeQuickChange("Hades", { status: "playing", rating: null }, { status: "playing", rating: 0 })).toBe(
      "Rated Hades 0."
    );
  });

  it("says when the Rating was taken away", () => {
    expect(describeQuickChange("Hades", { status: "playing", rating: 8 }, { status: "playing", rating: null })).toBe(
      "Removed the Rating from Hades."
    );
  });

  it("names both when a Game is finished and rated in one go", () => {
    expect(describeQuickChange("Hades", { status: "playing", rating: null }, { status: "complete", rating: 8 })).toBe(
      "Marked Hades Complete and rated it 8."
    );
  });

  it("names only the Status when the Rating was left unrated", () => {
    expect(describeQuickChange("Hades", { status: "playing", rating: null }, { status: "complete", rating: null })).toBe(
      "Marked Hades Complete."
    );
  });
});
