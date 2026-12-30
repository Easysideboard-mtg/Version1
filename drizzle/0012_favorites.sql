CREATE TABLE favorites (
  owner TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  guide TEXT NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
  PRIMARY KEY(owner,guide)
);
--> statement-breakpoint
CREATE INDEX favorites_by_guide ON favorites(guide);
