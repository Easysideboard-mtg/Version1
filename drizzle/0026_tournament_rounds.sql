ALTER TABLE tournaments ADD COLUMN place TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE tournaments ADD COLUMN deck TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE tournaments ADD COLUMN results TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE tournaments ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
