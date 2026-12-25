import axios from "axios";
import { Router } from "express";
import { config } from "../../config/env.ts";
import { getHighResCoverUrl } from "../../src/lib/coverUrl.ts";
import { requireAuth, serverError } from "../http.ts";

function escapeIgdbSearch(query: string): string {
  return query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function toCoverUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return getHighResCoverUrl(value);
}

let igdbToken: string | null = null;
let tokenExpiry: number = 0;

async function getIGDBToken() {
  const now = Date.now();
  if (igdbToken && now < tokenExpiry) {
    return igdbToken;
  }

  const clientId = config.igdbClientId;
  const clientSecret = config.igdbClientSecret;

  if (!clientId || !clientSecret) {
    throw new Error("IGDB credentials missing");
  }

  const response = await axios.post(
    `https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`
  );

  igdbToken = response.data.access_token;
  tokenExpiry = now + (response.data.expires_in * 1000) - 60000;
  return igdbToken;
}

export function catalogRoutes(): Router {
  const router = Router();

  router.post("/search", requireAuth, async (req, res) => {
    try {
      const { query } = req.body;
      if (typeof query !== "string" || !query.trim()) {
        return res.status(400).json({ error: "Search query is required" });
      }

      const token = await getIGDBToken();
      const clientId = config.igdbClientId;
      const safeQuery = escapeIgdbSearch(query.trim());

      const response = await axios.post(
        "https://api.igdb.com/v4/games",
        `search "${safeQuery}"; fields name, cover.url, first_release_date; limit 10;`,
        {
          headers: {
            "Client-ID": clientId,
            "Authorization": `Bearer ${token}`,
          },
        }
      );

      const games = response.data.map((g: any) => ({
        igdbId: g.id,
        title: g.name,
        coverUrl: g.cover?.url ? toCoverUrl(`https:${g.cover.url}`) : null,
        releaseYear: g.first_release_date ? new Date(g.first_release_date * 1000).getFullYear() : null,
      }));

      res.json(games);
    } catch (error: unknown) {
      console.error("IGDB Search Error:", error);
      res.status(500).json({ error: serverError(error) });
    }
  });

  return router;
}
