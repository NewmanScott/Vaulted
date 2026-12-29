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
  savePageSize(48);

  const { savedLayout, savedPageSize } = await loadPage();
  expect(savedLayout()).toBe("list");
  expect(savedPageSize()).toBe(48);
});

it.each([
  [{}, "grid", 12],
  [{ vaulted_layout: "table", vaulted_page_size: "96" }, "grid", 96],
  [{ vaulted_layout: "list", vaulted_page_size: "50" }, "list", 12],
  [{ vaulted_layout: "", vaulted_page_size: "" }, "grid", 12],
  [{ vaulted_layout: "LIST", vaulted_page_size: "48px" }, "grid", 12],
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
  expect(savedPageSize()).toBe(12);

  saveLayout("list");
  savePageSize(96);
  expect(savedLayout()).toBe("list");
  expect(savedPageSize()).toBe(96);
});
