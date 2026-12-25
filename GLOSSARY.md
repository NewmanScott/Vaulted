# Vaulted

A personal game tracker: each user keeps their own record of the games they're playing, have finished, plan to play, or gave up on.

## Language

**Collection**:
The set of Games one user has added. Every Game belongs to exactly one user's Collection.
_Avoid_: Library, vault, list

**Game**:
An entry in a Collection: a title from the Catalog plus the user's own Status, Rating and Notes for it.
_Avoid_: Item, entry, record

**Catalog**:
The external source of game titles, cover art and release years that users search when adding a Game. Currently IGDB.
_Avoid_: IGDB (when meaning the role, not the provider), database

**Status**:
Where a Game stands for its user: Playing, Complete, Backlog or Dropped. Every Game has exactly one; a Game added without a choice is Playing.
_Avoid_: State, progress, "Completed" (the filter label, not the Status)

**Rating**:
The user's score for a Game, a whole number from 0 to 10, or Not rated.
_Avoid_: Score, stars, review

**Notes**:
Free text the user keeps on a Game, up to 500 characters.
_Avoid_: Description, review, comments

**Stats**:
A summary of one Collection: counts by Status, Rating average, highest- and lowest-rated Game, and how many Games have Notes.
_Avoid_: Analytics, dashboard
