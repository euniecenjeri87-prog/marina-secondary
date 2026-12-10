import { createClient } from '@supabase/supabase-js';

// Browser-side client — uses anon key, respects RLS
export const supabase = createClient(
  import.meta.env.PUBLIC_SUPABASE_URL,
  import.meta.env.PUBLIC_SUPABASE_ANON_KEY
);
