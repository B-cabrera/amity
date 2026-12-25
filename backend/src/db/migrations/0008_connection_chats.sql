-- The column defaults (hand-written) give each connection and group that already exists its own
-- chat id; the chats themselves are created below. New rows get theirs from the backend.
ALTER TABLE "connection_groups" ADD COLUMN "conversation_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "connections" ADD COLUMN "conversation_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "connection_groups" ALTER COLUMN "conversation_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "connections" ALTER COLUMN "conversation_id" DROP DEFAULT;--> statement-breakpoint
INSERT INTO "conversations" ("id", "kind", "created_at")
SELECT "conversation_id", 'direct'::"conversation_kind", "created_at" FROM "connections"
UNION ALL
SELECT "conversation_id", 'group'::"conversation_kind", "created_at" FROM "connection_groups";
--> statement-breakpoint
-- People who disconnected don't get their chat back.
INSERT INTO "conversation_members" ("conversation_id", "user_id")
SELECT c."conversation_id", u."user_id"
FROM "connections" c CROSS JOIN LATERAL (VALUES (c."user_a_id"), (c."user_b_id")) AS u("user_id")
WHERE c."disconnected_at" IS NULL
UNION ALL
SELECT g."conversation_id", m."user_id"
FROM "connection_groups" g JOIN "connection_group_members" m ON m."group_id" = g."id";
--> statement-breakpoint
ALTER TABLE "connection_groups" ADD CONSTRAINT "connection_groups_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_groups" ADD CONSTRAINT "connection_groups_conversation_id_unique" UNIQUE("conversation_id");--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_conversation_id_unique" UNIQUE("conversation_id");
