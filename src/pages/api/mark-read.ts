import type { APIRoute } from 'astro';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';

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

  const body = await request.json();
  const { id } = body;
  if (!id) return new Response(JSON.stringify({ error: 'ID required.' }), { status: 400 });

  const { error } = await supabase
    .from('contact_submissions')
    .update({ read: true })
    .eq('id', id);

  if (error) return new Response(JSON.stringify({ error: 'Failed to update.' }), { status: 500 });
  return new Response(JSON.stringify({ success: true }), { status: 200 });
};
