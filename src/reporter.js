import { CHECK_POINTS } from "./scorer.js";

function pad(str, n) {
  str = String(str ?? "");
  return str.length > n ? str.slice(0, n - 1) + "…" : str.padEnd(n);
}

// Print the HARVEST REPORT (CLAUDE.md §2).
export function printReport({ date, counts, scored, dead, prospects, config }) {
  const reachable = prospects.length;
  const hot = prospects.filter((p) => p.score <= config.SCORE_THRESHOLD);
  const sourceLine = Object.entries(counts)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
  const totalSourced = Object.values(counts).reduce((a, b) => a + b, 0);

  const lines = [];
  lines.push("");
  lines.push(`HARVEST REPORT ${date}`);
  lines.push(`Sourced:  ${totalSourced} launches  (${sourceLine})`);
  lines.push(`Scored:   ${reachable} reachable   (${dead} dead/unreachable)`);
  lines.push(`Hot:      ${hot.length} prospects (score <= ${config.SCORE_THRESHOLD})`);
  lines.push("");

  // Worst-first: ascending score (lower = hotter lead).
  const ranked = [...prospects].sort((a, b) => a.score - b.score).slice(0, 10);
  lines.push("Top 10 worst-first:  product | site | score | region");
  lines.push("-".repeat(72));
  if (ranked.length === 0) {
    lines.push("(no reachable prospects this run)");
  } else {
    for (const p of ranked) {
      lines.push(
        `${pad(p.product_name || p.host, 28)} | ${pad(p.host, 24)} | ${pad(p.score, 3)} | ${p.region}`
      );
    }
  }
  lines.push("");

  console.log(lines.join("\n"));
  return { hotCount: hot.length, reachable, totalSourced, ranked };
}

// Optional verbose per-check dump for the top prospect — supports §14 fresh-eyes pass.
export function printTopBreakdown(prospects) {
  if (prospects.length === 0) return;
  const top = [...prospects].sort((a, b) => a.score - b.score)[0];
  console.log(`Breakdown for hottest prospect: ${top.product_name || top.host} (${top.site_url})`);
  console.log(`Score ${top.score}/100\n`);
  for (const key of Object.keys(CHECK_POINTS)) {
    const c = top.checks[key];
    if (!c) continue;
    const mark = c.pass ? "PASS" : "FAIL";
    console.log(`  [${mark}] ${key.padEnd(18)} ${c.points}pts`);
  }
  console.log("");
}
