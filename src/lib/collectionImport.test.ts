import { describe, expect, it } from "vitest";
import type { Game, IGDBGame } from "../types.ts";
import { toCsv } from "./collectionExport.ts";
import {
  gamesToImport,
  matchRows,
  MAX_IMPORT_BYTES,
  parseCsv,
  readImport,
  readImportFile,
  reviewRows,
  type ImportRow,
} from "./collectionImport.ts";

const PC = { id: 6, name: "PC (Microsoft Windows)" };
const SWITCH = { id: 130, name: "Nintendo Switch" };

function title(igdbId: number, name: string, platforms = [PC, SWITCH]): IGDBGame {
  return { igdbId, title: name, coverUrl: null, releaseYear: 2020, genres: [], platforms };
}

const CATALOG = [title(1, "Halo"), title(2, "Halo 2"), title(3, "Doom"), title(4, "Doom"), title(5, "Celeste", [PC])];

function sources(owned: number[] = []) {
  const searches: string[] = [];
  const lookups: number[][] = [];
  return {
    searches,
    lookups,
    lookup: async (ids: readonly number[]) => {
      lookups.push([...ids]);
      return CATALOG.filter(({ igdbId }) => ids.includes(igdbId));
    },
    search: async (query: string) => {
      searches.push(query);
      return CATALOG.filter((entry) => entry.title.toLowerCase().includes(query.toLowerCase()));
    },
    statusesOf: async (ids: readonly number[]) =>
      ids.filter((id) => owned.includes(id)).map((igdbId) => ({ igdbId, status: "playing" as const })),
  };
}

const quiet = () => ({ signal: new AbortController().signal, onProgress: () => {} });

async function review(csv: string, { owned = [] as number[], change = (rows: ImportRow[]) => rows } = {}) {
  const result = await matchRows(readImport(csv), sources(owned), quiet());
  return reviewRows(change(result.rows), result.ownedIds);
}

describe("parsing CSV", () => {
  it.each([
    ["a,b\r\nc,d\r\n", [["a", "b"], ["c", "d"]]],
    ["a,b\nc,d", [["a", "b"], ["c", "d"]]],
    ["a\rb", [["a"], ["b"]]],
    ['"a,1","say ""hi""","x\r\ny"\n', [["a,1", 'say "hi"', "x\r\ny"]]],
    ["a,,\n,b,", [["a", "", ""], ["", "b", ""]]],
    ['"",""', [["", ""]]],
    ['5" disk,x', [['5" disk', "x"]]],
    ["", []],
  ])("reads %j", (csv, rows) => {
    expect(parseCsv(csv)).toEqual(rows);
  });
});

describe("reading a file", () => {
  it.each([
    ["", "empty"],
    ["\uFEFF", "empty"],
    ["Name,Status\nHalo,playing", "no Title column"],
    ["Title\n\n  \n", "no Games"],
    ['Title\n"Halo', "isn't a CSV"],
    ["Title\nHa\0lo", "isn't a CSV"],
  ])("refuses %j", (csv, message) => {
    expect(() => readImport(csv)).toThrow(message);
  });

  it("refuses other kinds of file, other encodings and files over 5 MB", async () => {
    await expect(readImportFile(new File(["Title\nHalo"], "games.json"))).rejects.toThrow("isn't a CSV");
    await expect(readImportFile(new File([new Uint8Array([84, 0xff, 0xfe])], "a.csv"))).rejects.toThrow("isn't a CSV");
    await expect(readImportFile(new File(["x".repeat(MAX_IMPORT_BYTES + 1)], "a.csv"))).rejects.toThrow("5 MB");
    await expect(readImportFile(new File(["\uFEFFTitle\nHalo"], "A.CSV"))).resolves.toHaveLength(1);
  });

  it("takes 5,000 rows and 500 to match by title, and names the limit past either", () => {
    const withIds = (count: number) => `Catalog id,Title\n${"1,Halo\n".repeat(count)}`;
    expect(readImport(withIds(5000))).toHaveLength(5000);
    expect(() => readImport(withIds(5001))).toThrow("5,001 rows. The limit is 5,000");
    expect(readImport(`Title\n${"Halo\n".repeat(500)}`)).toHaveLength(500);
    expect(() => readImport(`Title\n${"Halo\n".repeat(501)}`)).toThrow("The limit is 500");
  });

  it("finds columns by name in any order or case, ignores others, and numbers rows as a spreadsheet does", () => {
    expect(readImport("Mood,NOTES, title \nhappy,'=x,Halo\n\n,,Doom")).toMatchObject([
      { number: 2, cells: { title: "Halo", notes: "'=x" } },
      { number: 4, cells: { title: "Doom", notes: "" } },
    ]);
  });
});

