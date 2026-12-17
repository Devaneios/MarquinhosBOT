CREATE INDEX "wordle_album_contributions_occurrence_idx" ON "wordle_album_contributions" USING btree ("user_id","word_date","pattern_id");--> statement-breakpoint
CREATE INDEX "wordle_global_achievements_source_session_idx" ON "wordle_global_achievements" USING btree ("source_session_id");--> statement-breakpoint
CREATE INDEX "wordle_goal_contributions_guess_idx" ON "wordle_goal_contributions" USING btree ("session_id","attempt");--> statement-breakpoint
CREATE INDEX "wordle_goal_contributions_presence_idx" ON "wordle_goal_contributions" USING btree ("guild_id","user_id","word_date");