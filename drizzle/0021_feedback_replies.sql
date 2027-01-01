ALTER TABLE feedback ADD COLUMN replied_at INTEGER;
--> statement-breakpoint
CREATE TABLE feedback_replies (
  id TEXT PRIMARY KEY NOT NULL,
  entry INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 2000),
  created INTEGER NOT NULL,
  seen_at INTEGER
);
--> statement-breakpoint
CREATE INDEX feedback_inbox ON feedback_replies(recipient,seen_at);
--> statement-breakpoint
CREATE INDEX feedback_thread ON feedback_replies(entry);
--> statement-breakpoint
CREATE TRIGGER mark_feedback_answered AFTER INSERT ON feedback_replies BEGIN
  UPDATE feedback SET replied_at=NEW.created WHERE id=NEW.entry;
END;
