import type { APIRoute } from 'astro';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { getAdminClient } from '../../lib/supabaseAdmin';
import { getUserRole } from '../../lib/getProfile';

export const prerender = false;

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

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

  let formData: FormData;
  try { formData = await request.formData(); }
  catch { return new Response(JSON.stringify({ error: 'Invalid request.' }), { status: 400 }); }

  const file    = formData.get('file') as File | null;
  const caption = (formData.get('caption') as string)?.trim() || null;
  const sort    = parseInt(formData.get('sort_order') as string) || 0;

  if (!file || typeof file === 'string') {
    return new Response(JSON.stringify({ error: 'No file provided.' }), { status: 400 });
  }
  if (!file.type.startsWith('image/')) {
    return new Response(JSON.stringify({ error: 'Only image files are allowed.' }), { status: 400 });
  }
  if (file.size > MAX_SIZE_BYTES) {
    return new Response(JSON.stringify({ error: 'File too large. Maximum size is 10 MB.' }), { status: 400 });
  }

  const ext         = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
  const storagePath = `${crypto.randomUUID()}.${ext}`;
  const arrayBuffer = await file.arrayBuffer();
  const adminClient = getAdminClient();

  const { error: uploadError } = await adminClient.storage
    .from('gallery')
    .upload(storagePath, arrayBuffer, { contentType: file.type, upsert: false });

  if (uploadError) {
    return new Response(JSON.stringify({ error: 'Upload failed: ' + uploadError.message }), { status: 500 });
  }

  const { data: { publicUrl } } = adminClient.storage.from('gallery').getPublicUrl(storagePath);

  const { error: dbError } = await adminClient.from('gallery_images').insert({
    url: publicUrl,
    storage_path: storagePath,
    caption,
    sort_order: sort,
  });

  if (dbError) {
    await adminClient.storage.from('gallery').remove([storagePath]);
    return new Response(JSON.stringify({ error: 'Failed to save image record.' }), { status: 500 });
  }

  return new Response(JSON.stringify({ url: publicUrl }), { status: 200 });
};
