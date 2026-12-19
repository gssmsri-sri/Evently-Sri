// Deletes the account of the person who calls it. The user id comes from their own sign-in
// token, never from the request body, so nobody can delete someone else's account.
// Their profile is removed with the account. Events they created stay, with no creator name.

// Set the ALLOWED_ORIGIN secret to the app's address (for example https://app.example.com). Without it, any site may call.
const CORS = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

function respond(body: unknown, init: { status?: number } = {}): Response {
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  // Browsers send an OPTIONS preflight before the real request; it must get CORS headers.
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS });
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth) return respond({ error: 'Sign in first.' }, { status: 401 });

  // Ask Supabase Auth who this token belongs to.
  const me = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: SERVICE_KEY } });
  if (!me.ok) return respond({ error: 'Your sign-in has expired. Sign in again.' }, { status: 401 });
  const userId = ((await me.json()) as { id?: string }).id;
  if (!userId) return respond({ error: 'Your sign-in has expired. Sign in again.' }, { status: 401 });

  const del = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  if (!del.ok) return respond({ error: `Could not delete the account (${del.status}).` }, { status: 500 });
  return respond({ deleted: true });
});
