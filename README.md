# Vaulted

[![CI](https://github.com/NewmanScott/Vaulted/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NewmanScott/Vaulted/actions/workflows/ci.yml)

A personal game tracker: keep your own record of the games you're playing, have finished, plan to play, or gave up on.

**Try it: [vaulted-52bu.onrender.com](https://vaulted-52bu.onrender.com/)**

![A Collection in Vaulted: a grid of large game covers, five to a row, each with its title, Status and colored Rating, under a row of Status tabs and filters](docs/screenshots/collection.jpg)

## Features

- **Collection**: search the Catalog (currently [IGDB](https://www.igdb.com/)) for a game and add it, then keep its Status (Playing, Complete, Backlog or Dropped), Rating from 0 to 10, Platform, Started and Finished dates, and Notes. Change Status and Rating straight from the grid.
- **Title pages**: open any cover, or a search result, for a page with its release date, Summary, Developer, Publisher, available platforms, Genres and Screenshots, how many players have it at each Status with their average Rating, and Similar titles to open next. Each has its own URL to share or come back to.
- **Find your place**: filter by Status, Platform and Genre, search, sort, and switch between grid and list. Search, filters, sort and page live in the URL, so refresh, Back and Forward work; the browser remembers the layout and page size.
- **Stats and Year in review**: one page with your Completion rate, counts by Status, counts and average Ratings by Platform and Genre, the decades your Games come from, how your Ratings are spread, what you finished each year, month by month and how long it took, whether you finish Games as fast as you add them, and which have waited longest in your Backlog.
- **Suggestions and Recommendations**: pick something to start from your Backlog, or get three new titles that fit your taste, each with the reason it was picked.
- **Import and export**: take the whole Collection out as CSV or JSON, or bring Games in from a CSV file.
- **Private accounts**: each player sees only their own Collection. Title pages count Games across players, but never say whose, and hold the average Rating back until three players have rated. You can delete your account and everything in it.

| Edit a Game | Stats | On a phone |
|---|---|---|
| <img src="docs/screenshots/edit-game.jpg" width="340" alt="The Edit dialog for Elden Ring, with its cover beside the Rating scale, Status buttons, Started and Finished dates, Platform, Genres and Notes"> | <img src="docs/screenshots/stats.jpg" width="240" alt="The Stats page in three columns: 34 Games and a bar split by Status above the Completion rate and release decades, then graphs of Ratings, Platforms and Genres, then the covers of the three Games waiting longest, the Games finished in 2026 by month, and Games added and finished by month"> | <img src="docs/screenshots/phone.jpg" width="150" alt="The Collection on a phone: covers two to a row, with the search box and Status tabs above them"> |

## Engineering

React 19 and Tailwind CSS v4 on the front, Express and MongoDB (Mongoose) behind it, TypeScript throughout. One process serves both.

### How Recommendations are chosen

The logic is in [`server/recommendation/`](server/recommendation/recommendation.ts), and works in three steps:

1. **Work out the player's taste.** Each Genre is weighed by how far its Games' Ratings sit from that player's own average, so an 8 from someone who gives everything a 9 isn't a compliment. The weights are damped, so one lucky 10 can't decide a Genre. With fewer than five rated Games there is no average worth comparing with, so only the ones rated 7 or more count.
2. **Gather and score candidates.** They are highly rated Catalog titles in the liked Genres, plus titles the Catalog lists as similar to the player's highest-rated Games. The score is 50% Genre fit, 30% Catalog rating (pulled toward average when few people rated it) and 20% similarity to one of those Games. Games already in the Collection are left out.
3. **Draw three from the best 30**, weighted by score, so the best match is likely but not certain. Asking for others leaves out the titles already shown.

Each title says why it is there, such as "Because you rated Hades 9". Until a player likes something, the Recommendations are simply highly rated titles, and the dialog says so.

### An Import you review first

A CSV file is untrusted and often messy, so nothing is saved until the player has seen every row. Rows with an IGDB id are looked up in batches; the rest are searched by title, and only a single exact match is accepted without asking. The review then shows what matched, what needs a choice, what is repeated or already in the Collection, and which values are invalid, to fix in place.

On saving, the server checks every value again and takes titles, covers and Genres from IGDB, never from the request. A bad row fails alone, and a Game already in the Collection is never changed. The matching and review rules are plain functions in [`src/lib/collectionImport.ts`](src/lib/collectionImport.ts), tested without a browser.

### Tests without IGDB credentials

The server reaches IGDB through one small interface, the [Catalog](server/catalog/catalog.ts), which has two implementations: IGDB, and a fake that serves fixed titles. The end-to-end suite runs the real app on the fake, so tests are repeatable and CI needs no secrets, even for pull requests from forks. The fake is refused in production.

Database code isn't mocked: its tests run against an in-memory MongoDB, so the Stats queries are tested for real ([why](docs/adr/0001-collection-uses-mongoose-directly.md)).

## Run it locally

You need [Node.js](https://nodejs.org/) 22 (22.12 or later) or 24, and MongoDB, either [installed locally](https://www.mongodb.com/docs/manual/installation/) or on [Atlas](https://www.mongodb.com/atlas).

```bash
git clone https://github.com/NewmanScott/Vaulted.git
cd Vaulted
npm install
cp .env.example .env
```

Fill in `.env`. This is enough to look around with a few made-up titles and no IGDB account:

```bash
MONGODB_URI=mongodb://localhost:27017/vaulted
CATALOG_ADAPTER=fake
```

Then start it and open [localhost:3000](http://localhost:3000):

```bash
npm run dev
```

To search real games, leave `CATALOG_ADAPTER` empty and add IGDB credentials from the [Twitch Developer Console](https://dev.twitch.tv/console).

| Variable | Description |
|----------|-------------|
| `MONGODB_URI` | Local MongoDB or Atlas connection string |
| `MONGODB_DB_NAME` | Database name. Defaults to the one in `MONGODB_URI`, or `vaulted` |
| `MONGODB_COLLECTION` | MongoDB collection that holds the Games (default: `games`) |
| `JWT_SECRET` | Session signing secret (required in production) |
| `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` | From the Twitch Developer Console |
| `CATALOG_ADAPTER` | `igdb` (default) or `fake` |

### Tests

```bash
npm run lint                      # type-check
npm test                          # unit and API tests (Vitest)
npx playwright install chromium   # once, before the first end-to-end run
npm run test:e2e                  # end-to-end tests (Playwright)
```

- **Unit and API tests** sit next to the code they cover. They need no setup: the MongoDB binary they run in memory is downloaded for you.
- **End-to-end tests** in `e2e/` drive the app in Chromium. They need `MONGODB_URI` set, and add test accounts to that database. Playwright starts the dev server with the fake Catalog; if one is already running on port 3000 it is reused, so start that one with `CATALOG_ADAPTER=fake` too.

CI runs all of it, and the production build, on every pull request and push to `main`.

## Project structure

```text
├── server.ts             # Entry point: connects to MongoDB, serves the API and the frontend
├── server/
│   ├── app.ts            # Assembles the API from the modules below
│   ├── auth/             # Accounts, sessions and login limits
│   ├── catalog/          # Game titles: the IGDB and fake implementations
│   ├── collection/       # Games, Stats, Year in review, Suggestions, saving an Import
│   └── recommendation/   # Taste and Recommendations
├── src/
│   ├── App.tsx           # App state and data loading
│   ├── components/       # Stats and Title pages, dialogs, cover grid, header and filters
│   ├── lib/              # API client, URL state, CSV import and export
│   └── types.ts          # Types shared by the server and the frontend
├── config/               # Environment variables and their checks
├── e2e/                  # Playwright tests
├── docs/                 # API reference, deployment, decisions, screenshots
└── backfill.ts           # One-off command that fills in data on older Games
```

## More

- [API reference](docs/api.md)
- [Deployment](docs/deployment.md): Render, login limits, and the [backfill command](docs/deployment.md#fill-in-genres-and-available-platforms-for-older-games)
- [Glossary](GLOSSARY.md): what Collection, Game, Status and the rest mean here
- [Design system](DESIGN.md)

## License

[MIT](LICENSE). Game titles and covers come from IGDB and belong to their owners.
