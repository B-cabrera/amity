CREATE OR REPLACE FUNCTION public.handle_phone_confirmed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.phone_confirmed_at IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.phone_confirmed_at IS NULL) THEN
    -- auth.users stores phones without the "+"; keep E.164 like the rest of the backend
    INSERT INTO public.users (id, phone)
    VALUES (NEW.id, '+' || ltrim(NEW.phone, '+'))
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER on_phone_confirmed
AFTER INSERT OR UPDATE OF phone_confirmed_at ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_phone_confirmed();
--> statement-breakpoint

-- Supabase exposes new tables to its API roles; all writes go through the backend instead.
REVOKE ALL ON public.users FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.users TO authenticated;
--> statement-breakpoint

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('amity-media', 'amity-media', false, 5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
CREATE POLICY "users can read their own media" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'amity-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
--> statement-breakpoint
CREATE POLICY "users can upload their own media" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'amity-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
--> statement-breakpoint
CREATE POLICY "users can replace their own media" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'amity-media' AND (storage.foldername(name))[1] = (select auth.uid())::text)
WITH CHECK (bucket_id = 'amity-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);
