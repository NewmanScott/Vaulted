# Vaulted

A full-stack game collection app for searching IGDB, tracking what you're playing, and managing your personal library — with auth, per-user data, and a polished responsive UI.

Built as a portfolio project to demonstrate end-to-end product development: API design, database modeling, third-party integrations, frontend UX, and automated testing.

---

## Highlights

- **Full-stack TypeScript** — React 19 frontend and Express backend in one codebase, shared types, strict linting
- **Secure user accounts** — bcrypt password hashing, JWT sessions, protected API routes, limits on repeated logins and sign-ups, per-user game collections
- **Real IGDB integration** — OAuth client-credentials flow against Twitch/IGDB to search and import games with optimized cover art
- **Production-minded architecture** — unified dev server (Express + Vite middleware), esbuild bundle for deployment, environment-based config
- **Tested critical flows** — Playwright E2E coverage for auth, games, profile, stats, and status filtering
- **Responsive UI** — grid/list views, status tabs, sorting, pagination, modals, and mobile-friendly layout from 375px up

---

## Feature Overview

| Area | What it does |
|------|----------------|
| **Auth** | Register, login, session restore, logout, change password, delete account |
| **Profile** | Save name, email, date of birth per user |
| **Collection** | Add games from IGDB search, edit rating/notes/status and started/finished dates, remove games |
| **Stats** | Collection summary with status, platform and genre breakdowns, averages, top/bottom rated |
| **Year in review** | Games finished in a year: monthly counts, highest-rated, average days to finish |
| **Suggestion** | One Backlog game to play next, at random or by longest wait |
| **Recommendation** | Three IGDB titles outside the collection that fit the player's ratings and genres, each with a reason |
| **Export** | Whole collection as a CSV or JSON file, from the user menu |
| **Import** | Games from a CSV file, matched to IGDB and reviewed row by row before anything is saved |
| **Organization** | Filter by Playing / Completed / Backlog / Dropped, Platform and Genre, sort by date/rating/title, paginate results |
| **Search** | Debounced local collection search + IGDB lookup in add flow |
| **URL** | Search, filters, sort and page live in the URL, so refresh, Back and Forward work |
| **Saved choices** | Layout and games per page are remembered in the browser |
| **UX** | Grid and list layouts, inline notes, 0–10 rating scale, cover art with high-res IGDB URLs |

---

## Architecture

```mermaid
flowchart LR
  subgraph client [React Client]
    UI[Components + Modals]
    API[Axios + JWT Interceptor]
  end

  subgraph server [Express Server]
    Auth[JWT Middleware]
    Routes[REST API]
    IGDB[IGDB Proxy]
  end

  subgraph data [Data Layer]
    Mongo[(MongoDB)]
    IGDBAPI[IGDB API]
  end

  UI --> API
  API --> Auth
  Auth --> Routes
  Routes --> Mongo
  IGDB --> IGDBAPI
```

**Request flow:** the React app stores a JWT in `localStorage` (or in memory when the browser blocks it), attaches it to API calls via an Axios interceptor, and the Express server validates it before any user-scoped operation. Games are stored with a compound unique index on `(userId, igdbId)` to prevent duplicates per account.

---

## Tech Stack

| Layer | Technologies |
|-------|----------------|
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Motion, Lucide, Axios |
| **Backend** | Node.js, Express, Mongoose, bcryptjs, jsonwebtoken |
| **Database** | MongoDB (local or Atlas) |
| **Integrations** | IGDB via Twitch OAuth2 client credentials |
| **Tooling** | Vite 6, tsx, esbuild, Playwright, TypeScript strict check |

---

## API

All game and profile routes require a valid `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/register` | Create account |
| `POST` | `/api/auth/login` | Sign in, receive JWT |
| `GET` | `/api/auth/me` | Current user and profile fields |
| `POST` | `/api/auth/password` | Change password, end every other session, receive a new JWT |
| `POST` | `/api/auth/delete` | Delete the account and all its games, given the password |
| `PATCH` | `/api/auth/profile` | Update profile (name, email, date of birth) |
| `POST` | `/api/igdb/search` | Search IGDB by title |
| `POST` | `/api/igdb/lookup` | Find titles by IGDB id, up to 500 at a time |
| `GET` | `/api/games/stats` | Collection statistics for the signed-in user |
| `GET` | `/api/games/year-in-review` | Finished games summed up by year for the signed-in user |
| `GET` | `/api/games/suggestion` | One Backlog game to play next, at random or by longest wait |
| `POST` | `/api/games/recommendations` | Three IGDB titles to add, based on the signed-in user's ratings and genres |
| `GET` | `/api/games/filter-choices` | Platforms and Genres in use in the signed-in user's collection |
| `GET` | `/api/games/all` | Every game in the signed-in user's collection, for an export |
| `GET` | `/api/games` | List games (search, sort, filter, paginate) |
| `POST` | `/api/games` | Add game to collection |
| `POST` | `/api/games/import` | Add up to 500 games at once, skipping those already in the collection |
| `PATCH` | `/api/games/:id` | Update rating, notes, status, platform, started and finished dates |
| `DELETE` | `/api/games/:id` | Remove game |
| `GET` | `/api/health` | Server + DB health check |

