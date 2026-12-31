ALTER TABLE notifications ADD COLUMN suggestion TEXT CHECK(suggestion IS NULL OR (guide IS NOT NULL AND score IS NULL AND length(suggestion) BETWEEN 1 AND 2000));
--> statement-breakpoint
DROP TRIGGER update_rating_notice;
--> statement-breakpoint
CREATE TRIGGER update_rating_notice AFTER UPDATE OF score ON ratings WHEN NEW.score<>OLD.score BEGIN
 DELETE FROM notifications WHERE guide=NEW.guide AND actor=NEW.voter AND score IS NOT NULL;
 INSERT INTO notifications(recipient,actor,guide,score)
 SELECT owner,NEW.voter,id,NEW.score FROM guides WHERE id=NEW.guide AND owner<>NEW.voter;
END;
