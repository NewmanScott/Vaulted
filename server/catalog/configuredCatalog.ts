import axios from "axios";
import { config, selectedCatalogAdapter } from "../../config/env.ts";
import type { Catalog } from "./catalog.ts";
import { createFakeCatalog } from "./fakeCatalog.ts";
import { createIgdbCatalog } from "./igdbCatalog.ts";

/** The Catalog selected by CATALOG_ADAPTER: IGDB unless the fake is asked for outside production. */
export function configuredCatalog(): Catalog {
  if (selectedCatalogAdapter() === "fake") {
    return createFakeCatalog();
  }
  return createIgdbCatalog({
    clientId: config.igdbClientId,
    clientSecret: config.igdbClientSecret,
    // Without a timeout, a stalled request would hang its caller for good.
    post: (url, body, options) => axios.post(url, body, { ...options, timeout: 30_000 }),
  });
}
