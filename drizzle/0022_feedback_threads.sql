ALTER TABLE feedback_replies ADD COLUMN from_user INTEGER NOT NULL DEFAULT 0 CHECK(from_user IN (0,1));
--> statement-breakpoint
ALTER TABLE feedback_replies ADD COLUMN dismissed INTEGER NOT NULL DEFAULT 0 CHECK(dismissed IN (0,1));
--> statement-breakpoint
CREATE INDEX feedback_owner_entries ON feedback(owner,id DESC);
--> statement-breakpoint
CREATE TRIGGER remove_feedback_thread AFTER UPDATE OF owner ON feedback
WHEN OLD.owner IS NOT NEW.owner BEGIN
 DELETE FROM feedback_replies WHERE entry=OLD.id;
END;
