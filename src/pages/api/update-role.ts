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
    return new Response(JSON.stringify({ error: 'Admin access required.' }), { status: 403 });
  }

  const body = await request.json();
  const { userId, role: newRole } = body;

  if (!userId || !newRole || !['admin', 'editor', 'viewer'].includes(newRole)) {
    return new Response(JSON.stringify({ error: 'Invalid request.' }), { status: 400 });
  }
  if (userId === user.id) {
    return new Response(JSON.stringify({ error: 'You cannot change your own role.' }), { status: 400 });
  }

  const { error } = await getAdminClient()
    .from('profiles').update({ role: newRole }).eq('id', userId);
  if (error) return new Response(JSON.stringify({ error: 'Failed to update role.' }), { status: 500 });

  return new Response(JSON.stringify({ success: true }), { status: 200 });
};
