-- Podmates see each other's photos. Photos live in the private amity-media bucket under
-- <user id>/avatar/…, and the backend signs URLs with the caller's token, so reading a podmate's
-- photo needs a storage policy. It covers only the avatar folder, and only while the two users
-- share an active pod. SECURITY DEFINER so the check can read pod_members regardless of its RLS.
CREATE FUNCTION private.shares_active_pod_with(other_user text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pod_members mine
    JOIN public.pods p ON p.id = mine.pod_id AND p.status = 'active'
    JOIN public.pod_members theirs ON theirs.pod_id = mine.pod_id
    WHERE mine.user_id = (SELECT auth.uid())
      AND theirs.user_id::text = other_user
  );
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION private.shares_active_pod_with(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION private.shares_active_pod_with(text) TO authenticated;
--> statement-breakpoint
CREATE POLICY "pod members can read each other's avatars" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'amity-media'
  AND (storage.foldername(name))[2] = 'avatar'
  AND private.shares_active_pod_with((storage.foldername(name))[1])
);
