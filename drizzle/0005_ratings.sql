ALTER TABLE profiles ADD COLUMN public_id TEXT;
--> statement-breakpoint
UPDATE profiles SET public_id=lower(hex(randomblob(16)));
--> statement-breakpoint
CREATE UNIQUE INDEX profile_public_id ON profiles(public_id);
--> statement-breakpoint
CREATE TABLE ratings (
  guide TEXT NOT NULL,
  voter TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 5),
  PRIMARY KEY (guide,voter)
);
--> statement-breakpoint
CREATE TRIGGER delete_guide_ratings AFTER DELETE ON guides BEGIN
  DELETE FROM ratings WHERE guide=OLD.id;
END;
