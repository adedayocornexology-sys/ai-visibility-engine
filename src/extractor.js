// Resolve a launch to a clean founder site_url + infer region/segment metadata.

const TLD_REGION = {
  de: "DE",
  at: "DE",
  ch: "DE",
  "co.uk": "GB",
  uk: "GB",
  ie: "GB",
  us: "US",
  ca: "US",
  fr: "EU",
  es: "EU",
  it: "EU",
  nl: "EU",
  se: "EU",
  no: "EU",
  fi: "EU",
  dk: "EU",
  pl: "EU",
  eu: "EU",
};

// Hosts that are aggregators / not the founder's own site — drop these.
const SKIP_HOSTS = [
  "github.com",
  "gitlab.com",
  "news.ycombinator.com",
  "reddit.com",
  "redd.it",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "medium.com",
  "substack.com",
  "notion.so",
  "notion.site",
  "docs.google.com",
  "apps.apple.com",
  "play.google.com",
  "producthunt.com",
  "linkedin.com",
  "facebook.com",
  "discord.gg",
  "discord.com",
];

function normalizeUrl(raw) {
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    try {
      url = new URL(`https://${raw.trim()}`);
    } catch {
      return null;
    }
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  // Canonicalize to scheme + host (+ path) without tracking params/fragments.
  url.hash = "";
  url.search = "";
  return url;
}

function hostMatches(host, list) {
  const h = host.replace(/^www\./, "");
  return list.some((d) => h === d || h.endsWith(`.${d}`));
}

function inferRegion(host) {
  const parts = host.split(".");
  const tld = parts[parts.length - 1];
  const last2 = parts.slice(-2).join(".");
  return TLD_REGION[last2] || TLD_REGION[tld] || "US"; // default US (warm feeds skew US/English)
}

function inferSegment(launch, defaultSegment) {
  const text = `${launch.product_name || ""} ${launch.source || ""}`.toLowerCase();
  if (/\b(shop|store|ecommerce|e-commerce|dtc|apparel|brand|merch|boutique)\b/.test(text)) {
    return "dtc";
  }
  if (/\b(saas|api|platform|dashboard|app|tool|automation|analytics)\b/.test(text)) {
    return "saas";
  }
  return defaultSegment || "other";
}

// Returns { ...launch, site_url, host, region, segment } or null if not a usable site.
export function extract(launch, config) {
  const url = normalizeUrl(launch.raw_url);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (hostMatches(host, SKIP_HOSTS)) return null;

  // Reduce to the site root — we score the homepage, not a deep link.
  const site_url = `${url.protocol}//${url.hostname}/`;

  return {
    source: launch.source,
    source_url: launch.source_url,
    founder_handle: launch.founder_handle,
    product_name: launch.product_name,
    site_url,
    host: host.replace(/^www\./, ""),
    region: inferRegion(host),
    segment: inferSegment(launch, config.TARGET_SEGMENT),
    created_at: launch.created_at,
  };
}

// Extract all, dedupe by site_url (keep first occurrence).
export function extractAll(launches, config) {
  const seen = new Set();
  const out = [];
  for (const l of launches) {
    const e = extract(l, config);
    if (!e) continue;
    if (seen.has(e.site_url)) continue;
    seen.add(e.site_url);
    out.push(e);
  }
  return out;
}
