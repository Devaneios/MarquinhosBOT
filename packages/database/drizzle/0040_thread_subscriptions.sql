CREATE TABLE "thread_subscriptions" (
	"guild_id" text NOT NULL,
	"user_id" text NOT NULL,
	"mode" text NOT NULL,
	"channel_id" text NOT NULL,
	CONSTRAINT "thread_subscriptions_guild_id_user_id_channel_id_pk" PRIMARY KEY("guild_id","user_id","channel_id")
);
--> statement-breakpoint
CREATE INDEX "thread_subscriptions_channel_idx" ON "thread_subscriptions" USING btree ("guild_id","channel_id");