describe("matching rows", () => {
  it("matches by Catalog id, else by one exact title ignoring case, else asks", async () => {
    const rows = await review("Catalog id,Title\n5,Renamed\n,hALO\n,Doom\n,hal\n,Zelda\n999,Halo 2\nabc,Halo 2");
    expect(rows.map(({ state, row }) => [state, row.match?.igdbId ?? null])).toEqual([
      ["matched", 5],
      ["matched", 1],
      ["choice", null],
      ["choice", null],
      ["not_found", null],
      ["not_found", null],
      ["matched", 2],
    ]);
    expect(rows[6].problems.catalogId).toContain("“abc”");
  });

  it("searches each title once and looks ids up together", async () => {
    const from = sources();
    await matchRows(readImport("Catalog id,Title\n,Halo\n,halo\n1,x\n2,y\n1,z"), from, quiet());
    expect(from.searches).toEqual(["Halo"]);
    expect(from.lookups).toEqual([[1, 2]]);
  });

  it("keeps what it found when the Catalog fails, and takes up only the remaining rows after", async () => {
    const from = sources();
    let failing = true;
    const search = async (query: string) => {
      if (failing && query === "Celeste") throw new Error("down");
      return from.search(query);
    };
    const first = await matchRows(readImport("Title\nHalo\nCeleste"), { ...from, search }, quiet());
    expect(first.error).toEqual(new Error("down"));
    expect(reviewRows(first.rows, first.ownedIds).map(({ state }) => state)).toEqual(["matched", "unchecked"]);

    failing = false;
    const progress: number[] = [];
    const second = await matchRows(first.rows, { ...from, search }, { ...quiet(), onProgress: (n) => progress.push(n) });
    expect(second.error).toBeNull();
    expect(from.searches).toEqual(["Halo", "Celeste"]);
    expect(progress).toEqual([2]);
    expect(reviewRows(second.rows, second.ownedIds).map(({ state }) => state)).toEqual(["matched", "matched"]);
  });

  it("doesn't ask about a row the player skipped", async () => {
    const from = sources();
    const [halo, doom] = readImport("Title\nHalo\nDoom");
    await matchRows([halo, { ...doom, skipped: true }], from, quiet());
    expect(from.searches).toEqual(["Halo"]);
  });

  it("stops asking the Catalog once cancelled", async () => {
    const from = sources();
    const controller = new AbortController();
    const csv = `Title\n${Array.from({ length: 50 }, (_, i) => `Title ${i}`).join("\n")}`;
    await matchRows(readImport(csv), from, { signal: controller.signal, onProgress: () => controller.abort() });
    expect(from.searches.length).toBeLessThanOrEqual(4);
  });
});

