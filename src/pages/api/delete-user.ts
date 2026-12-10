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
  const { userId } = body;
  if (!userId) return new Response(JSON.stringify({ error: 'User ID required.' }), { status: 400 });
  if (userId === user.id) {
    return new Response(JSON.stringify({ error: 'You cannot delete your own account.' }), { status: 400 });
  }

  const { error } = await getAdminClient().auth.admin.deleteUser(userId);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  return new Response(JSON.stringify({ success: true }), { status: 200 });
};
