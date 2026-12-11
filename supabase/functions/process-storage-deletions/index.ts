// Deletes files that the database has queued for removal (private.storage_deletion_queue).
// Called every five minutes by pg_cron (migration 20261210110000_cleanup_jobs.sql).

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

interface Item { id: number; bucket: string; path: string }

async function rpc(fn: string, body: unknown): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// Storage bulk delete: removes the listed object paths in one bucket. Missing objects are not an error.
async function removeFromBucket(bucket: string, paths: string[]): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}`, {
    method: 'DELETE',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!res.ok) throw new Error(`Storage ${res.status} for ${bucket}: ${await res.text()}`);
}

Deno.serve(async () => {
  const claimed = await rpc('claim_storage_deletions', { p_limit: 200 });
  if (!claimed.ok) return new Response(await claimed.text(), { status: 500 });
  const items = (await claimed.json()) as Item[];

  // Group paths by bucket; only mark rows done when their bucket delete succeeded.
  const byBucket = new Map<string, Item[]>();
  for (const it of items) byBucket.set(it.bucket, [...(byBucket.get(it.bucket) ?? []), it]);

  const done: number[] = [];
  const errors: string[] = [];
  for (const [bucket, group] of byBucket) {
    try {
      await removeFromBucket(bucket, group.map((g) => g.path));
      done.push(...group.map((g) => g.id));
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  if (done.length) await rpc('finish_storage_deletions', { p_ids: done });
  return Response.json({ claimed: items.length, deleted: done.length, errors });
});
