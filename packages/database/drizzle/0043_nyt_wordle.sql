CREATE TABLE "nyt_wordle_config" (
	"guild_id" text PRIMARY KEY NOT NULL,
	"channel_id" text,
	"last_claimed_date" text,
	"claim_id" text
);
