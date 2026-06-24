import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const DEFAULTS = {
  TARGET_SEGMENT: "saas",
  TARGET_REGIONS: ["US", "DE", "GB", "EU"],
  MAX_LEADS_PER_RUN: 100,
  SCORE_THRESHOLD: 55,
  DRY_RUN: true,
};

function parseList(value) {
  return String(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBool(value) {
  return String(value).toLowerCase() === "true";
}

function loadFileConfig() {
  try {
    return JSON.parse(readFileSync(join(ROOT, "config.json"), "utf8"));
  } catch {
    return {};
  }
}

// Precedence: env > config.json > defaults.
export function loadConfig() {
  const file = loadFileConfig();
  const cfg = { ...DEFAULTS, ...file };

  if (process.env.TARGET_SEGMENT) cfg.TARGET_SEGMENT = process.env.TARGET_SEGMENT;
  if (process.env.TARGET_REGIONS) cfg.TARGET_REGIONS = parseList(process.env.TARGET_REGIONS);
  if (process.env.MAX_LEADS_PER_RUN) cfg.MAX_LEADS_PER_RUN = Number(process.env.MAX_LEADS_PER_RUN);
  if (process.env.SCORE_THRESHOLD) cfg.SCORE_THRESHOLD = Number(process.env.SCORE_THRESHOLD);
  if (process.env.DRY_RUN !== undefined) cfg.DRY_RUN = parseBool(process.env.DRY_RUN);

  return cfg;
}

// Descriptive User-Agent — guardrail §13. Identifies the bot honestly.
export const USER_AGENT =
  "AIVisibilityEngine/0.1 (+https://github.com/adedayocornexology-sys/ai-visibility-engine; prospect-research bot)";
