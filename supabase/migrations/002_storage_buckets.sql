-- ============================================================
-- Marina Secondary School — Storage Buckets & Policies
-- Run this in the Supabase SQL Editor (project → SQL Editor)
--
-- Creates the two image buckets used by the dashboard:
--   media  : site-wide images (hero slides, post covers, etc.)
--            hard cap of 20 images, enforced in the app API
--   gallery: public photo gallery (no count cap)
-- ============================================================

-- ============================================================
-- STEP 1: CREATE THE BUCKETS (public — readable via public URL)
-- ============================================================
insert into storage.buckets (id, name, public)
values
  ('media',   'media',   true),
  ('gallery', 'gallery', true)
on conflict (id) do nothing;

-- ============================================================
-- STEP 2: STORAGE OBJECT POLICIES
-- (RLS on storage.objects — public buckets still need policies
--  for listing / uploading / deleting)
-- ============================================================

-- ---------- MEDIA BUCKET ----------
drop policy if exists "media_public_read" on storage.objects;
create policy "media_public_read"
  on storage.objects for select
  using (bucket_id = 'media');

-- Any authenticated staff member (viewer included) can list images
-- Admins and editors can upload
drop policy if exists "media_staff_upload" on storage.objects;
create policy "media_staff_upload"
  on storage.objects for insert
  with check (
    bucket_id = 'media'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('admin', 'editor')
    )
  );

-- Only admins can delete media files
drop policy if exists "media_admin_delete" on storage.objects;
create policy "media_admin_delete"
  on storage.objects for delete
  using (
    bucket_id = 'media'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- ---------- GALLERY BUCKET ----------
drop policy if exists "gallery_public_read" on storage.objects;
create policy "gallery_public_read"
  on storage.objects for select
  using (bucket_id = 'gallery');

-- Admins and editors can upload
drop policy if exists "gallery_staff_upload" on storage.objects;
create policy "gallery_staff_upload"
  on storage.objects for insert
  with check (
    bucket_id = 'gallery'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('admin', 'editor')
    )
  );

-- Only admins can delete gallery files
drop policy if exists "gallery_admin_delete" on storage.objects;
create policy "gallery_admin_delete"
  on storage.objects for delete
  using (
    bucket_id = 'gallery'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- ============================================================
-- NOTES
-- - Upload size limits (5 MB media / 10 MB gallery) and the
--   20-image media cap are enforced server-side in the app
--   (src/pages/api/upload.ts and upload-gallery.ts).
-- - After running this, upload an image from
--   Dashboard → Media Library to verify.
-- ============================================================
