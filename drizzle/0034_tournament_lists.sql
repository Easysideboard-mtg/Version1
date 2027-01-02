ALTER TABLE tournament_decks ADD COLUMN source_id TEXT;
--> statement-breakpoint
ALTER TABLE tournament_decks ADD COLUMN card_list TEXT;
--> statement-breakpoint
ALTER TABLE tournaments ADD COLUMN card_list TEXT;
