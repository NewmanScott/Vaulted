# The Collection module talks to Mongoose directly, with no storage port

The Collection module owns its Mongoose model and queries MongoDB itself. It does not sit on a repository interface with swappable adapters. Its tests run against an in-memory MongoDB (`mongodb-memory-server`). An in-memory fake storage adapter would be a second adapter nothing in production needs, and it would let the Stats aggregation, the trickiest query in the module, go untested. Revisit this only if a second real storage backend appears.
