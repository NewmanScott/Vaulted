import { afterEach, expect, it, vi } from "vitest";
import { blockedStorage, fakeStorage } from "./fakeStorage.ts";

afterEach(() => vi.unstubAllGlobals());

/** The saved choices as a freshly loaded page has them. */
const loadPage = () => {
  vi.resetModules();
  return import("./savedChoices.ts");
};

it("remembers both choices across a reload", async () => {
  vi.stubGlobal("localStorage", fakeStorage());
  const { saveLayout, savePageSize } = await loadPage();
  saveLayout("list");
  savePageSize(50);

  const { savedLayout, savedPageSize } = await loadPage();
  expect(savedLayout()).toBe("list");
  expect(savedPageSize()).toBe(50);
});

it.each([
  [{}, "grid", 10],
  [{ vaulted_layout: "table", vaulted_page_size: "100" }, "grid", 100],
  [{ vaulted_layout: "list", vaulted_page_size: "12" }, "list", 10],
  [{ vaulted_layout: "list", vaulted_page_size: "48" }, "list", 10],
  [{ vaulted_layout: "list", vaulted_page_size: "96" }, "list", 10],
  [{ vaulted_layout: "", vaulted_page_size: "" }, "grid", 10],
  [{ vaulted_layout: "LIST", vaulted_page_size: "50px" }, "grid", 10],
])("falls back to the default for each choice on its own: %j", async (items, layout, pageSize) => {
  vi.stubGlobal("localStorage", fakeStorage(items));
  const { savedLayout, savedPageSize } = await loadPage();

  expect(savedLayout()).toBe(layout);
  expect(savedPageSize()).toBe(pageSize);
});

it("uses the defaults, and still takes changes, when storage is blocked", async () => {
  vi.stubGlobal("localStorage", blockedStorage());
  const { savedLayout, saveLayout, savedPageSize, savePageSize } = await loadPage();
  expect(savedLayout()).toBe("grid");
  expect(savedPageSize()).toBe(10);

  saveLayout("list");
  savePageSize(100);
  expect(savedLayout()).toBe("list");
  expect(savedPageSize()).toBe(100);
});
