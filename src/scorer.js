import { fetchText, isReachable } from "./http.js";

// Scorecard weights — must total 100 (CLAUDE.md §6).
export const CHECK_POINTS = {
  title: 8,
  meta_description: 8,
  open_graph: 8,
  json_ld: 12,
  h1: 6,
  semantic_html: 8,
  form_labels: 6,
  sitemap: 8,
  robots_txt: 4,
  robots_allows_ai: 12,
  llms_txt: 10,
  agents_json: 10,
};

const AI_BOTS = ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended", "anthropic-ai", "CCBot"];

// ── HTML checks (need raw page body) ────────────────────────────────────────

function checkTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const text = m ? m[1].replace(/\s+/g, " ").trim() : "";
  // Descriptive = present, non-empty, more than a single short word.
  return { pass: !!text && text.length >= 5, detail: text || null };
}

function checkMetaDescription(html) {
  const m = html.match(
    /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i
  ) || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const text = m ? m[1].trim() : "";
  return { pass: text.length > 0, detail: text || null };
}

function hasMetaProperty(html, prop) {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`,
    "i"
  );
  const m = html.match(re) || html.match(re2);
  return m && m[1].trim().length > 0;
}

function checkOpenGraph(html) {
  const title = hasMetaProperty(html, "og:title");
  const desc = hasMetaProperty(html, "og:description");
  return { pass: title && desc, detail: { og_title: !!title, og_description: !!desc } };
}

function checkJsonLd(html) {
  const matches = html.match(/<script[^>]+type=["']application\/ld\+json["']/gi) || [];
  return { pass: matches.length >= 1, detail: { blocks: matches.length } };
}

function checkH1(html) {
  const matches = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/gi) || [];
  const texts = matches
    .map((m) => m.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // Exactly one meaningful <h1>.
  return { pass: texts.length === 1 && texts[0].length >= 2, detail: { count: texts.length } };
}

function checkSemanticHtml(html) {
  const found = ["main", "article", "nav", "header", "section", "footer"].filter((tag) =>
    new RegExp(`<${tag}[\\s>]`, "i").test(html)
  );
  return { pass: found.length > 0, detail: { tags: found } };
}

function checkFormLabels(html) {
  const inputs = html.match(/<input\b[^>]*>/gi) || [];
  // Only count user-facing inputs (skip hidden/submit/button).
  const relevant = inputs.filter((i) => !/type=["'](hidden|submit|button|image|reset)["']/i.test(i));
  if (relevant.length === 0) {
    return { pass: true, detail: { forms: false, note: "no forms — full points" } };
  }
  const labelFor = (html.match(/<label\b[^>]*\bfor=["'][^"']+["']/gi) || []).length;
  const wrappedLabels = (html.match(/<label\b[^>]*>[\s\S]*?<input/gi) || []).length;
  const ariaLabelled = relevant.filter((i) =>
    /aria-label(?:ledby)?=["'][^"']+["']/i.test(i)
  ).length;
  const covered = labelFor + wrappedLabels + ariaLabelled;
  return {
    pass: covered >= relevant.length,
    detail: { inputs: relevant.length, labelled: covered },
  };
}

// ── File / header checks (cheap, run anywhere) ──────────────────────────────

function checkRobotsAllowsAI(robotsBody) {
  if (!robotsBody) return { pass: false, detail: { reason: "no robots.txt" } };
  const blocked = [];
  // Parse per user-agent group; flag any AI bot with a root Disallow.
  const lines = robotsBody.split(/\r?\n/).map((l) => l.replace(/#.*$/, "").trim());
  let activeAgents = [];
  let appliesToAI = false;
  for (const line of lines) {
    const ua = line.match(/^user-agent:\s*(.+)$/i);
    if (ua) {
      const agent = ua[1].trim();
      activeAgents = [agent];
      appliesToAI =
        agent === "*" || AI_BOTS.some((b) => b.toLowerCase() === agent.toLowerCase());
      continue;
    }
    const dis = line.match(/^disallow:\s*(.*)$/i);
    if (dis && appliesToAI) {
      const path = dis[1].trim();
      if (path === "/" ) {
        for (const a of activeAgents) {
          if (a === "*" || AI_BOTS.some((b) => b.toLowerCase() === a.toLowerCase())) {
            if (!blocked.includes(a)) blocked.push(a);
          }
        }
      }
    }
  }
  return { pass: blocked.length === 0, detail: { blocked } };
}

// ── Orchestrate one site ────────────────────────────────────────────────────

export async function scoreSite(prospect) {
  const base = new URL(prospect.site_url);
  const origin = `${base.protocol}//${base.host}`;

  // Reachability gate (§6): non-200 homepage → dead.
  const home = await fetchText(prospect.site_url, { timeoutMs: 12000 });
  if (!home.ok || home.status !== 200 || !home.body) {
    return { status: "dead", score: null, http_status: home.status, checks: {} };
  }
  const html = home.body;

  // Fetch the four auxiliary files in parallel.
  const [robotsRes, sitemapRes, llmsRes, agentsRes] = await Promise.all([
    fetchText(`${origin}/robots.txt`, { timeoutMs: 8000 }),
    isReachable(`${origin}/sitemap.xml`, { timeoutMs: 8000 }),
    isReachable(`${origin}/llms.txt`, { timeoutMs: 8000 }),
    isReachable(`${origin}/agents.json`, { timeoutMs: 8000 }),
  ]);

  const robotsExists = robotsRes.ok && robotsRes.status === 200 && robotsRes.body.trim().length > 0;

  const results = {
    title: checkTitle(html),
    meta_description: checkMetaDescription(html),
    open_graph: checkOpenGraph(html),
    json_ld: checkJsonLd(html),
    h1: checkH1(html),
    semantic_html: checkSemanticHtml(html),
    form_labels: checkFormLabels(html),
    sitemap: { pass: sitemapRes.ok, detail: { status: sitemapRes.status } },
    robots_txt: { pass: robotsExists, detail: { status: robotsRes.status } },
    robots_allows_ai: robotsExists
      ? checkRobotsAllowsAI(robotsRes.body)
      : { pass: false, detail: { reason: "no robots.txt" } },
    llms_txt: { pass: llmsRes.ok, detail: { status: llmsRes.status } },
    agents_json: { pass: agentsRes.ok, detail: { status: agentsRes.status } },
  };

  let score = 0;
  const checks = {};
  for (const [key, points] of Object.entries(CHECK_POINTS)) {
    const r = results[key] || { pass: false };
    if (r.pass) score += points;
    checks[key] = { pass: r.pass, points, ...(r.detail ? { detail: r.detail } : {}) };
  }

  return { status: "scored", score, http_status: 200, checks };
}