describe("reviewing rows", () => {
  it("says which are in the Collection, repeated or skipped", async () => {
    const csv = "Title\nHalo\nCeleste\nceleste\nDoom\nDoom";
    expect((await review(csv, { owned: [1] })).map(({ state, repeatOf }) => [state, repeatOf])).toEqual([
      ["owned", null],
      ["matched", null],
      ["repeat", 3],
      ["choice", null],
      ["repeat", 5],
    ]);
  });

  it("imports the second of two rows when the first is skipped", async () => {
    const rows = await review("Title,Notes\nHalo,one\nHalo,two", {
      change: ([first, ...rest]) => [{ ...first, skipped: true }, ...rest],
    });
    expect(gamesToImport(rows, "backlog")).toMatchObject([{ igdbId: 1, notes: "two" }]);
  });

  it("reads valid values, and gives rows without a Status the default", async () => {
    const rows = await review(
      "Title,Status,Rating,Platform,Started,Finished,Notes,Date added\n" +
        "Halo, Complete ,0,nintendo switch,2025-01-02,2025-01-02,'quoted,2024-01-01T00:00:00.000Z\n" +
        "Celeste,,,,,,,"
    );
    expect(rows.map(({ problems }) => problems)).toEqual([{}, {}]);
    expect(gamesToImport(rows, "dropped")).toEqual([
      {
        igdbId: 1,
        status: "complete",
        rating: 0,
        platformId: 130,
        startedOn: "2025-01-02",
        finishedOn: "2025-01-02",
        notes: "'quoted",
        addedAt: "2024-01-01T00:00:00.000Z",
      },
      { igdbId: 5, status: "dropped", rating: null, platformId: null, startedOn: null, finishedOn: null, notes: "" },
    ]);
  });

  it("leaves the Platform unsaid when the file has no such column", async () => {
    expect(gamesToImport(await review("Title\nCeleste"), "backlog")[0]).not.toHaveProperty("platformId");
  });

  it("points out each invalid value and leaves it out, until it is fixed", async () => {
    const csv =
      "Title,Status,Rating,Platform,Started,Finished,Notes,Date added\n" +
      `Halo,finished,7.5,Sega,2025-13-01,1/2/2025,${"x".repeat(501)},yesterday`;
    const [bad] = await review(csv);
    expect(Object.keys(bad.problems).sort()).toEqual(
      ["addedAt", "finishedOn", "notes", "platform", "rating", "startedOn", "status"].sort()
    );
    expect(gamesToImport([bad], "backlog")).toEqual([
      { igdbId: 1, status: "backlog", rating: null, platformId: null, startedOn: null, finishedOn: null, notes: "" },
    ]);

    const [fixed] = await review(csv, {
      change: ([row]) => [{ ...row, edits: { status: "complete", rating: "8", notes: "short", finishedOn: "" } }],
    });
    expect(Object.keys(fixed.problems).sort()).toEqual(["addedAt", "platform", "startedOn"]);
    expect(fixed.values).toMatchObject({ status: "complete", rating: 8, notes: "short", finishedOn: null });
  });

  it("points out both dates when Finished is before Started, since either may be the wrong one", async () => {
    const csv = "Title,Started,Finished\nHalo,2025-02-02,2025-02-01";
    const [row] = await review(csv);
    expect(row.values).toMatchObject({ startedOn: null, finishedOn: null });
    expect(Object.keys(row.problems)).toEqual(["startedOn", "finishedOn"]);

    const [fixed] = await review(csv, { change: ([first]) => [{ ...first, edits: { startedOn: "2025-01-02" } }] });
    expect(fixed.values).toMatchObject({ startedOn: "2025-01-02", finishedOn: "2025-02-01" });
    expect(fixed.problems).toEqual({});
  });

  it("still says a title is repeated once its first row has a match, unless given another one", async () => {
    const pick = (...ids: number[]) => (rows: ImportRow[]) =>
      rows.map((row, i) => ({ ...row, match: CATALOG.find(({ igdbId }) => igdbId === ids[i]) ?? null }));
    const states = async (...ids: number[]) =>
      (await review("Title\nDoom\nDoom", { change: pick(...ids) })).map(({ state }) => state);
    expect(await states(3)).toEqual(["matched", "repeat"]);
    expect(await states(3, 3)).toEqual(["matched", "repeat"]);
    expect(await states(3, 4)).toEqual(["matched", "matched"]);
  });
});

describe("round trip", () => {
  const game: Game = {
    _id: "a",
    igdbId: 1,
    title: "Halo",
    coverUrl: null,
    rating: 0,
    notes: "",
    status: "complete",
    startedOn: "2026-01-02",
    finishedOn: "2026-02-03",
    releaseYear: 2020,
    genres: [],
    availablePlatforms: [PC, SWITCH],
    platformId: 130,
    addedAt: "2026-01-01T10:20:30.123Z",
    createdAt: "",
    updatedAt: "",
  };

  it.each([
    "", "=1+1", "'=1", "''", "'plain", "-", "\ttab", "\rreturn", ' "a", b\r\nc\n', "Ōkami 日本 🎮", " spaced ",
  ])("brings back a Game with Notes of %j exactly", async (notes) => {
    const [imported] = gamesToImport(await review(toCsv([{ ...game, notes }])), "backlog");
    expect(imported).toEqual({
      igdbId: 1,
      status: "complete",
      rating: 0,
      notes,
      startedOn: "2026-01-02",
      finishedOn: "2026-02-03",
      platformId: 130,
      addedAt: "2026-01-01T10:20:30.123Z",
    });
  });

  it("brings back empty values as empty, even a Platform there is only one of", async () => {
    const bare = { ...game, igdbId: 5, availablePlatforms: [PC], platformId: null, rating: null, startedOn: null, finishedOn: null };
    expect(gamesToImport(await review(toCsv([bare])), "backlog")).toMatchObject([
      { igdbId: 5, platformId: null, rating: null, startedOn: null, finishedOn: null },
    ]);
  });
});
