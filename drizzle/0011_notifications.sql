CREATE TABLE notifications (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 recipient TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 actor TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 guide TEXT REFERENCES guides(id) ON DELETE CASCADE,
 score INTEGER CHECK(score BETWEEN 1 AND 5),
 created INTEGER NOT NULL DEFAULT (unixepoch()*1000),
 unread INTEGER NOT NULL DEFAULT 1,
 CHECK(recipient<>actor)
);
--> statement-breakpoint
CREATE INDEX inbox ON notifications(recipient,id DESC);
--> statement-breakpoint
CREATE TRIGGER notify_follow AFTER INSERT ON follows BEGIN
 INSERT INTO notifications(recipient,actor) VALUES(NEW.followed,NEW.follower);
END;
--> statement-breakpoint
CREATE TRIGGER remove_follow_notice AFTER DELETE ON follows BEGIN
 DELETE FROM notifications WHERE recipient=OLD.followed AND actor=OLD.follower AND guide IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER notify_rating AFTER INSERT ON ratings BEGIN
 INSERT INTO notifications(recipient,actor,guide,score)
 SELECT owner,NEW.voter,id,NEW.score FROM guides WHERE id=NEW.guide AND owner<>NEW.voter;
END;
--> statement-breakpoint
CREATE TRIGGER update_rating_notice AFTER UPDATE OF score ON ratings WHEN NEW.score<>OLD.score BEGIN
 DELETE FROM notifications WHERE guide=NEW.guide AND actor=NEW.voter;
 INSERT INTO notifications(recipient,actor,guide,score)
 SELECT owner,NEW.voter,id,NEW.score FROM guides WHERE id=NEW.guide AND owner<>NEW.voter;
END;
--> statement-breakpoint
CREATE TRIGGER prune_inbox AFTER INSERT ON notifications BEGIN
 DELETE FROM notifications WHERE recipient=NEW.recipient AND id<=(
   SELECT id FROM notifications WHERE recipient=NEW.recipient ORDER BY id DESC LIMIT 1 OFFSET 50
 );
END;
