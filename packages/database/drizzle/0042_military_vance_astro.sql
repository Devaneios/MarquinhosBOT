CREATE TABLE "wordle_guild_themes" (
	"guild_id" text PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'default' NOT NULL,
	CONSTRAINT "wordle_guild_themes_valid" CHECK ("wordle_guild_themes"."theme" IN ('default', 'christmas'))
);
