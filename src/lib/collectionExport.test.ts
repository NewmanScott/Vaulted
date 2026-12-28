import { describe, expect, it } from "vitest";
import type { Game } from "../types.ts";
import { toCsv, toJson } from "./collectionExport.ts";

const HEADER =
  "Catalog id,Title,Release year,Status,Rating,Platform,Started,Finished,Notes,Genres,Available platforms,Date added";

const full: Game = {
  _id: "internal-id",
  igdbId: 7,
  title: "Outer Wilds",
  coverUrl: "https://images.test/cover.jpg",
  rating: 9,
  notes: "Loved it",
  status: "complete",
  startedOn: "2026-01-02",
  finishedOn: "2026-02-03",
  releaseYear: 2019,
  genres: [
    { id: 31, name: "Adventure" },
    { id: 9, name: "Puzzle" },
  ],
  availablePlatforms: [
    { id: 6, name: "PC (Microsoft Windows)" },
    { id: 130, name: "Nintendo Switch" },
  ],
  platformId: 130,
  addedAt: "2026-01-01T10:20:30.000Z",
  createdAt: "2026-01-05T00:00:00.000Z",
  updatedAt: "2026-01-06T00:00:00.000Z",
};

const bare: Game = {
  ...full,
  rating: null,
  notes: "",
  status: "backlog",
  startedOn: null,
  finishedOn: null,
  releaseYear: null,
  genres: [],
  availablePlatforms: [],
  platformId: null,
};

/** Reads CSV back the way a spreadsheet does: the header row, then one list of cells per Game. */
function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  for (const [, before, quoted, plain] of csv
    .replace(/^\uFEFF/, "")
    .replace(/\r\n$/, "")
    .matchAll(/(^|,|\r\n)(?:"((?:[^"]|"")*)"|([^",\r\n]*))/g)) {
    if (before !== ",") rows.push([]);
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
  }
  return rows;
}

const cell = (csv: string, column: string) => {
  const [header, row] = parseCsv(csv);
  return row[header.indexOf(column)];
};

describe("CSV", () => {
  it("has a byte order mark, a header row and every field of a Game", () => {
    expect(toCsv([full])).toBe(
      `\uFEFF${HEADER}\r\n` +
        "7,Outer Wilds,2019,complete,9,Nintendo Switch,2026-01-02,2026-02-03,Loved it," +
        "Adventure; Puzzle,PC (Microsoft Windows); Nintendo Switch,2026-01-01T10:20:30.000Z\r\n"
    );
  });

  it("leaves unknown values empty", () => {
    expect(toCsv([bare])).toBe(
      `\uFEFF${HEADER}\r\n7,Outer Wilds,,backlog,,,,,,,,2026-01-01T10:20:30.000Z\r\n`
    );
  });

  it("is only the header row for an empty Collection", () => {
    expect(toCsv([])).toBe(`\uFEFF${HEADER}\r\n`);
  });

  it("tells a Rating of 0 from Not rated", () => {
    expect(cell(toCsv([{ ...full, rating: 0 }]), "Rating")).toBe("0");
    expect(cell(toCsv([{ ...full, rating: null }]), "Rating")).toBe("");
  });

  it.each(["one, two", 'the "best" one', "first\nsecond", "first\r\nsecond", "a\rb", "Pokémon Ōkami 日本 🎮", " spaced "])(
    "keeps Notes of %j through being parsed back",
    (notes) => {
      const csv = toCsv([{ ...full, notes }, full]);
      expect(cell(csv, "Notes")).toBe(notes);
      expect(parseCsv(csv).map((row) => row.length)).toEqual([12, 12, 12]);
    }
  );

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx", "'quoted", "'=1"])(
    "puts one ' before text starting like a formula: %j",
    (text) => {
      const csv = toCsv([{ ...full, title: text, notes: text }]);
      expect(cell(csv, "Title")).toBe(`'${text}`);
      expect(cell(csv, "Notes")).toBe(`'${text}`);
    }
  );

  it("leaves those characters alone anywhere else in the text", () => {
    expect(cell(toCsv([{ ...full, notes: "a=b 'c'" }]), "Notes")).toBe("a=b 'c'");
  });
});

describe("JSON", () => {
  it("has every field of a Game, and no internal ids or cover link", () => {
    expect(JSON.parse(toJson([full]))).toEqual([
      {
        catalogId: 7,
        title: "Outer Wilds",
        releaseYear: 2019,
        status: "complete",
        rating: 9,
        platform: "Nintendo Switch",
        startedOn: "2026-01-02",
        finishedOn: "2026-02-03",
        notes: "Loved it",
        genres: ["Adventure", "Puzzle"],
        availablePlatforms: ["PC (Microsoft Windows)", "Nintendo Switch"],
        addedAt: "2026-01-01T10:20:30.000Z",
      },
    ]);
  });

  it("has null for unknown values, and keeps a Rating of 0", () => {
    const [unknown, zero] = JSON.parse(toJson([bare, { ...bare, rating: 0 }]));
    expect(unknown).toMatchObject({
      releaseYear: null,
      rating: null,
      platform: null,
      startedOn: null,
      finishedOn: null,
      notes: "",
      genres: [],
      availablePlatforms: [],
    });
    expect(zero.rating).toBe(0);
  });

  it("leaves formula-like text unchanged", () => {
    const [game] = JSON.parse(toJson([{ ...full, title: "=1+1", notes: "'quoted" }]));
    expect([game.title, game.notes]).toEqual(["=1+1", "'quoted"]);
  });

  it("is an empty list for an empty Collection", () => {
    expect(JSON.parse(toJson([]))).toEqual([]);
  });
});
