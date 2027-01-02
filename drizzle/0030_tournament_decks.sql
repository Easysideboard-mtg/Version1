CREATE TABLE tournament_decks (
 id INTEGER PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 name TEXT NOT NULL,
 name_key TEXT NOT NULL,
 cover TEXT NOT NULL DEFAULT '',
 cover_print TEXT,
 UNIQUE(owner,name_key)
);
--> statement-breakpoint
CREATE INDEX tournament_decks_owner ON tournament_decks(owner,id DESC);
