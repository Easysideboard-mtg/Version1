CREATE TABLE private_drafts (
 owner TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 id TEXT NOT NULL PRIMARY KEY,
 payload TEXT NOT NULL,
 updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX private_drafts_owner ON private_drafts(owner,updated DESC);
