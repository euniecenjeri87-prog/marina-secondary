import { defineMiddleware } from 'astro:middleware';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { getUserProfile } from './lib/getProfile';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = new URL(context.request.url);

  // Create the Supabase SSR client and attach to locals
  const supabase = createServerClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => parseCookieHeader(context.request.headers.get('Cookie') ?? ''),
        setAll: (cookiesToSet) =>
          cookiesToSet.forEach(({ name, value, options }) =>
            context.cookies.set(name, value, options)
          ),
      },
    }
  );

  context.locals.supabase = supabase;

  // Protect all /dashboard/* routes
  if (pathname.startsWith('/dashboard')) {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return context.redirect('/login');
    }

    context.locals.user = user;
    context.locals.profile = await getUserProfile(supabase, user.id);
  }

  return next();
});
