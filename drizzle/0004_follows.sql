CREATE TABLE follows (
  follower TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  followed TEXT NOT NULL REFERENCES profiles(owner) ON DELETE CASCADE,
  PRIMARY KEY (follower, followed),
  CHECK (follower <> followed)
);
