ALTER TABLE profiles ADD COLUMN active_minutes INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN last_active_minute INTEGER NOT NULL DEFAULT -1;
