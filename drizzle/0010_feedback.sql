CREATE TABLE feedback (
  id INTEGER PRIMARY KEY,
  owner TEXT REFERENCES profiles(owner) ON DELETE SET NULL,
  message TEXT NOT NULL,
  created INTEGER NOT NULL
);
