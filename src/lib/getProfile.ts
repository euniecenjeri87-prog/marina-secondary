import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminClient } from './supabaseAdmin';

export type UserProfile = {
  id: string;
  full_name: string | null;
  role: 'admin' | 'editor' | 'viewer';
};

/**
 * Fetches the profile row for a known authenticated user.
 * Always uses the service-role client so the read is never blocked
 * by RLS, regardless of how the calling client authenticates.
 * Pass userId directly when you already have it (avoids a second getUser() call).
 */
export async function getUserProfile(
  _supabase: SupabaseClient,
  userId?: string
): Promise<UserProfile | null> {
  let uid = userId;
  if (!uid) {
    const { data: { user }, error } = await _supabase.auth.getUser();
    if (error || !user) return null;
    uid = user.id;
  }

  const { data: profile, error } = await getAdminClient()
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', uid)
    .single();

  if (error || !profile) return null;
  return profile as UserProfile;
}

/**
 * Convenience: verify the user is authenticated and has one of the allowed roles.
 * Returns the profile on success, null if auth fails or role is not allowed.
 */
export async function getUserRole(
  _supabase: SupabaseClient,
  userId: string
): Promise<'admin' | 'editor' | 'viewer' | null> {
  const { data, error } = await getAdminClient()
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .single();

  if (error || !data) return null;
  return data.role as 'admin' | 'editor' | 'viewer';
}

export async function requireRole(
  supabase: SupabaseClient,
  allowedRoles: Array<'admin' | 'editor' | 'viewer'>,
  userId?: string
): Promise<UserProfile | null> {
  const profile = await getUserProfile(supabase, userId);
  if (!profile) return null;
  if (!allowedRoles.includes(profile.role)) return null;
  return profile;
}
