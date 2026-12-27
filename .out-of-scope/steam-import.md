# Importing Games from Steam

Vaulted does not connect to a player's Steam account or import the games they own there.

## Why this is out of scope

The import would tie Vaulted to a second outside service, next to the Catalog. The owner would have to hold a Steam Web API key, keep it on the server, and keep up with Steam's limits and changes.

It would also work only for some players. Steam shares the list of owned games only when a player's game details are public, so everyone else would meet an error they have to fix on Steam.

Owning a game isn't the same as tracking it, either. A Collection is the player's own record of what they are playing, have finished, plan to play or gave up on. A whole Steam account would mostly fill the Backlog.

For adding many Games at once, #47 covers importing a CSV file. It needs no key and works wherever the list came from.

## Prior requests

- #48: "feat: import Games from Steam"
