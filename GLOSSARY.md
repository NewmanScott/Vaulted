# Vaulted

A personal game tracker: each user keeps their own record of the games they're playing, have finished, plan to play, or gave up on.

## Language

**Collection**:
The set of Games one user has added. Every Game belongs to exactly one user's Collection.
_Avoid_: Library, vault, list

**Game**:
An entry in a Collection: a title from the Catalog with its Genres and available platforms, plus the user's own Status, Rating, Platform, Started and Finished dates and Notes for it.
_Avoid_: Item, entry, record

**Catalog**:
The external source of game titles, cover art, release dates, Summaries, Developers, Publishers, Genres, available platforms, Screenshots and Similar titles that users search when adding a Game. Currently IGDB.
_Avoid_: IGDB (when meaning the role, not the provider), database

**Title page**:
The page of one title in the Catalog, whether or not it is in the Collection: its cover, release date, Summary, Developer, Publisher, available platforms, Genres, Screenshots, Title totals and Similar titles. It says the same to every user, with a way to add the title if they don't have it.
_Avoid_: Game page (a title may not be a Game yet), details, profile

**Status**:
Where a Game stands for its user: Playing, Complete, Backlog or Dropped. Every Game has exactly one; a Game added without a choice is Playing.
_Avoid_: State, progress, "Completed" (the filter label, not the Status)

**Rating**:
The user's score for a Game, a whole number from 0 to 10, or Not rated.
_Avoid_: Score, stars, review

**Started**:
The day the user began playing a Game, a calendar day in their own time zone, or empty when not known. Becoming Playing sets it to today if it is empty.
_Avoid_: Start date, begun, "Added" (when the Game joined the Collection)

**Finished**:
The day the user completed a Game, a calendar day in their own time zone, or empty when not known. Becoming Complete sets it to today and leaving Complete clears it; a Game added straight to Complete has none until the user fills it in.
_Avoid_: End date, completion date, "Completed" (the filter label)

**Platform**:
The one platform the user plays a Game on, picked from its available platforms (those the Catalog lists the title as released on), or empty. A Game added with exactly one available platform gets it as its Platform.
_Avoid_: Console, system, "Platforms" (say available platforms for the Catalog's list)

**Genre**:
A kind of game the Catalog files a title under, such as Adventure. A Game keeps the Genres its title had when it was added, or when they were filled in later for a Game added before Vaulted kept them; the user can't change them.
_Avoid_: Category, type

**Developer**:
A company the Catalog lists as having made a title; a title can have several, and one can be its Publisher too. It shows on the Title page only: a Game doesn't keep it.
_Avoid_: Studio, maker, company

**Publisher**:
A company the Catalog lists as having published a title; a title can have several. It shows on the Title page only: a Game doesn't keep it.
_Avoid_: Studio, company

**Summary**:
The Catalog's own short text saying what a title is. It shows on the Title page only: a Game doesn't keep it, and search results don't carry it.
_Avoid_: Description, synopsis, Notes (the user's own text)

**Screenshot**:
A picture of a title being played, from the Catalog. Up to six show on the Title page only: a Game doesn't keep them, and search results don't carry them.
_Avoid_: Image, artwork, cover (the title's box art)

**Similar title**:
A title the Catalog lists as similar to another. Up to six show on the other's Title page, the same for every user, whether or not they are in the Collection.
_Avoid_: Related title, Recommendation (picked for one player, from outside their Collection)

**Notes**:
Free text the user keeps on a Game, up to 500 characters.
_Avoid_: Description, review, comments

**Suggestion**:
One Game already in the Backlog, offered to the player to start next, picked at random or by longest wait: the earliest added first, since Vaulted doesn't record when a Game entered the Backlog.
_Avoid_: Recommendation (a title not in the Collection yet), pick

**Recommendation**:
A Catalog title outside the Collection, offered to the player to add, with the reason it was picked. It is based on the player's Ratings and the Genres of the Games they rated, or only on how highly the Catalog rates it when they like nothing yet.
_Avoid_: Suggestion (a Game already in the Backlog), pick, discovery

**Stats**:
A summary of one Collection, on its own page: counts by Status, Completion rate, Games finished this year, counts and Rating averages by Platform and by Genre, Rating average, how many Games have each Rating, how many were released in each decade, highest- and lowest-rated Game, Games added and finished in each of the last 12 months, and the three Backlog Games added the longest ago.
_Avoid_: Analytics, dashboard

**Completion rate**:
The share of the Games a user is done with that they completed: Complete out of Complete and Dropped together, as a whole percentage. There is none while no Game is Complete or Dropped.
_Avoid_: Completion percentage, progress, share of all Games (Playing and Backlog don't count)

**Title totals**:
What all players have made of one title in the Catalog, on its Title page under "All players": how many have it at each Status, how many Ratings it has, and the average Rating once at least 3 players have rated it. Totals only, never who.
_Avoid_: Stats (one Collection), community, Catalog rating (IGDB's own)

**Year in review**:
A summary of the Complete Games whose Finished date falls in one year: how many, how many per month, the highest-rated, the average days from Started to Finished, and the fastest and slowest Game by those days. A Finished date on a Game with any other Status is ignored. Shown on the Stats page as "Your year".
_Avoid_: Wrapped, recap, annual report
