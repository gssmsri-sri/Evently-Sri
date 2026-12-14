// Sends invitation emails (kind 'invite', queued when someone is invited) and reminder emails
// (kind 'reminder', to invitees who have not answered yet). Called every minute by pg_cron.
// Each reminder gets a NEW invitation link: the database keeps only a hash of the link, so the old one
// cannot be sent again. The new hash is stored first, then the email goes out.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_KEY = Deno.env.get('RESEND_API_KEY')!;
const FROM = Deno.env.get('EMAIL_FROM') ?? 'Event Workspace <onboarding@resend.dev>';
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://event-workspace-supabase.vercel.app').replace(/\/$/, '');

interface Row {
  id: string;
  invitation_id: string;
  to_email: string;
  invitee_name: string | null;
  event_title: string | null;
  kind: 'invite' | 'reminder';
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// Same format as private.new_token(): 64 lower-case hex characters.
function newToken(): string {
  return (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '');
}

// Same as private.hash_token(): SHA-256 of the token, in hex.
async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function rpc(fn: string, body: unknown): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

Deno.serve(async () => {
  const claimed = await rpc('claim_invitation_reminders', { p_limit: 20 });
  if (!claimed.ok) return new Response(await claimed.text(), { status: 500 });
  const rows = (await claimed.json()) as Row[];

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    let ok = false;
    let error: string | null = null;
    try {
      const token = newToken();
      const tokenHash = await hashToken(token);
      const stored = await rpc('set_invitation_token', { p_invitation: r.invitation_id, p_token_hash: tokenHash });
      const storedOk = stored.ok && (await stored.json()) === true;
      if (!storedOk) {
        error = 'The invitation was revoked or removed';
      } else {
        const name = r.invitee_name?.trim() || 'there';
        const event = r.event_title ?? 'an event';
        const url = `${APP_URL}/i/${token}`;
        const lead = r.kind === 'invite'
          ? `You are invited to ${event}. Please let the host know if you can come.`
          : `This is a reminder that you are invited to ${event}. Please let the host know if you can come.`;
        const subject = r.kind === 'invite' ? `You are invited to ${event}` : `Reminder: you are invited to ${event}`;
        const text = `Hi ${name},\n\n${lead}\n\nReply here: ${url}`;
        const html = `<p>Hi ${esc(name)},</p>
<p>${esc(lead)}</p>
<p><a href="${esc(url)}">Reply to the invitation</a></p>`;
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_KEY}`,
            'Content-Type': 'application/json',
            // Keyed on the new link, so a retry with a new link is a new email.
            'Idempotency-Key': `inv-${r.id}-${tokenHash.slice(0, 16)}`,
          },
          body: JSON.stringify({ from: FROM, to: [r.to_email], subject, html, text }),
        });
        ok = res.ok;
        if (!ok) error = `Resend ${res.status}: ${await res.text()}`;
      }
    } catch (e) {
      error = `Network error: ${(e as Error).message}`;
    }
    await rpc('finish_invitation_reminder', { p_id: r.id, p_ok: ok, p_error: error });
    if (ok) sent++;
    else failed++;
  }
  return Response.json({ claimed: rows.length, sent, failed });
});
