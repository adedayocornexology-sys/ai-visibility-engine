import { fetchText } from "./http.js";

// ── Source 1: Hacker News "Show HN" via Algolia (free, no key) ──────────────
const HN_URL =
  "http://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=100";

async function sourceShowHN() {
  const { ok, body } = await fetchText(HN_URL, { timeoutMs: 12000 });
  if (!ok) return [];
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return [];
  }
  const hits = Array.isArray(data.hits) ? data.hits : [];
  return hits
    .filter((h) => h.url) // founder's site is usually the url field
    .map((h) => ({
      source: "show_hn",
      source_url: `https://news.ycombinator.com/item?id=${h.objectID}`,
      founder_handle: h.author || null,
      product_name: cleanShowHnTitle(h.title),
      raw_url: h.url,
      created_at: h.created_at || null,
    }));
}

// "Show HN: Foo – a thing" → "Foo"
function cleanShowHnTitle(title = "") {
  let t = title.replace(/^show\s*hn:?\s*/i, "").trim();
  // Take the part before the first dash/colon separator as the product name.
  const sep = t.split(/\s+[–—\-:|]\s+/)[0];
  return (sep || t).trim() || t;
}

// ── Source 2: Reddit public JSON (descriptive UA required) ──────────────────
const REDDIT_SUBS = [
  { sub: "SaaS", source: "reddit_saas" },
  { sub: "SideProject", source: "reddit_sideproject" },
  { sub: "roastmystartup", source: "reddit_roastmystartup" },
  { sub: "startups", source: "reddit_startups" },
];

async function sourceSubreddit({ sub, source }) {
  const url = `https://www.reddit.com/r/${sub}/new.json?limit=50`;
  const { ok, body } = await fetchText(url, { timeoutMs: 12000 });
  if (!ok) return [];
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return [];
  }
  const children = data?.data?.children || [];
  const out = [];
  for (const c of children) {
    const p = c.data || {};
    const link = firstExternalLink(p);
    if (!link) continue;
    out.push({
      source,
      source_url: `https://www.reddit.com${p.permalink || ""}`,
      founder_handle: p.author ? `u/${p.author}` : null,
      product_name: (p.title || "").trim().slice(0, 120) || null,
      raw_url: link,
      created_at: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : null,
    });
  }
  return out;
}

// Prefer an explicit external url; otherwise pull the first link out of selftext.
function firstExternalLink(post) {
  const isReddit = (u) => /(^https?:\/\/)?(www\.)?(reddit\.com|redd\.it|i\.redd)/i.test(u);
  if (post.url && /^https?:\/\//i.test(post.url) && !isReddit(post.url) && !post.is_self) {
    return post.url;
  }
  const text = post.selftext || "";
  const md = text.match(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
  if (md && !isReddit(md[1])) return md[1];
  const bare = text.match(/https?:\/\/[^\s)>\]]+/);
  if (bare && !isReddit(bare[0])) return bare[0];
  return null;
}

// ── Aggregate ───────────────────────────────────────────────────────────────
export async function sourceLaunches() {
  const tasks = [sourceShowHN(), ...REDDIT_SUBS.map(sourceSubreddit)];
  const settled = await Promise.allSettled(tasks);
  const all = [];
  const counts = {};
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    for (const item of r.value) {
      all.push(item);
      counts[item.source] = (counts[item.source] || 0) + 1;
    }
  }
  return { launches: all, counts };
}
