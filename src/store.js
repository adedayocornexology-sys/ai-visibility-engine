// Supabase persistence — only loaded when DRY_RUN=false (§7).
// Lazy-imports @supabase/supabase-js so the DRY_RUN path needs zero infra.

export async function persistProspects(prospects, config) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    throw new Error(
      "DRY_RUN=false but SUPABASE_URL / SUPABASE_SERVICE_KEY are not set. " +
        "Set them in .env or run with DRY_RUN=true for console-only output."
    );
  }

  let createClient;
  try {
    ({ createClient } = await import("@supabase/supabase-js"));
  } catch {
    throw new Error(
      "@supabase/supabase-js is not installed. Run `npm install` first, " +
        "or use DRY_RUN=true to skip persistence."
    );
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const rows = prospects.map((p) => ({
    source: p.source,
    source_url: p.source_url,
    founder_handle: p.founder_handle,
    product_name: p.product_name,
    site_url: p.site_url,
    region: p.region,
    segment: p.segment,
    score: p.score,
    checks: p.checks,
    status: p.status === "dead" ? "dead" : "scored",
  }));

  // Upsert on site_url so re-runs don't duplicate (§7).
  const { data, error } = await supabase
    .from("prospects")
    .upsert(rows, { onConflict: "site_url" })
    .select("id");

  if (error) throw new Error(`Supabase upsert failed: ${error.message}`);
  return { upserted: data?.length ?? rows.length };
}
