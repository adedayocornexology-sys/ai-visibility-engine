// Integration test: spin up localhost fixture sites, run the real scorer +
// reporter, assert worst-first ordering and a real Hot count. No external egress.
import http from "node:http";
import assert from "node:assert";
import { scoreSite } from "../src/scorer.js";
import { printReport } from "../src/reporter.js";

import { SITES } from "./fixtures.js";

function startServer(routes) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const path = req.url.split("?")[0];
      if (routes[path] !== undefined) {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(routes[path]);
      } else {
        res.writeHead(404);
        res.end("not found");
      }
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function run() {
  const servers = {};
  const urls = {};
  for (const [name, routes] of Object.entries(SITES)) {
    const s = await startServer(routes);
    servers[name] = s;
    urls[name] = `http://127.0.0.1:${s.address().port}/`;
  }

  // Also a deliberately-dead site (connection refused on an unused port).
  const deadProspect = {
    product_name: "DeadCo",
    host: "deadco.test",
    region: "US",
    site_url: "http://127.0.0.1:1/",
  };

  const prospects = [
    { product_name: "Acme Analytics", host: "acme.test", region: "US", segment: "saas", site_url: urls.good },
    { product_name: "MidApp", host: "mid.test", region: "DE", segment: "saas", site_url: urls.mid },
    { product_name: "BadShop", host: "bad.test", region: "GB", segment: "dtc", site_url: urls.bad },
    deadProspect,
  ];

  const scored = [];
  for (const p of prospects) {
    const r = await scoreSite(p);
    scored.push({ ...p, ...r });
  }

  for (const s of Object.values(servers)) s.close();

  const reachable = scored.filter((p) => p.status === "scored");
  const dead = scored.filter((p) => p.status === "dead");

  const byName = Object.fromEntries(scored.map((p) => [p.product_name, p]));

  // ── Assertions ────────────────────────────────────────────────────────────
  assert.equal(byName.DeadCo.status, "dead", "unreachable site must be marked dead");
  assert.equal(dead.length, 1, "exactly one dead site");
  assert.equal(reachable.length, 3, "three reachable sites");

  // GOOD should outscore MID should outscore BAD.
  assert.ok(
    byName["Acme Analytics"].score > byName.MidApp.score,
    `good(${byName["Acme Analytics"].score}) > mid(${byName.MidApp.score})`
  );
  assert.ok(
    byName.MidApp.score > byName.BadShop.score,
    `mid(${byName.MidApp.score}) > bad(${byName.BadShop.score})`
  );

  // GOOD passes everything → 100.
  assert.equal(byName["Acme Analytics"].score, 100, "fully-ready site scores 100");

  // BAD: robots blocks AI bots → that 12pt check must fail.
  assert.equal(byName.BadShop.checks.robots_allows_ai.pass, false, "AI-blocked robots fails check");
  // BAD: two h1s → fail.
  assert.equal(byName.BadShop.checks.h1.pass, false, "two h1s fails check");
  // BAD: empty title → fail.
  assert.equal(byName.BadShop.checks.title.pass, false, "empty title fails check");

  // Worst-first ordering via the reporter.
  const config = { SCORE_THRESHOLD: 55 };
  const summary = printReport({
    date: "TEST",
    counts: { fixtures: 4 },
    scored,
    dead: dead.length,
    prospects: reachable,
    config,
  });

  // Ranked ascending — first entry is the lowest score (hottest).
  assert.equal(summary.ranked[0].product_name, "BadShop", "worst-first puts BadShop on top");
  assert.ok(summary.hotCount >= 1, "at least one hot prospect under threshold");

  console.log("ALL TESTS PASSED ✓");
  console.log(
    `scores: good=${byName["Acme Analytics"].score} mid=${byName.MidApp.score} bad=${byName.BadShop.score} | hot=${summary.hotCount}`
  );
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
