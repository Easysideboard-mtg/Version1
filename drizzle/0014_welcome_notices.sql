CREATE TABLE welcome_notices (
 owner TEXT PRIMARY KEY NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
 created INTEGER NOT NULL DEFAULT (unixepoch()*1000)
);
--> statement-breakpoint
INSERT INTO welcome_notices(owner)
 SELECT p.owner FROM profiles p JOIN accounts a ON a.owner=p.owner WHERE a.handle='admin';
--> statement-breakpoint
CREATE TRIGGER welcome_new_profile AFTER INSERT ON profiles BEGIN
 INSERT INTO welcome_notices(owner) VALUES(NEW.owner);
END;
