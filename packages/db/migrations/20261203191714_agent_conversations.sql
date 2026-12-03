CREATE TABLE `agent_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`game_id` text NOT NULL,
	`creator_id` text NOT NULL,
	`branch_id` text NOT NULL,
	`kind` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`report_id` text,
	`message_id` text NOT NULL,
	`phase` text NOT NULL,
	`aiur_conversation_id` text,
	`aiur_ticket` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "agent_conversations_kind" CHECK("agent_conversations"."kind" IN ('edit', 'repair')),
	CONSTRAINT "agent_conversations_phase" CHECK("agent_conversations"."phase" IN ('new', 'creating', 'held', 'sent', 'released')),
	CONSTRAINT "agent_conversations_held_identity" CHECK(("agent_conversations"."phase" IN ('new', 'creating') AND "agent_conversations"."aiur_conversation_id" IS NULL AND "agent_conversations"."aiur_ticket" IS NULL) OR ("agent_conversations"."phase" IN ('held', 'sent', 'released') AND "agent_conversations"."aiur_conversation_id" IS NOT NULL AND "agent_conversations"."aiur_ticket" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_conversations_creator_key` ON `agent_conversations` (`creator_id`,`idempotency_key`);--> statement-breakpoint
CREATE INDEX `agent_conversations_game_creator` ON `agent_conversations` (`game_id`,`creator_id`,`created_at`);