# Deployment

Vaulted runs as one Node.js process that serves both the API and the built frontend. To run the production build anywhere:

```bash
npm run build
npm start
```

In production the server refuses to start without `MONGODB_URI`, `JWT_SECRET`, `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`, or with `CATALOG_ADAPTER=fake`.

## Deploy on Render

1. Push this repo to GitHub.
2. Create a [MongoDB Atlas](https://www.mongodb.com/atlas) cluster and copy the `mongodb+srv://...` connection string.
3. In [Render](https://render.com) → **New → Blueprint** → connect the repo (uses [`render.yaml`](../render.yaml)),  
   **or** **New → Web Service** with:
   - **Build command:** `npm install --include=dev && npm run build`
   - **Start command:** `npm start`
   - **Health check path:** `/api/health`
4. Set these environment variables in the Render dashboard:

| Variable | Required | Notes |
|----------|----------|--------|
| `MONGODB_URI` | Yes | Atlas connection string |
| `IGDB_CLIENT_ID` | Yes | Twitch developer console |
| `IGDB_CLIENT_SECRET` | Yes | Twitch developer console |
| `JWT_SECRET` | Yes | Auto-generated if using Blueprint; otherwise use a long random string |
| `MONGODB_DB_NAME` | No | Defaults to the database in `MONGODB_URI`, or `vaulted` |
| `MONGODB_COLLECTION` | No | Defaults to `games` |

## Limits on logins and new accounts

Failed logins and new accounts are limited by the visitor's address, and failed logins by username too: once a username has had too many, each address gets one try at a time. On Render (which sets `RENDER=true`) that is Cloudflare's `CF-Connecting-IP` header; anywhere else it is the address that connects, so behind another proxy every visitor would share one limit. The counts are in memory, so they start over when the server restarts.

## Fill in Genres and available platforms for older Games

Games added before Vaulted kept Genres and available platforms have neither, so their players can't choose a Platform. This command looks those Games up in IGDB and saves both lists, for every player:

```bash
npm run backfill -- --dry-run   # reports the counts, writes nothing
npm run backfill
```

It uses the same environment variables as the server, so check which database `MONGODB_URI` points to first. It never runs at server startup, and it won't start without a database or IGDB credentials. Leave `CATALOG_ADAPTER` empty: with `fake` it would look Games up in the made-up test titles instead of IGDB.

Nothing else on a Game changes, including a Platform the player has chosen. It ends with how many Games were updated, skipped (already filled in) and not found in IGDB.

If a batch fails, the command says why, keeps what it has saved and exits with code 1. Run it again to continue: it only looks up Games that are still missing the lists.
