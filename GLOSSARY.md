# Vaulted

A personal game tracker: each user keeps their own record of the games they're playing, have finished, plan to play, or gave up on.

## Language

**Collection**:
The set of Games one user has added. Every Game belongs to exactly one user's Collection.
_Avoid_: Library, vault, list

**Game**:
An entry in a Collection: a title from the Catalog plus the user's own Status, Rating, Started and Finished dates and Notes for it.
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

**Started**:
The day the user began playing a Game, a calendar day in their own time zone, or empty when not known. Becoming Playing sets it to today if it is empty.
_Avoid_: Start date, begun, "Added" (when the Game joined the Collection)

**Finished**:
The day the user completed a Game, a calendar day in their own time zone, or empty when not known. Becoming Complete sets it to today and leaving Complete clears it; a Game added straight to Complete has none until the user fills it in.
_Avoid_: End date, completion date, "Completed" (the filter label)

**Notes**:
Free text the user keeps on a Game, up to 500 characters.
_Avoid_: Description, review, comments

**Stats**:
A summary of one Collection: counts by Status, Rating average, highest- and lowest-rated Game, and how many Games have Notes.
_Avoid_: Analytics, dashboard
