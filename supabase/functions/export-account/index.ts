// Builds the signed-in person's data export (AUTH-3) and returns it as a JSON file.
// The user id comes from their own sign-in token, never from the request body.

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

  const me = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: SERVICE_KEY } });
  if (!me.ok) return respond({ error: 'Your sign-in has expired. Sign in again.' }, { status: 401 });
  const user = (await me.json()) as { id?: string; email?: string; phone?: string; created_at?: string };
  if (!user.id) return respond({ error: 'Your sign-in has expired. Sign in again.' }, { status: 401 });

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/export_my_data`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_user: user.id }),
  });
  if (!res.ok) return respond({ error: `Could not build your export (${res.status}).` }, { status: 500 });
  const data = await res.json();

  const file = {
    account: { id: user.id, email: user.email ?? null, phone: user.phone ?? null, created_at: user.created_at ?? null },
    notes: 'Photo and file contents are not included, only their details.',
    ...data,
  };
  return new Response(JSON.stringify(file, null, 2), {
    headers: {
      ...CORS,
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="event-workspace-my-data.json"',
    },
  });
});
