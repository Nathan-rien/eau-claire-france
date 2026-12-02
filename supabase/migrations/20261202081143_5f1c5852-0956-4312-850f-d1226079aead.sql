DROP POLICY IF EXISTS "Anyone can upload water point photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can read water point photos" ON storage.objects;

CREATE POLICY "Users upload water point photos to own folder"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'water-points-photos' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Read photos of validated or own water points"
ON storage.objects FOR SELECT TO anon, authenticated
USING (
  bucket_id = 'water-points-photos' AND (
    EXISTS (SELECT 1 FROM public.water_points wp WHERE wp.photo_url = storage.objects.name AND wp.statut_moderation = 'valide')
    OR (storage.foldername(name))[1] = (select auth.uid())::text
    OR public.is_admin()
  )
);