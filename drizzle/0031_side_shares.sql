ALTER TABLE notifications ADD COLUMN shared_side TEXT;
--> statement-breakpoint
DROP TRIGGER remove_follow_notice;
--> statement-breakpoint
CREATE TRIGGER remove_follow_notice AFTER DELETE ON follows BEGIN
 DELETE FROM notifications WHERE recipient=OLD.followed AND actor=OLD.follower AND guide IS NULL AND shared_side IS NULL;
END;
