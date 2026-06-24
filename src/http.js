import { USER_AGENT } from "./config.js";

// Single polite fetch wrapper: descriptive UA, timeout, no retries storm.
export async function politeFetch(url, { timeoutMs = 10000, method = "GET", headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, ...headers },
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// Fetch and return { ok, status, body, finalUrl }. Never throws — returns status 0 on failure.
export async function fetchText(url, opts = {}) {
  try {
    const res = await politeFetch(url, opts);
    const body = await res.text();
    return { ok: res.ok, status: res.status, body, finalUrl: res.url || url };
  } catch (err) {
    return { ok: false, status: 0, body: "", finalUrl: url, error: String(err) };
  }
}

// HEAD-style reachability check that falls back to GET (many hosts reject HEAD).
export async function isReachable(url, opts = {}) {
  try {
    let res = await politeFetch(url, { ...opts, method: "GET" });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

// Run async tasks with bounded concurrency — guardrail §13 (cap concurrency).
export async function pool(items, worker, concurrency = 6) {
  const results = new Array(items.length);
  let i = 0;
  async function run() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}
