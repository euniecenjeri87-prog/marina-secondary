import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const { name, email, phone, type, message } = body;

    // Validate required fields
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return new Response(JSON.stringify({ error: 'Full name is required.' }), { status: 400 });
    }
    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(JSON.stringify({ error: 'A valid email address is required.' }), { status: 400 });
    }
    if (!message || typeof message !== 'string' || message.trim().length < 5) {
      return new Response(JSON.stringify({ error: 'Message is required.' }), { status: 400 });
    }
    if (!type || !['donor', 'general'].includes(type)) {
      return new Response(JSON.stringify({ error: 'Please select a contact type.' }), { status: 400 });
    }

    // Use service-role client so anyone can insert (bypasses RLS anon restrictions if needed)
    const supabase = createClient(
      import.meta.env.PUBLIC_SUPABASE_URL,
      import.meta.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { error } = await supabase.from('contact_submissions').insert({
      name:    name.trim(),
      email:   email.trim().toLowerCase(),
      phone:   phone?.trim() || null,
      type,
      message: message.trim(),
    });

    if (error) {
      console.error('Contact form DB error:', error);
      return new Response(JSON.stringify({ error: 'Failed to save your message. Please try again.' }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err) {
    console.error('Contact API error:', err);
    return new Response(JSON.stringify({ error: 'Server error. Please try again later.' }), { status: 500 });
  }
};