---

## Getting Started

### Prerequisites

- Node.js 18+
- MongoDB (local or [Atlas](https://www.mongodb.com/atlas))
- IGDB credentials from the [Twitch Developer Console](https://dev.twitch.tv/console)

### Setup

```bash
git clone <your-repo-url>
cd Vaulted
npm install
```

### Environment

Copy the example file and add your credentials:

```bash
cp .env.example .env
```

| Variable | Description |
|----------|-------------|
| `MONGODB_URI` | Local MongoDB or Atlas connection string |
| `MONGODB_DB_NAME` | Database name (default: `vaulted`) |
| `JWT_SECRET` | Session signing secret (required in production) |
| `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` | From the [Twitch Developer Console](https://dev.twitch.tv/console) |
| `CATALOG_ADAPTER` | `igdb` (default) or `fake`, which serves fixed fixtures with no IGDB credentials. The fake is refused in production |

For deployment, set the same variables in your host's dashboard (Render, etc.) — do not commit `.env`.

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production

```bash
npm run build
npm start
```

Builds the static frontend and bundled server. On Render, env vars replace a local `.env` file.

### Deploy on Render

1. Push this repo to GitHub.
2. Create a [MongoDB Atlas](https://www.mongodb.com/atlas) cluster and copy the `mongodb+srv://...` connection string.
3. In [Render](https://render.com) → **New → Blueprint** → connect the repo (uses [`render.yaml`](render.yaml)),  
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
| `MONGODB_DB_NAME` | No | Defaults to `vaulted` |
| `MONGODB_COLLECTION` | No | Defaults to `games` |

Add your live URL to the top of this README when ready.

Failed logins and new accounts are limited by the visitor's address, and failed logins by username too: once a username has had too many, each address gets one try at a time. On Render (which sets `RENDER=true`) that is Cloudflare's `CF-Connecting-IP` header; anywhere else it is the address that connects, so behind another proxy every visitor would share one limit. The counts are in memory, so they start over when the server restarts.

### Fill in genres and available platforms for older games

Games added before Vaulted saved genres and available platforms have neither, so their players can't choose a platform. This command looks those games up in IGDB and saves both lists, for every player:

```bash
npm run backfill -- --dry-run   # reports the counts, writes nothing
npm run backfill
```

It uses the same environment variables as the server, so check which database `MONGODB_URI` points to first. It never runs at server startup, and it won't start without a database or IGDB credentials.

Nothing else on a game changes, including a platform the player has chosen. It ends with how many games were updated, skipped (already filled in) and not found in IGDB.

If a batch fails, the command says why, keeps what it has saved and exits with code 1. Run it again to continue: it only looks up games that are still missing the lists.

### Tests

```bash
npm run lint
npm test
npm run test:e2e
```

The end-to-end suite starts the dev server with `CATALOG_ADAPTER=fake`, so it needs MongoDB but no IGDB credentials. If a dev server is already running on port 3000, Playwright reuses it, so start that one with `CATALOG_ADAPTER=fake` too.

CI (`.github/workflows/ci.yml`) runs all three on every pull request and push to `main`, in parallel jobs, with no repository secrets. The end-to-end job uses a MongoDB service container and uploads the Playwright report when it fails.

---

## Project Structure

```text
Vaulted/
├── config/
│   └── env.ts            # Dev/prod env loading and validation
├── e2e/                  # Playwright specs (auth, games, profile, stats)
├── src/
│   ├── components/       # UI: Header, GameGrid, modals, navigation
│   ├── lib/              # API client, auth, ratings, cover URLs
│   ├── App.tsx           # App state and data fetching
│   └── types.ts          # Shared TypeScript interfaces
├── backfill.ts           # Command that fills in genres and available platforms for older games
├── server.ts             # Express app, Mongoose models, REST + IGDB routes
├── render.yaml           # Render Blueprint (one-click deploy)
├── playwright.config.ts
└── package.json
```

---

## What This Demonstrates

- Designing RESTful APIs with validation, auth middleware, and meaningful error responses
- Modeling relational-style constraints in MongoDB (user scoping, unique indexes)
- Integrating third-party APIs with token caching and server-side proxying
- Building accessible, responsive UI with reusable components and consistent patterns
- Writing maintainable TypeScript across client and server
- Verifying user-facing flows with end-to-end tests, not just unit mocks
