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
  if (role !== 'admin') {
    return new Response(JSON.stringify({ error: 'Only admins can delete images.' }), { status: 403 });
  }

  let body: { name?: string };
  try { body = await request.json(); }
  catch { return new Response(JSON.stringify({ error: 'Invalid request.' }), { status: 400 }); }

  const { name } = body;
  if (!name || typeof name !== 'string') {
    return new Response(JSON.stringify({ error: 'File name is required.' }), { status: 400 });
  }

  const safeName = name.replace(/[/\\]/g, '');
  const { error } = await getAdminClient().storage.from('media').remove([safeName]);
  if (error) return new Response(JSON.stringify({ error: 'Delete failed.' }), { status: 500 });

  return new Response(JSON.stringify({ success: true }), { status: 200 });
};
