CREATE TYPE "public"."dissolve_reason" AS ENUM('few_intros', 'too_few_members');--> statement-breakpoint
CREATE TYPE "public"."linkup_answer" AS ENUM('yes', 'no', 'planning');--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE 'intro';--> statement-breakpoint
ALTER TYPE "public"."message_kind" ADD VALUE 'prompt';--> statement-breakpoint
CREATE TABLE "connection_group_members" (
	"group_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "connection_group_members_group_id_user_id_pk" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "connection_group_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "connection_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pod_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "connection_groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "connection_picks" (
	"pod_id" uuid NOT NULL,
	"picker_id" uuid NOT NULL,
	"picked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connection_picks_pod_id_picker_id_picked_id_pk" PRIMARY KEY("pod_id","picker_id","picked_id"),
	CONSTRAINT "connection_picks_not_self" CHECK ("connection_picks"."picker_id" <> "connection_picks"."picked_id")
);
--> statement-breakpoint
ALTER TABLE "connection_picks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_a_id" uuid NOT NULL,
	"user_b_id" uuid NOT NULL,
	"pod_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disconnected_at" timestamp with time zone,
	CONSTRAINT "connections_ordered_pair" CHECK ("connections"."user_a_id" < "connections"."user_b_id")
);
--> statement-breakpoint
ALTER TABLE "connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "linkup_checkins" (
	"pod_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"answer" "linkup_answer" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "linkup_checkins_pod_id_user_id_pk" PRIMARY KEY("pod_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "linkup_checkins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pod_members" ADD COLUMN "intro_posted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pod_members" ADD COLUMN "left_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pods" ADD COLUMN "intro_prompt" varchar(200) NOT NULL;--> statement-breakpoint
ALTER TABLE "pods" ADD COLUMN "intro_deadline" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "pods" ADD COLUMN "dissolve_reason" "dissolve_reason";--> statement-breakpoint
ALTER TABLE "pods" ADD COLUMN "ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pods" ADD COLUMN "revealed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "connection_group_members" ADD CONSTRAINT "connection_group_members_group_id_connection_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."connection_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_group_members" ADD CONSTRAINT "connection_group_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_groups" ADD CONSTRAINT "connection_groups_pod_id_pods_id_fk" FOREIGN KEY ("pod_id") REFERENCES "public"."pods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_picks" ADD CONSTRAINT "connection_picks_pod_id_pods_id_fk" FOREIGN KEY ("pod_id") REFERENCES "public"."pods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_picks" ADD CONSTRAINT "connection_picks_picker_id_users_id_fk" FOREIGN KEY ("picker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_picks" ADD CONSTRAINT "connection_picks_picked_id_users_id_fk" FOREIGN KEY ("picked_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_user_a_id_users_id_fk" FOREIGN KEY ("user_a_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_user_b_id_users_id_fk" FOREIGN KEY ("user_b_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_pod_id_pods_id_fk" FOREIGN KEY ("pod_id") REFERENCES "public"."pods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linkup_checkins" ADD CONSTRAINT "linkup_checkins_pod_id_pods_id_fk" FOREIGN KEY ("pod_id") REFERENCES "public"."pods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linkup_checkins" ADD CONSTRAINT "linkup_checkins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connection_group_members_user_id_idx" ON "connection_group_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "connection_groups_pod_id_idx" ON "connection_groups" USING btree ("pod_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connections_pair_idx" ON "connections" USING btree ("user_a_id","user_b_id");--> statement-breakpoint
CREATE INDEX "connections_user_b_id_idx" ON "connections" USING btree ("user_b_id");--> statement-breakpoint
-- Security-definer checks for the policies below (hand-written, like 0004). They read membership
-- tables without those tables' own policies, so the policies can't recurse.
-- Intro gate: in a pod chat, only members who posted their intro and didn't leave can read
-- messages. Realtime applies this too, so a locked member gets no live messages either.
CREATE FUNCTION private.can_read_messages(conversation uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members m
    WHERE m.conversation_id = conversation AND m.user_id = (SELECT auth.uid())
  ) AND NOT EXISTS (
    SELECT 1 FROM public.pods p
    JOIN public.pod_members pm ON pm.pod_id = p.id AND pm.user_id = (SELECT auth.uid())
    WHERE p.conversation_id = conversation
      AND (pm.intro_posted_at IS NULL OR pm.left_at IS NOT NULL)
  );
$$;
--> statement-breakpoint
CREATE FUNCTION private.is_connection_group_member(grp uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.connection_group_members m
    WHERE m.group_id = grp AND m.user_id = (SELECT auth.uid())
  );
$$;
--> statement-breakpoint
-- Replaces private.shares_active_pod_with (0005): podmates who are both still in an active pod, or
-- people connected at a reveal, can see each other's photo.
CREATE FUNCTION private.can_see_avatar_of(other_user text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pod_members mine
    JOIN public.pods p ON p.id = mine.pod_id AND p.status = 'active'
    JOIN public.pod_members theirs ON theirs.pod_id = mine.pod_id
    WHERE mine.user_id = (SELECT auth.uid()) AND mine.left_at IS NULL
      AND theirs.user_id::text = other_user AND theirs.left_at IS NULL
  ) OR EXISTS (
    SELECT 1 FROM public.connections c
    WHERE c.disconnected_at IS NULL
      AND ((c.user_a_id = (SELECT auth.uid()) AND c.user_b_id::text = other_user)
        OR (c.user_b_id = (SELECT auth.uid()) AND c.user_a_id::text = other_user))
  );
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.can_read_messages(uuid), private.is_connection_group_member(uuid), private.can_see_avatar_of(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.can_read_messages(uuid), private.is_connection_group_member(uuid), private.can_see_avatar_of(text) TO authenticated;
--> statement-breakpoint
CREATE POLICY "members can see who is in their groups" ON "connection_group_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_connection_group_member("connection_group_members"."group_id"));--> statement-breakpoint
CREATE POLICY "members can read their groups" ON "connection_groups" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_connection_group_member("connection_groups"."id"));--> statement-breakpoint
CREATE POLICY "pickers can read their own picks" ON "connection_picks" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("connection_picks"."picker_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "people can read their own connections" ON "connections" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("connections"."user_a_id" = (select auth.uid()) or "connections"."user_b_id" = (select auth.uid()));--> statement-breakpoint
CREATE POLICY "members can read their own check-ins" ON "linkup_checkins" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("linkup_checkins"."user_id" = (select auth.uid()));--> statement-breakpoint
ALTER POLICY "members can read messages in their conversations" ON "messages" TO authenticated USING (private.can_read_messages("messages"."conversation_id"));--> statement-breakpoint
DROP POLICY "pod members can read each other's avatars" ON storage.objects;
--> statement-breakpoint
DROP FUNCTION private.shares_active_pod_with(text);
--> statement-breakpoint
CREATE POLICY "podmates and connections can read each other's avatars" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'amity-media'
  AND (storage.foldername(name))[2] = 'avatar'
  AND private.can_see_avatar_of((storage.foldername(name))[1])
);
--> statement-breakpoint
-- Writes go through the backend's admin connection; signed-in users can only read, under RLS.
REVOKE ALL ON public.connection_picks, public.connections, public.connection_groups, public.connection_group_members, public.linkup_checkins FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.connection_picks, public.connections, public.connection_groups, public.connection_group_members, public.linkup_checkins TO authenticated;
