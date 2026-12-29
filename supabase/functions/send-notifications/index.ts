// Sends queued notification emails through Resend.
// Called every minute by pg_cron (see migration 20261207210000_email_schedule.sql).
// Reads the queue with claim_email_notifications() and records each result with finish_email_notification().

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_KEY = Deno.env.get('RESEND_API_KEY')!;
const FROM = Deno.env.get('EMAIL_FROM') ?? 'Event Workspace <onboarding@resend.dev>';
const APP_URL = (Deno.env.get('APP_URL') ?? 'https://event-workspace-supabase.vercel.app').replace(/\/$/, '');

interface Row {
  id: string;
  to_email: string;
  display_name: string | null;
  type: string;
  link: string;
  data: Record<string, unknown> | null;
  event_title: string | null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// One line per notification type. Add or reword here; no other code changes are needed.
function sentence(type: string, event: string): string {
  const e = event || 'your event';
  const map: Record<string, string> = {
    invitation: `You have been invited to ${e}`,
    rsvp_received: `Someone replied to ${e}`,
    rsvp_reminder: `Please reply to ${e}`,
    mention: `You were mentioned in ${e}`,
    task_assigned: `A task was assigned to you in ${e}`,
    task_declined: `A task was declined in ${e}`,
    task_claimed: `Someone took a task in ${e}`,
    task_due: `A task is due soon in ${e}`,
    task_overdue: `A task is overdue in ${e}`,
    tasks_unassigned: `Some tasks in ${e} need a new owner`,
    event_changed: `${e} has been updated`,
    event_postponed: `${e} has been postponed`,
    event_cancelled: `${e} has been cancelled`,
    event_starting: `${e} is starting soon`,
    event_reminder: `Reminder: ${e} is coming up`,
    join_request: `Someone asked to join ${e}`,
    removal_request: `A removal request was made in ${e}`,
    report: `A report was made in ${e}`,
    deletion_scheduled: `${e} is scheduled for deletion`,
  };
  return map[type] ?? `There is an update in ${e}`;
}

function render(r: Row) {
  const name = r.display_name?.trim() || 'there';
  const event = r.event_title ?? '';
  const subject = sentence(r.type, event);
  const url = `${APP_URL}${r.link.startsWith('/') ? r.link : `/${r.link}`}`;
  const settings = `${APP_URL}/profile`;
  const text = `Hi ${name},\n\n${subject}.\n\nOpen it: ${url}\n\nChange which emails you get: ${settings}`;
  const html = `<p>Hi ${esc(name)},</p>
<p>${esc(subject)}.</p>
<p><a href="${esc(url)}">Open in Event Workspace</a></p>
<p style="color:#675c63;font-size:13px">You get these emails because email notifications are on in your profile. <a href="${esc(settings)}">Change your email settings</a>.</p>`;
  return { subject, text, html };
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
  const claimed = await rpc('claim_email_notifications', { p_limit: 25 });
  if (!claimed.ok) return new Response(await claimed.text(), { status: 500 });
  const rows = (await claimed.json()) as Row[];

  let sent = 0;
  let failed = 0;
  for (const r of rows) {
    const msg = render(r);
    let ok = false;
    let error: string | null = null;
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_KEY}`,
          'Content-Type': 'application/json',
          // Same key on a retry, so Resend never sends one notification twice.
          'Idempotency-Key': r.id,
        },
        body: JSON.stringify({ from: FROM, to: [r.to_email], subject: msg.subject, html: msg.html, text: msg.text }),
      });
      ok = res.ok;
      if (!ok) error = `Resend ${res.status}: ${await res.text()}`;
    } catch (e) {
      error = `Network error: ${(e as Error).message}`;
    }
    await rpc('finish_email_notification', { p_id: r.id, p_ok: ok, p_error: error });
    if (ok) sent++;
    else failed++;
  }
  return Response.json({ claimed: rows.length, sent, failed });
});
