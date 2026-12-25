CREATE TABLE accounts(owner TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, handle TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, verifier TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions(token TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE throttles(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX guide_id ON guides(id);
--> statement-breakpoint
CREATE TABLE votes(guide TEXT NOT NULL REFERENCES guides(id) ON DELETE CASCADE, voter TEXT NOT NULL, PRIMARY KEY(guide,voter));
--> statement-breakpoint
ALTER TABLE guides ADD COLUMN views INTEGER NOT NULL DEFAULT 0;
