ALTER TABLE "users" ADD COLUMN "avatar_path" varchar(128);--> statement-breakpoint

-- Photos uploaded before this migration all live at {userId}/avatar/current.
UPDATE public.users AS u
SET avatar_path = u.id::text || '/avatar/current'
WHERE EXISTS (
  SELECT 1 FROM storage.objects AS o
  WHERE o.bucket_id = 'amity-media' AND o.name = u.id::text || '/avatar/current'
);
--> statement-breakpoint

-- Replacing a photo deletes the old file as the user.
CREATE POLICY "users can delete their own media" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'amity-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
