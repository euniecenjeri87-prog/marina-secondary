import type { APIRoute } from 'astro';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { getAdminClient } from '../../lib/supabaseAdmin';
import { getUserRole } from '../../lib/getProfile';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  const supabase = createServerClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => parseCookieHeader(request.headers.get('Cookie') ?? ''),
        setAll: (cs) => cs.forEach(({ name, value, options }) => cookies.set(name, value, options)),
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: 'Unauthorised.' }), { status: 401 });

  const role = await getUserRole(supabase, user.id);
  if (!role || !['admin', 'editor'].includes(role)) {
    return new Response(JSON.stringify({ error: 'Insufficient permissions.' }), { status: 403 });
  }

  let body: { hero_slide1_image?: string; hero_slide2_image?: string; hero_slide3_image?: string };
  try { body = await request.json(); }
  catch { return new Response(JSON.stringify({ error: 'Invalid request body.' }), { status: 400 }); }

  const updates = [
    { key: 'hero_slide1_image', value: body.hero_slide1_image ?? '' },
    { key: 'hero_slide2_image', value: body.hero_slide2_image ?? '' },
    { key: 'hero_slide3_image', value: body.hero_slide3_image ?? '' },
  ];

  const { error } = await getAdminClient()
    .from('site_content')
    .upsert(updates, { onConflict: 'key' });

  if (error) {
    return new Response(JSON.stringify({ error: 'Failed to save: ' + error.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ success: true }), { status: 200 });
};
