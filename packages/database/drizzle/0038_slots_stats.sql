CREATE TABLE "slots_stats" (
	"guild_id" text NOT NULL,
	"user_id" text NOT NULL,
	"spins" integer NOT NULL,
	"wins" integer NOT NULL,
	"wagered" bigint NOT NULL,
	"prizes" bigint NOT NULL,
	"best" integer NOT NULL,
	"multiplier" integer NOT NULL,
	CONSTRAINT "slots_stats_guild_id_user_id_pk" PRIMARY KEY("guild_id","user_id")
);
--> statement-breakpoint
CREATE INDEX "idx_slots_stats_prizes" ON "slots_stats" USING btree ("guild_id","best" DESC NULLS LAST,"user_id");