// Supabase Edge Function: soldier-account
//
// Creates, resets or deletes a soldier login. The browser never sees the
// service-role key: it calls this function with the admin's own access token,
// the function checks the caller's profile, and only then talks to Auth.
//
// Deploy:  supabase functions deploy soldier-account
// The function has no secrets in the repository. Supabase injects
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY at runtime.

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const EMAIL_DOMAIN = 'toranut.local';

type Action = 'create' | 'reset' | 'delete';

interface Body {
  action?: Action;
  personalNumber?: string;
  soldierId?: string;
  userId?: string;
  password?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceKey) {
    return json({ error: 'server is missing Supabase environment variables' }, 500);
  }

  const authorization = req.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) {
    return json({ error: 'missing access token' }, 401);
  }

  // Identify the caller with his own token. RLS lets a signed-in user read
  // only his own profile row, which is all the admin check needs: no elevated
  // table access is required to confirm who is calling.
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData.user) return json({ error: 'not signed in' }, 401);

  const { data: profile, error: profileError } = await caller
    .from('profiles')
    .select('role')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (profileError) return json({ error: profileError.message }, 500);
  if (!profile || profile.role !== 'admin') return json({ error: 'admin only' }, 403);

  // The service role is only used for Auth admin operations below. Profile rows
  // are readable by the admin through RLS, and the login is linked to its
  // roster row by personal number when `soldier_id` cannot be written.
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return json({ error: 'invalid JSON body' }, 400);
  }

  if (body.action === 'create') {
    const digits = String(body.personalNumber ?? '').replace(/\D/g, '');
    const password = String(body.password ?? '');
    if (digits.length < 5) return json({ error: 'personal number needs at least 5 digits' }, 400);
    if (password.length < 6) return json({ error: 'password needs at least 6 characters' }, 400);

    const email = `${digits}@${EMAIL_DOMAIN}`;
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { personal_number: digits },
    });
    if (createError || !created.user) {
      return json({ error: createError?.message ?? 'could not create the login' }, 400);
    }

    // The trigger already inserted the profile with the personal number. Link
    // it to the roster row as a convenience; the app also matches by personal
    // number, so a missing table privilege for the service role must not fail
    // the account creation.
    const { error: linkError } = await admin
      .from('profiles')
      .update({ soldier_id: body.soldierId ?? null, personal_number: digits })
      .eq('user_id', created.user.id);

    if (linkError) {
      return json({ userId: created.user.id, linked: false, linkWarning: linkError.message });
    }
    return json({ userId: created.user.id, linked: true });
  }

  if (body.action === 'reset') {
    const password = String(body.password ?? '');
    if (password.length < 6) return json({ error: 'password needs at least 6 characters' }, 400);
    if (!body.userId) return json({ error: 'userId is required' }, 400);

    const { error } = await admin.auth.admin.updateUserById(body.userId, { password });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  if (body.action === 'delete') {
    if (!body.userId) return json({ error: 'userId is required' }, 400);
    const { error } = await admin.auth.admin.deleteUser(body.userId);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: 'unknown action' }, 400);
});
