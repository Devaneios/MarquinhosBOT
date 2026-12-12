CREATE TABLE "blackjack_tables" (
	"guild_id" text NOT NULL,
	"user_id" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "blackjack_tables_guild_id_user_id_pk" PRIMARY KEY("guild_id","user_id")
);
