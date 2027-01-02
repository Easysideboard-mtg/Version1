CREATE TABLE tournaments (
 id INTEGER PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 event_date TEXT NOT NULL,
 rounds INTEGER NOT NULL CHECK(rounds BETWEEN 1 AND 99)
);
--> statement-breakpoint
CREATE INDEX tournaments_by_owner ON tournaments(owner,id DESC);
