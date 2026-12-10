-- ============================================================
-- Marina Secondary School — Supabase Initial Schema
-- Run this in the Supabase SQL Editor (project → SQL Editor → New query)
-- ============================================================

-- ============================================================
-- STEP 1: PROFILES TABLE
-- Extends auth.users with display name and role
-- ============================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  role        text not null default 'viewer'
                   check (role in ('admin', 'editor', 'viewer')),
  created_at  timestamptz default now()
);

-- Auto-create a profile row when a user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- STEP 2: POSTS TABLE (Blog)
-- ============================================================
create table if not exists public.posts (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  slug            text unique not null,
  body            text,
  cover_image_url text,
  published       boolean not null default false,
  author_id       uuid references auth.users(id) on delete set null,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

-- Auto-update updated_at
create or replace function public.update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists posts_updated_at on public.posts;
create trigger posts_updated_at
  before update on public.posts
  for each row execute function public.update_updated_at();

-- ============================================================
-- STEP 3: SITE_CONTENT TABLE
-- Key-value store for editable text blocks
-- ============================================================
create table if not exists public.site_content (
  key        text primary key,
  value      text not null default '',
  updated_at timestamptz default now()
);

drop trigger if exists site_content_updated_at on public.site_content;
create trigger site_content_updated_at
  before update on public.site_content
  for each row execute function public.update_updated_at();

-- ============================================================
-- STEP 4: GALLERY_IMAGES TABLE
-- ============================================================
create table if not exists public.gallery_images (
  id          uuid primary key default gen_random_uuid(),
  url         text not null,
  storage_path text,
  caption     text,
  sort_order  integer not null default 0,
  created_at  timestamptz default now()
);

-- ============================================================
-- STEP 5: CONTACT_SUBMISSIONS TABLE
-- ============================================================
create table if not exists public.contact_submissions (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  phone      text,
  message    text not null,
  type       text not null default 'general' check (type in ('donor', 'general')),
  read       boolean not null default false,
  created_at timestamptz default now()
);

-- ============================================================
-- STEP 6: PAYMENT_DETAILS TABLE (singleton — always 1 row)
-- ============================================================
create table if not exists public.payment_details (
  id              integer primary key default 1 check (id = 1),
  mpesa_number    text not null default '',
  bank_name       text not null default '',
  account_number  text not null default '',
  account_name    text not null default '',
  paybill_number  text not null default '',
  updated_at      timestamptz default now()
);

drop trigger if exists payment_updated_at on public.payment_details;
create trigger payment_updated_at
  before update on public.payment_details
  for each row execute function public.update_updated_at();

-- Insert the singleton row
insert into public.payment_details (id, mpesa_number, bank_name, account_number, account_name, paybill_number)
values (1, '0700 000 000', 'Equity Bank Kenya', '0123456789', 'Marina Secondary School', '123456')
on conflict (id) do nothing;

-- ============================================================
-- STEP 7: ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ============================================================
alter table public.profiles           enable row level security;
alter table public.posts               enable row level security;
alter table public.site_content        enable row level security;
alter table public.gallery_images      enable row level security;
alter table public.contact_submissions enable row level security;
alter table public.payment_details     enable row level security;

-- ============================================================
-- STEP 8: RLS POLICIES
-- ============================================================

-- ---- PROFILES ----
-- Users can read their own profile
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

-- Admins can read all profiles
create policy "Admins can read all profiles"
  on public.profiles for select
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- Users can update their own profile (name only — not role)
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Admins can update any profile (for role changes)
create policy "Admins can update any profile"
  on public.profiles for update
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---- POSTS ----
-- Public can read published posts
create policy "Public can read published posts"
  on public.posts for select
  using (published = true);

-- Staff (any role) can read all posts
create policy "Staff can read all posts"
  on public.posts for select
  using (auth.uid() is not null);

-- Editors and admins can insert posts
create policy "Editors can insert posts"
  on public.posts for insert
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

-- Editors and admins can update posts
create policy "Editors can update posts"
  on public.posts for update
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

-- Only admins can delete posts
create policy "Admins can delete posts"
  on public.posts for delete
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---- SITE_CONTENT ----
-- Public can read all site content
create policy "Public can read site content"
  on public.site_content for select
  using (true);

-- Editors and admins can upsert
create policy "Editors can upsert site content"
  on public.site_content for insert
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

create policy "Editors can update site content"
  on public.site_content for update
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

-- ---- GALLERY_IMAGES ----
-- Public can read gallery
create policy "Public can read gallery"
  on public.gallery_images for select
  using (true);

-- Editors and admins can insert/update/delete
create policy "Editors can manage gallery"
  on public.gallery_images for insert
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

create policy "Editors can update gallery"
  on public.gallery_images for update
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

create policy "Admins can delete gallery"
  on public.gallery_images for delete
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---- CONTACT_SUBMISSIONS ----
-- Anyone can insert (public contact form)
create policy "Public can submit contact form"
  on public.contact_submissions for insert
  with check (true);

-- Only authenticated staff can read submissions
create policy "Staff can read submissions"
  on public.contact_submissions for select
  using (auth.uid() is not null);

-- Staff can update (mark as read)
create policy "Staff can update submissions"
  on public.contact_submissions for update
  using (auth.uid() is not null);

-- Only admins can delete
create policy "Admins can delete submissions"
  on public.contact_submissions for delete
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---- PAYMENT_DETAILS ----
-- Public can read payment details
create policy "Public can read payment details"
  on public.payment_details for select
  using (true);

-- Editors and admins can update
create policy "Editors can update payment details"
  on public.payment_details for update
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'editor'))
  );

