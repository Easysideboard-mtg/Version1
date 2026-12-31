CREATE TABLE guide_members (
 invitation TEXT PRIMARY KEY NOT NULL,
 guide TEXT NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
 recipient TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 created INTEGER NOT NULL,
 seen_at INTEGER,
 accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted IN (0,1)),
 UNIQUE(guide,recipient)
);
--> statement-breakpoint
CREATE INDEX member_inbox ON guide_members(recipient,accepted,created DESC,invitation DESC);
--> statement-breakpoint
CREATE INDEX member_credits ON guide_members(accepted,guide,recipient);
