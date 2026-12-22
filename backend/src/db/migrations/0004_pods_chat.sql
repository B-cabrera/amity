CREATE TYPE "public"."conversation_kind" AS ENUM('pod', 'direct', 'group');--> statement-breakpoint
CREATE TYPE "public"."drop_entry_status" AS ENUM('matched', 'unmatched');--> statement-breakpoint
CREATE TYPE "public"."message_kind" AS ENUM('user', 'system');--> statement-breakpoint
CREATE TYPE "public"."pod_status" AS ENUM('active', 'dissolved', 'closed');--> statement-breakpoint
CREATE TABLE "conversation_members" (
	"conversation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_members_conversation_id_user_id_pk" PRIMARY KEY("conversation_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "conversation_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "conversation_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drop_entries" (
	"drop_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"open_to_genders" "gender"[] NOT NULL,
	"priority" smallint DEFAULT 0 NOT NULL,
	"status" "drop_entry_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drop_entries_drop_id_user_id_pk" PRIMARY KEY("drop_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "drop_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"pods_close_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"stats" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drops_scheduled_at_unique" UNIQUE("scheduled_at")
);
--> statement-breakpoint
ALTER TABLE "drops" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "messages" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"conversation_id" uuid NOT NULL,
	"user_id" uuid,
	"kind" "message_kind" DEFAULT 'user' NOT NULL,
	"body" varchar(1000) NOT NULL,
	"client_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pod_interests" (
	"pod_id" uuid NOT NULL,
	"interest_id" integer NOT NULL,
	CONSTRAINT "pod_interests_pod_id_interest_id_pk" PRIMARY KEY("pod_id","interest_id")
);
--> statement-breakpoint
ALTER TABLE "pod_interests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pod_members" (
	"pod_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pod_members_pod_id_user_id_pk" PRIMARY KEY("pod_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "pod_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "pods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"drop_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"city" varchar(60) NOT NULL,
	"pass" smallint NOT NULL,
	"headline" varchar(200) NOT NULL,
	"status" "pod_status" DEFAULT 'active' NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pods_conversation_id_unique" UNIQUE("conversation_id")
);
--> statement-breakpoint
ALTER TABLE "pods" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drop_entries" ADD CONSTRAINT "drop_entries_drop_id_drops_id_fk" FOREIGN KEY ("drop_id") REFERENCES "public"."drops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drop_entries" ADD CONSTRAINT "drop_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_interests" ADD CONSTRAINT "pod_interests_pod_id_pods_id_fk" FOREIGN KEY ("pod_id") REFERENCES "public"."pods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_interests" ADD CONSTRAINT "pod_interests_interest_id_interests_id_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."interests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_members" ADD CONSTRAINT "pod_members_pod_id_pods_id_fk" FOREIGN KEY ("pod_id") REFERENCES "public"."pods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_members" ADD CONSTRAINT "pod_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pods" ADD CONSTRAINT "pods_drop_id_drops_id_fk" FOREIGN KEY ("drop_id") REFERENCES "public"."drops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pods" ADD CONSTRAINT "pods_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_members_user_id_idx" ON "conversation_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "drop_entries_user_id_idx" ON "drop_entries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "messages_conversation_id_id_idx" ON "messages" USING btree ("conversation_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "messages_user_id_client_id_idx" ON "messages" USING btree ("user_id","client_id");--> statement-breakpoint
CREATE INDEX "pod_members_user_id_idx" ON "pod_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "pods_drop_id_idx" ON "pods" USING btree ("drop_id");--> statement-breakpoint
-- Membership checks for the policies below. SECURITY DEFINER so a policy on pod_members or
-- conversation_members can read that same table without recursing into its own policy.
-- The private schema isn't exposed through Supabase's API.
CREATE SCHEMA IF NOT EXISTS private;
--> statement-breakpoint
CREATE FUNCTION private.is_pod_member(pod uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pod_members m WHERE m.pod_id = pod AND m.user_id = (SELECT auth.uid())
  );
$$;
--> statement-breakpoint
CREATE FUNCTION private.is_conversation_member(conversation uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members m
    WHERE m.conversation_id = conversation AND m.user_id = (SELECT auth.uid())
  );
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.is_pod_member(uuid), private.is_conversation_member(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA private TO authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.is_pod_member(uuid), private.is_conversation_member(uuid) TO authenticated;
--> statement-breakpoint
CREATE POLICY "members can see who is in their conversations" ON "conversation_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_conversation_member("conversation_members"."conversation_id"));--> statement-breakpoint
CREATE POLICY "members can read their conversations" ON "conversations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_conversation_member("conversations"."id"));--> statement-breakpoint
CREATE POLICY "users can read their own drop entries" ON "drop_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("drop_entries"."user_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "signed-in users can read" ON "drops" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "members can read messages in their conversations" ON "messages" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_conversation_member("messages"."conversation_id"));--> statement-breakpoint
CREATE POLICY "members can read their pods interests" ON "pod_interests" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_pod_member("pod_interests"."pod_id"));--> statement-breakpoint
CREATE POLICY "members can see who is in their pods" ON "pod_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_pod_member("pod_members"."pod_id"));--> statement-breakpoint
CREATE POLICY "members can read their pods" ON "pods" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_pod_member("pods"."id"));--> statement-breakpoint

-- Supabase exposes new tables to its API roles; all writes go through the backend instead.
REVOKE ALL ON public.drops, public.drop_entries, public.conversations, public.conversation_members, public.messages, public.pods, public.pod_members, public.pod_interests FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.drops, public.drop_entries, public.conversations, public.conversation_members, public.messages, public.pods, public.pod_members, public.pod_interests TO authenticated;
--> statement-breakpoint

-- Live chat: the app listens for new messages over Supabase Realtime, which applies the
-- messages policy above for each listener.
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
