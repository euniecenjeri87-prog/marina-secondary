import { createClient } from '@supabase/supabase-js';

// Service role client — bypasses RLS, SERVER USE ONLY
// Never import this in any file that gets bundled to the browser
export function getAdminClient() {
  return createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
