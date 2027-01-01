# API reference

Every route except register, login and the health check requires a valid `Authorization: Bearer <token>` header. `:id` is a Game's own id, not its IGDB id; `:igdbId` is a title's IGDB id.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/register` | Create account |
| `POST` | `/api/auth/login` | Sign in, receive JWT |
| `GET` | `/api/auth/me` | Current user and profile fields |
| `POST` | `/api/auth/password` | Change password, end every other session, receive a new JWT |
| `POST` | `/api/auth/delete` | Delete the account and all its Games, given the password |
| `PATCH` | `/api/auth/profile` | Update the profile (name, email, date of birth) |
| `POST` | `/api/igdb/search` | Search IGDB by title |
| `POST` | `/api/igdb/lookup` | Find titles by IGDB id, up to 500 at a time |
| `GET` | `/api/igdb/titles/:igdbId` | One title with its Developers, its Publishers, its Summary, which is `null` when IGDB has none, the URLs of up to six `screenshots`, in IGDB's order, and its `releaseDate`: a day (`2015-05-19`), month (`2015-05`) or quarter (`2015-Q2`), or `null` when IGDB knows only the `releaseYear` or nothing; 404 if IGDB doesn't have it, 502 if IGDB can't be reached |
| `GET` | `/api/igdb/titles/:igdbId/similar` | Up to six titles IGDB lists as similar, each with its `igdbId`, `title` and `coverUrl`, best rated on IGDB first and unrated ones last; empty if there are none, 404 for an id that can't be a title's, 502 if IGDB can't be reached |
| `GET` | `/api/games/stats` | Stats for the signed-in user: total Games, Completion rate, average Rating, highest- and lowest-rated Game, Games finished this year, counts by Status, Rating and release decade, counts and average Ratings by Platform and Genre, Games added and finished in each of the last 12 months, and up to three Backlog Games waiting longest. `?timeZone=Europe/Paris` says where the months begin, UTC without it, and `?exclude=` takes comma-separated Game ids to leave out of those waiting longest |
| `GET` | `/api/games/year-in-review` | Complete Games summed up by the year they were Finished, for the signed-in user: how many, by month, up to five of the highest-rated, the average days to finish, and the fastest and slowest |
| `GET` | `/api/games/suggestion` | Suggestion: one Backlog Game to play next, at random or by longest wait |
| `POST` | `/api/games/recommendations` | Recommendations: three Catalog titles to add, based on the signed-in user's Ratings and Genres |
| `GET` | `/api/games/filter-choices` | Platforms and Genres in use in the signed-in user's Collection |
| `GET` | `/api/games/statuses` | The Status of each title already in the Collection, out of up to 100 IGDB ids in `?igdbIds=1,2,3` |
| `GET` | `/api/games/title/:igdbId` | The signed-in user's Game for that title, or `null` |
| `GET` | `/api/games/title/:igdbId/totals` | Title totals across all players: how many have it at each Status, how many Ratings, and their average, which is `null` below 3 Ratings |
| `GET` | `/api/games/all` | Every Game in the signed-in user's Collection, for an export |
| `GET` | `/api/games` | List Games (search, sort, filter, paginate) |
| `POST` | `/api/games` | Add a Game to the Collection |
| `POST` | `/api/games/import` | Add up to 500 Games at once, skipping those already in the Collection |
| `PATCH` | `/api/games/:id` | Update Rating, Notes, Status, Platform, Started and Finished |
| `DELETE` | `/api/games/:id` | Remove a Game |
| `GET` | `/api/health` | Server + DB health check |