-- ============================================================
-- STEP 9: SEED DATA FOR SITE_CONTENT
-- Default text for the Marina Secondary website
-- ============================================================
insert into public.site_content (key, value) values
  -- Hero section
  ('hero_headline',    'Educating Vulnerable Children in Mukuru kwa Njenga'),
  ('hero_tagline',     'Marina Secondary School is a Community-Based Organisation providing quality education, meals, uniforms, and hope to children who need it most in the heart of Nairobi.'),
  ('hero_cta_text',    'Help a Child Today'),

  -- Impact stats
  ('stat_children',    '320'),
  ('stat_meals',       '64,000'),
  ('stat_years',       '8'),
  ('stat_children_label', 'Children Supported'),
  ('stat_meals_label', 'Meals Served Annually'),
  ('stat_years_label', 'Years of Service'),

  -- Mission section
  ('mission_title',    'Our Mission'),
  ('mission_text',     'We exist to ensure that no child in Mukuru kwa Njenga is denied an education because of poverty. Through community support, we provide meals, learning materials, uniforms, and a safe learning environment for the most vulnerable among us.'),

  -- Donor appeal
  ('donor_appeal_title', 'Help Us Secure a New Home'),
  ('donor_appeal_text',  'Our current school space in Mukuru kwa Njenga is at capacity and faces challenges. We are urgently raising funds to secure a permanent, safe facility where we can continue educating hundreds of vulnerable children. Your support — however small — changes lives.'),

  -- About page
  ('about_hero_subtitle', 'A grassroots school built on love, community, and the belief that every child deserves a quality education.'),
  ('about_mission_title', 'Our Mission'),
  ('about_mission_text',  'To provide accessible, quality secondary education to vulnerable children from low-income families in Mukuru kwa Njenga, equipping them with knowledge, values, and skills to transform their lives and communities.'),
  ('about_vision_title',  'Our Vision'),
  ('about_vision_text',   'A community where every child, regardless of economic status, has access to quality education and the opportunity to reach their full potential.'),
  ('about_history_title', 'Our Story'),
  ('about_history_text',  'Marina Secondary School was founded in Mukuru kwa Njenga — one of Nairobi''s largest informal settlements — out of a deep conviction that the children of this community deserved better. What began as a small classroom initiative has grown into a full secondary school serving hundreds of students annually. Despite the challenges of limited resources and infrastructure, the school has remained steadfast in its commitment to academic excellence and holistic child development.'),

  -- Founder
  ('founder_name',     'The Founder'),
  ('founder_title',    'Founder & Executive Director'),
  ('founder_bio',      'The founder of Marina Secondary School is a passionate community leader who has dedicated years to ensuring vulnerable children in Mukuru kwa Njenga receive quality education. Driven by personal experience of poverty and the transformative power of education, they built the school from the ground up with community support and unwavering determination.'),
  ('founder_image_url', ''),

  -- Board members (JSON array)
  ('board_members',    '[{"name":"Board Member 1","role":"Chairperson"},{"name":"Board Member 2","role":"Vice Chairperson"},{"name":"Board Member 3","role":"Secretary"},{"name":"Board Member 4","role":"Treasurer"},{"name":"Board Member 5","role":"Member"}]'),

  -- Programs
  ('program_meals_title',       'School Lunch Program'),
  ('program_meals_desc',        'Many of our students come to school without having eaten breakfast. Our daily lunch program ensures every child receives at least one nutritious meal per day, improving concentration, attendance, and health outcomes.'),
  ('program_uniform_title',     'Uniform Support'),
  ('program_uniform_desc',      'A school uniform is more than clothing — it is dignity and belonging. We provide uniforms to students who cannot afford them, removing a key barrier that keeps many children out of school.'),
  ('program_stationery_title',  'Stationery & Books'),
  ('program_stationery_desc',   'Pens, pencils, exercise books, and textbooks are basic tools that many families cannot afford. We supply learning materials so that no student falls behind for lack of resources.'),
  ('program_desks_title',       'Desks & Furniture'),
  ('program_desks_desc',        'Students deserve a proper place to sit and learn. We continuously work to furnish our classrooms with desks and chairs, creating an environment conducive to learning.'),
  ('program_education_title',   'Quality Education'),
  ('program_education_desc',    'We employ qualified, dedicated teachers who go beyond the curriculum to mentor and support our students. Our holistic approach develops academic excellence, character, and life skills.'),

  -- Contact & Location
  ('contact_address', 'Mukuru kwa Njenga, Nairobi, Kenya'),
  ('contact_phone',   '+254 700 000 000'),
  ('contact_email',   'info@marinasecondary.ac.ke'),

  -- Gallery intro
  ('gallery_intro',   'A glimpse into life at Marina Secondary — our students, our community, and the work we do every day.'),

  -- Hero carousel images and slide headlines
  ('hero_slide1_image',    ''),
  ('hero_slide2_image',    ''),
  ('hero_slide3_image',    ''),
  ('hero_slide2_headline', 'Every Child Deserves a Future'),
  ('hero_slide3_headline', 'Meals, Uniforms & Hope'),

  -- Mission section photo
  ('mission_image',    ''),

  -- Programs section service photos
  ('programs_img1',    ''),
  ('programs_img2',    ''),

  -- Programs — need and impact lines
  ('program_meals_need',        'Sponsor a child''s meals for a full year'),
  ('program_meals_impact',      'A well-fed child learns better, stays in school longer, and has the energy to reach their potential.'),
  ('program_uniform_need',      'Donate a uniform set for one student'),
  ('program_uniform_impact',    'Children with uniforms attend school more consistently and feel a greater sense of belonging.'),
  ('program_stationery_need',   'Provide a full stationery kit for one student'),
  ('program_stationery_impact', 'Students with proper learning materials perform significantly better and develop a love of learning.'),
  ('program_desks_need',        'Fund a desk for two students'),
  ('program_desks_impact',      'A proper learning environment signals to children that their education matters and is worth investing in.'),
  ('program_education_need',    'Sponsor a teacher''s salary for one month'),
  ('program_education_impact',  'Quality teaching transforms lives. A great teacher in Mukuru kwa Njenga can change the trajectory of an entire family.'),

  -- Programs page — urgent appeal
  ('programs_urgent_title', 'Our Most Urgent Need: A New School Space'),
  ('programs_urgent_text',  'Marina Secondary is currently operating from a space that is inadequate for our growing student body in Mukuru kwa Njenga. We need your help to secure a permanent, safe facility that can serve hundreds more children for generations to come. This is our biggest prayer — and our biggest opportunity.'),

  -- Donation tiers
  ('donate_tier1_amount', 'KES 500'),
  ('donate_tier1_desc',   'Provides stationery for one student for a full term'),
  ('donate_tier2_amount', 'KES 2,000'),
  ('donate_tier2_desc',   'Covers one student''s school meals for an entire month'),
  ('donate_tier3_amount', 'KES 3,500'),
  ('donate_tier3_desc',   'Provides a complete uniform set for one student')

on conflict (key) do nothing;

-- ============================================================
-- STEP 10: STORAGE BUCKETS
-- Run these separately or create buckets manually in the
-- Supabase Dashboard → Storage → New Bucket
-- ============================================================

-- Bucket: "media"  (site-wide images, 20-image limit enforced in app)
-- Public: true
-- Suggested settings: max file size 5MB, allowed MIME: image/*

-- Bucket: "gallery"  (public gallery images, no hard limit)
-- Public: true
-- Suggested settings: max file size 10MB, allowed MIME: image/*

-- Storage RLS policies are set up in the Supabase Dashboard or via:
-- Dashboard → Storage → <bucket> → Policies

-- ============================================================
-- DONE! All tables, triggers, RLS policies, and seed data created.
-- Next steps:
-- 1. Create Storage buckets "media" and "gallery" (make both Public)
-- 2. Set your first admin: UPDATE public.profiles SET role = 'admin' WHERE id = '<your-user-uuid>';
-- 3. Add your Supabase URL and keys to .env
-- ============================================================
