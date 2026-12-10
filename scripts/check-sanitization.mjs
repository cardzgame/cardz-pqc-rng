/**
 * Public-repository sanitization gate for cardzgame/cardz-pqc-rng.
 * Blocks accidental leaks of secrets, private keys, internal hosts, or
 * non-compliant consumer marketing terms before any commit or release.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SKIP_DIRS = new Set([".git", "node_modules", "__pycache__"]);
const TEXT_EXTS = new Set([".md", ".mjs", ".js", ".py", ".php", ".json", ".html", ".yml", ".yaml", ".txt", ".svg"]);

const FORBIDDEN_PATTERNS = [
  { name: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: "Private key block", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: "Live CARDZ API key", re: /\bcz_live_[a-zA-Z0-9_]{16,}\b/ },
  { name: "Internal local path", re: /C:\\Users\\jackson0202|\/home\/jackson0202/i },
  { name: "Forbidden consumer claims (ZH)", re: /回購率|回饋率|還原率|保證價值|必中|穩賺/ },
  { name: "Brand prose uses CARDZ.GAME", re: /(?<!https?:\/\/(?:www\.|app\.|mcp\.)?)(?<!protocol\/)CARDZ\.GAME/i, proseOnly: true },
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

export function runSanitizationCheck(rootDir = ROOT) {
  const files = walk(rootDir);
  const violations = [];

  for (const file of files) {
    const rel = path.relative(rootDir, file).replace(/\\/g, "/");
    if (rel === "scripts/check-sanitization.mjs" || rel === "tests/sanitization.test.mjs") continue;
    const content = fs.readFileSync(file, "utf8");
    const isProse = rel.endsWith(".md") || rel.endsWith(".html");

    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.proseOnly && !isProse) continue;
      if (rule.re.test(content)) {
        violations.push({ file: rel, rule: rule.name });
      }
    }
  }

  return { checkedFiles: files.length, violations };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = runSanitizationCheck();
  if (res.violations.length > 0) {
    console.error("Sanitization FAILED:", JSON.stringify(res.violations, null, 2));
    process.exit(1);
  }
  console.log(`PASS: Sanitization check passed across ${res.checkedFiles} files.`);
}
