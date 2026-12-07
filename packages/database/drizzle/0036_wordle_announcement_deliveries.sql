CREATE TABLE "wordle_announcement_deliveries" (
	"guild_id" text NOT NULL,
	"user_id" text NOT NULL,
	"word_date" text NOT NULL,
	"channel_id" text NOT NULL,
	"message_id" text,
	"nonce" text NOT NULL,
	"delivered_revision" text,
	"claim_token" text,
	"claimed_revision" text,
	"lease_until" bigint DEFAULT 0 NOT NULL,
	"recovery_required" boolean DEFAULT false NOT NULL,
	"claim_requires_recovery" boolean DEFAULT false NOT NULL,
	"terminal" boolean DEFAULT false NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "wordle_announcement_deliveries_guild_id_user_id_word_date_pk" PRIMARY KEY("guild_id","user_id","word_date")
);
--> statement-breakpoint
ALTER TABLE "wordle_global_achievements" ADD COLUMN "source_word_date" text;--> statement-breakpoint
ALTER TABLE "wordle_global_achievements" ADD COLUMN "source_session_id" text;--> statement-breakpoint
ALTER TABLE "wordle_global_achievements" ADD CONSTRAINT "wordle_global_achievements_source_session_id_wordle_global_sessions_id_fk" FOREIGN KEY ("source_session_id") REFERENCES "public"."wordle_global_sessions"("id") ON DELETE set null ON UPDATE no action;