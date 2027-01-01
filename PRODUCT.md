# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner and other real players who want to keep track of the games they play. Each person has an account and keeps their own Collection. They come back to it to add a game they just started, mark one Complete or Dropped, give it a Rating, or check what is waiting in their Backlog.

The project also serves as a portfolio piece, but that does not steer design decisions. Design for the players.

## Product Purpose

Vaulted is a personal game tracker. Each user keeps their own record of the games they are playing, have finished, plan to play, or gave up on. Success means a player can find a game in the Catalog, add it, and keep its Status, Rating and Notes up to date without effort, and can see their Collection summed up in Stats.

## Positioning

Open decision: what sets Vaulted apart from Backloggd, HowLongToBeat, Grouvee and similar trackers has not been decided. Do not claim a differentiator until one is confirmed.

## Operating Context

- Players use it on desktop and on phones, often in short visits right after starting or finishing a game.
- Games come from the Catalog (currently IGDB): title, cover art, release date, Summary, Developer, Publisher, Genres, available platforms, Screenshots and Similar titles. Players search it when adding a Game.
- Each user's data is private to their account (JWT sessions, per-user Collections). The one thing shared across players is Title totals: counts and an average, never who.

## Capabilities and Constraints

- **Auth:** register, log in, restore session, log out.
- **Profile:** name, email and date of birth per user, and changing the password, which signs out every other session. A player can delete their account and its whole Collection for good, by entering their password.
- **Collection:** add Games from Catalog search, edit Status, Rating, Platform, Started and Finished dates and Notes, remove Games. A Game can appear only once per Collection.
- **Title page:** each Catalog title has a page at its own URL, opened from a cover in the Collection, a result in Add Game or a Similar title. It shows the cover, the day it was first released, Summary, Developer, Publisher, available platforms, Genres and up to six Screenshots, leaving out what the Catalog doesn't have. When the Catalog knows only the month, quarter or year of the release, it shows that. Each Screenshot opens larger, with the previous and next one a button or an arrow key away. Below the Screenshots come up to six Similar titles, the best rated in the Catalog first, each a cover and name linking to its own Title page; they load after the rest, and their Catalog rating is not shown. The page shows every player the same information, never their own Status or Rating; the only action is adding a title that isn't in the Collection. A Game is edited from its card there. It needs a login. If the Catalog can't be reached, a Game's page shows what the Collection keeps of it.
- **Title totals:** on a Title page, how many players have the title at each Status, the number of Ratings and their average out of 10. The average stays hidden, and is not sent, until 3 players have rated the title, since fewer would reveal a player's own Rating.
- **Organization:** filter by Status (Playing, Complete, Backlog, Dropped), Platform and Genre, sort by date added, Rating or title, search the Collection, paginate, switch between grid and list views. Search, filters, sort and page live in the URL, so refresh, Back and Forward keep the player's place. The browser remembers the layout and page size, even after logging out.
- **Stats:** a page at its own URL, opened from the header; total Games, average Rating, Completion rate (Complete out of Complete and Dropped), Games finished this year, where the player is, counts by Status, counts and Rating averages by Platform and by Genre, how many Games were released in each decade, how many Games have each Rating once 5 are rated, highest- and lowest-rated Game, and under "Your Backlog" the Games added and finished in each of the last 12 months, where the player is, and the three Backlog Games added the longest ago, each with its cover and how long it has waited. It needs a login. Going back returns to the Collection as the player left it.
- **Year in review:** the "Your year" section of the Stats page; for the year the player picks, the most recent first, the Complete Games finished in it, by month, with the highest-rated, the average days from Started to Finished, and the fastest and slowest Game, each linked to its Title page.
- **Suggestion:** opened from the Backlog filter; one Backlog Game to play next, at random or by longest wait, which the player can start or swap for another.
- **Recommendation:** opened from the header; three Catalog titles outside the Collection that fit the player's Ratings and Genres, each with the reason it was picked. The player can add them to the Backlog or ask for others. Until they rate a Game highly, the titles are only highly rated ones, and the dialog says so.
- **Export:** from the user menu, and offered before deleting an account; every Game in the Collection as a CSV or JSON file, whatever filters are active.
- **Import:** from the user menu; Games from a CSV file, an export or any file with a Title column. Rows are matched to the Catalog and reviewed before anything is saved. Games already in the Collection are skipped and never changed.
- **Terminology** (see `GLOSSARY.md`): Collection, Game, Catalog, Title page, Status, Rating, Platform, Genre, Developer, Publisher, Summary, Screenshot, Similar title, Started, Finished, Notes, Suggestion, Recommendation, Stats, Completion rate, Title totals, Year in review. Rating is a whole number from 0 to 10, or Not rated. Notes are up to 500 characters. A Game added without a Status is Playing. The Status filter tabs read All Games, Playing, Complete, Backlog, Dropped. Avoid "library", "vault", "item", "score", "stars", "review" (except in the name Year in review) in UI copy.
- **Stack:** React 19, TypeScript, Tailwind CSS v4, Motion, Lucide icons, on an Express + MongoDB backend.

## Brand Commitments

The product is currently called Vaulted, but the name is not fixed and may change. UI copy does not need to lean on "vault" wording; describe things in the domain terms instead.

## Evidence on Hand

- Real cover art and game data come from the Catalog. A fake Catalog adapter (`CATALOG_ADAPTER=fake`) serves fixed fixtures for development and tests.
- No testimonials, user numbers or press exist. Do not invent any.

## Product Principles

1. **The player's own record.** The Collection belongs to one person; the UI serves their tracking, not an audience.
2. **Use the domain words.** Labels and copy follow `GLOSSARY.md` so the product speaks one language.
3. **Quick updates** (inferred, not yet confirmed). Changing a Game's Status, Rating or Notes should take a moment, on any screen size.
4. **Cover art identifies each Game** (inferred, not yet confirmed). Show it where it helps people recognize a Game at a glance.

## Accessibility & Inclusion

- Meet WCAG 2.2 AA: text and UI contrast, full keyboard operation, visible focus, screen-reader labels.
- Every surface must work on phones from 375px wide.
