// Three fixture sites with decreasing AI-readiness, served on localhost so the
// full source→score→report pipeline can be verified without external egress.

// GOOD: title, meta, OG, JSON-LD, one h1, semantic tags, labelled form, all files.
export const GOOD_HTML = `<!doctype html><html lang="en"><head>
<title>Acme Analytics — Product Analytics for SaaS</title>
<meta name="description" content="Acme gives SaaS teams clear product analytics.">
<meta property="og:title" content="Acme Analytics">
<meta property="og:description" content="Product analytics for SaaS teams.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Acme"}</script>
</head><body>
<header><nav>nav</nav></header>
<main><article><h1>Acme Analytics</h1>
<form><label for="email">Email</label><input id="email" type="email"></form>
</article></main>
<footer>footer</footer>
</body></html>`;

// MID: title + h1 only. Missing meta, OG, JSON-LD, robots AI allow, llms/agents.
export const MID_HTML = `<!doctype html><html><head>
<title>MidApp</title>
</head><body><div><h1>MidApp</h1><p>welcome</p></div></body></html>`;

// BAD: empty title, no structure at all, robots blocks AI bots.
export const BAD_HTML = `<!doctype html><html><head><title></title></head>
<body><div>buy now</div><div><h1>one</h1><h1>two</h1></div>
<form><input type="text"></form></body></html>`;

export const SITES = {
  good: {
    "/": GOOD_HTML,
    "/robots.txt": "User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n",
    "/sitemap.xml": '<?xml version="1.0"?><urlset></urlset>',
    "/llms.txt": "# Acme\nProduct analytics for SaaS.",
    "/agents.json": '{"name":"acme"}',
  },
  mid: {
    "/": MID_HTML,
    "/robots.txt": "User-agent: *\nDisallow:\n",
    // no sitemap, no llms, no agents
  },
  bad: {
    "/": BAD_HTML,
    // robots blocks the AI bots specifically
    "/robots.txt": "User-agent: GPTBot\nDisallow: /\nUser-agent: ClaudeBot\nDisallow: /\n",
  },
};
