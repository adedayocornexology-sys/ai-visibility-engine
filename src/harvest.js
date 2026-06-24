import { loadConfig } from "./config.js";
import { sourceLaunches } from "./sourcer.js";
import { extractAll } from "./extractor.js";
import { scoreSite } from "./scorer.js";
import { pool } from "./http.js";
import { printReport, printTopBreakdown } from "./reporter.js";
import { persistProspects } from "./store.js";

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function main() {
  const config = loadConfig();
  const verbose = process.argv.includes("--verbose") || process.env.VERBOSE === "true";

  console.error(
    `[harvest] segment=${config.TARGET_SEGMENT} regions=${config.TARGET_REGIONS.join(",")} ` +
      `threshold<=${config.SCORE_THRESHOLD} dry_run=${config.DRY_RUN} max=${config.MAX_LEADS_PER_RUN}`
  );

  // 1) Source
  console.error("[harvest] sourcing warm feeds…");
  const { launches, counts } = await sourceLaunches();
  console.error(`[harvest] sourced ${launches.length} raw launches`);

  // 2) Extract + dedupe, cap at MAX_LEADS_PER_RUN
  let prospects = extractAll(launches, config).slice(0, config.MAX_LEADS_PER_RUN);
  console.error(`[harvest] ${prospects.length} usable sites after extract/dedupe`);

  // 3) Score (bounded concurrency — polite, §13)
  console.error("[harvest] scoring sites…");
  let done = 0;
  const scoredResults = await pool(
    prospects,
    async (p) => {
      const result = await scoreSite(p);
      done++;
      if (done % 10 === 0) console.error(`[harvest]   scored ${done}/${prospects.length}`);
      return { ...p, ...result };
    },
    6
  );

  const reachable = scoredResults.filter((p) => p.status === "scored");
  const dead = scoredResults.filter((p) => p.status === "dead");

  // 4) Report
  printReport({
    date: today(),
    counts,
    scored: scoredResults,
    dead: dead.length,
    prospects: reachable,
    config,
  });

  if (verbose) printTopBreakdown(reachable);

  // 5) Store (only when DRY_RUN=false)
  if (config.DRY_RUN) {
    console.error("[harvest] DRY_RUN=true → console only, nothing persisted.");
  } else {
    console.error("[harvest] DRY_RUN=false → persisting to Supabase…");
    // Persist reachable (scored) + dead, so dead URLs aren't re-scored endlessly.
    const toPersist = scoredResults.filter((p) => p.status === "scored" || p.status === "dead");
    const { upserted } = await persistProspects(toPersist, config);
    console.error(`[harvest] persisted ${upserted} rows.`);
  }
}

main().catch((err) => {
  console.error("[harvest] fatal:", err);
  process.exit(1);
});
