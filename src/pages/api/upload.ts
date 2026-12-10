import type { APIRoute } from 'astro';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { getAdminClient } from '../../lib/supabaseAdmin';
import { getUserRole } from '../../lib/getProfile';

export const prerender = false;

const IMAGE_LIMIT = 20;
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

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

  // 1. Confirm the session is valid
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorised.' }), { status: 401 });
  }

  // 2. Fetch role via admin client (bypasses RLS — anon client unreliable in API routes)
  const role = await getUserRole(supabase, user.id);
  if (!role || !['admin', 'editor'].includes(role)) {
    return new Response(JSON.stringify({ error: 'Insufficient permissions.' }), { status: 403 });
  }

  const adminClient = getAdminClient();

  // 3. Enforce image limit
  const { data: existing } = await adminClient.storage
    .from('media').list('', { limit: IMAGE_LIMIT + 1 });
  const currentCount = (existing ?? []).filter(f => !f.name.startsWith('.')).length;
  if (currentCount >= IMAGE_LIMIT) {
    return new Response(
      JSON.stringify({ error: `Image limit of ${IMAGE_LIMIT} reached. Delete an image before uploading.` }),
      { status: 400 }
    );
  }

  let formData: FormData;
  try { formData = await request.formData(); }
  catch { return new Response(JSON.stringify({ error: 'Invalid request.' }), { status: 400 }); }

  const file = formData.get('file') as File | null;
  if (!file || typeof file === 'string') {
    return new Response(JSON.stringify({ error: 'No file provided.' }), { status: 400 });
  }
  if (!file.type.startsWith('image/')) {
    return new Response(JSON.stringify({ error: 'Only image files are allowed.' }), { status: 400 });
  }
  if (file.size > MAX_SIZE_BYTES) {
    return new Response(JSON.stringify({ error: 'File too large. Maximum size is 5 MB.' }), { status: 400 });
  }

  const ext      = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const arrayBuffer = await file.arrayBuffer();

  const { error: uploadError } = await adminClient.storage
    .from('media')
    .upload(fileName, arrayBuffer, { contentType: file.type, upsert: false });

  if (uploadError) {
    return new Response(JSON.stringify({ error: 'Upload failed: ' + uploadError.message }), { status: 500 });
  }

  const { data: { publicUrl } } = adminClient.storage.from('media').getPublicUrl(fileName);
  return new Response(JSON.stringify({ url: publicUrl, name: fileName }), { status: 200 });
};
