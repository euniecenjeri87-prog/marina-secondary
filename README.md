# Marina Secondary School — Website & CMS

A community-based school website for **Marina Secondary** in Mukuru kwa Njenga, Nairobi, with a full content management system for staff to update the site without developer help.

Built with **Astro 4** (hybrid SSR) + **Supabase** (Auth, Database, Storage).

---

## Prerequisites

- Node.js 18 or higher
- A [Supabase](https://supabase.com) project (free tier works)

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```
PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
```

Find these in your Supabase project: **Settings → API**.

> ⚠️ Never commit `.env` to git. The service role key bypasses all security — keep it secret.

---

## Supabase Setup (One-time)

### 1. Run the SQL migration

1. Open your Supabase project → **SQL Editor** → **New query**
2. Paste the entire contents of `supabase/migrations/001_initial_schema.sql`
3. Click **Run**

This creates all tables, RLS policies, triggers, and seed data.

### 2. Create Storage Buckets

In Supabase Dashboard → **Storage → New bucket**:

| Bucket name | Public | Max file size |
|-------------|--------|---------------|
| `media`     | ✅ Yes  | 5 MB          |
| `gallery`   | ✅ Yes  | 10 MB         |

### 3. Create your first Admin user

1. In Supabase Dashboard → **Authentication → Users → Invite user**
2. Enter your email and send the invite
3. Accept the invite (sets your password)
4. In **SQL Editor**, run:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE id = '<your-user-uuid>';
   ```
   (Find your UUID in Authentication → Users)

---

## Local Development

```bash
# Install dependencies
npm install

# Start the dev server
npm run dev
```

Open [http://localhost:4321](http://localhost:4321)

Dashboard: [http://localhost:4321/dashboard](http://localhost:4321/dashboard)

---

## Build for Production

```bash
npm run build
```

Output goes to `dist/`. Run with:

```bash
node dist/server/entry.mjs
```

Set the `HOST` and `PORT` environment variables as needed:
```bash
PORT=3000 node dist/server/entry.mjs
```

---

## Deployment

This project uses `@astrojs/node` in standalone mode — it runs as a standard Node.js server.

**Recommended hosting options:**
- [Railway](https://railway.app) — drag and drop, automatic deploys
- [Render](https://render.com) — free tier available
- [DigitalOcean App Platform](https://www.digitalocean.com/products/app-platform)
- Any VPS with Node.js (PM2 recommended for process management)

**Environment variables** must be set on your hosting platform (same as `.env`).

---

## Dashboard Features

| Feature | Admin | Editor | Viewer |
|---------|-------|--------|--------|
| View dashboard | ✅ | ✅ | ✅ |
| Edit page content | ✅ | ✅ | 👁️ read only |
| Create / edit blog posts | ✅ | ✅ | ❌ |
| Delete blog posts | ✅ | ❌ | ❌ |
| Upload media images (20 max) | ✅ | ✅ | ❌ |
| Delete media images | ✅ | ❌ | ❌ |
| Manage gallery photos | ✅ | ✅ | 👁️ read only |
| Update payment details | ✅ | ✅ | 👁️ read only |
| View submissions | ✅ | ✅ | ✅ |
| Delete submissions | ✅ | ❌ | ❌ |
| Invite & manage users | ✅ | ❌ | ❌ |

---

## Project Structure

```
src/
├── env.d.ts              # TypeScript types for Astro locals
├── middleware.ts         # Auth guard for /dashboard/*
├── lib/
│   ├── supabase.ts       # Browser client
│   ├── supabaseServer.ts # SSR client (cookie-based)
│   ├── supabaseAdmin.ts  # Service role client (server only)
│   └── getProfile.ts     # Fetch user role from profiles table
├── layouts/
│   ├── BaseLayout.astro  # Public site layout
│   └── DashboardLayout.astro
├── components/public/    # Navbar, Footer
├── pages/
│   ├── index.astro       # Home
│   ├── about.astro
│   ├── programs.astro
│   ├── contact.astro
│   ├── gallery.astro
│   ├── blog/
│   ├── login.astro
│   ├── dashboard/        # All CMS pages
│   └── api/              # API endpoints
└── styles/global.css
```

---

## Updating Your Supabase URL in Production

If you change your Supabase project, update `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` in your hosting platform's environment variables and redeploy.

---

## Support

For technical help, contact your developer or raise a GitHub issue.
