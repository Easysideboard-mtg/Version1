CREATE TABLE site_visits (
  day TEXT NOT NULL,
  visit_id TEXT NOT NULL,
  owner TEXT REFERENCES profiles(owner) ON DELETE SET NULL,
  PRIMARY KEY(day,visit_id)
);
--> statement-breakpoint
CREATE INDEX site_visits_owner ON site_visits(owner);
