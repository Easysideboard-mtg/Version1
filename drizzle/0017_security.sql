ALTER TABLE accounts ADD COLUMN verifier_version INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN created_at INTEGER;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN last_activity INTEGER;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN transport TEXT CHECK(transport IN ('pages','cookie'));
--> statement-breakpoint
CREATE INDEX sessions_owner ON sessions(owner);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires);
--> statement-breakpoint
CREATE INDEX throttle_expiry ON throttles(expires);
--> statement-breakpoint
CREATE INDEX guide_page ON guides(created DESC,id DESC);
--> statement-breakpoint
CREATE INDEX owned_page ON guides(owner,created DESC,id DESC);
--> statement-breakpoint
CREATE INDEX inbox_page ON notifications(recipient,created DESC,id DESC);
--> statement-breakpoint
CREATE INDEX players_page ON profiles(name COLLATE NOCASE,public_id);
