ALTER TABLE notifications ADD COLUMN seen_at INTEGER;
--> statement-breakpoint
ALTER TABLE portrait_notices ADD COLUMN seen_at INTEGER;
--> statement-breakpoint
ALTER TABLE welcome_notices ADD COLUMN seen_at INTEGER;
--> statement-breakpoint
-- An unseen notification must survive even if 50 newer ones arrive.
DROP TRIGGER prune_inbox;
