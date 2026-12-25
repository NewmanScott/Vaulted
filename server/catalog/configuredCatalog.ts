import axios from "axios";
import { catalogAdapterFor, config } from "../../config/env.ts";
import type { Catalog } from "./catalog.ts";
import { createFakeCatalog } from "./fakeCatalog.ts";
import { createIgdbCatalog } from "./igdbCatalog.ts";

/** The Catalog selected by CATALOG_ADAPTER: IGDB unless the fake is asked for outside production. */
export function configuredCatalog(): Catalog {
  if (catalogAdapterFor(config.catalogAdapter, config.nodeEnv) === "fake") {
    return createFakeCatalog();
  }
  return createIgdbCatalog({
    clientId: config.igdbClientId,
    clientSecret: config.igdbClientSecret,
    post: (url, body, options) => axios.post(url, body, options),
  });
}
