CREATE TABLE post_likes (
  guide TEXT NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
  owner TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  PRIMARY KEY(guide,owner)
);
--> statement-breakpoint
CREATE INDEX post_likes_by_owner ON post_likes(owner);
