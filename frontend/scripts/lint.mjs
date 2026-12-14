import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC_DIR = path.join(ROOT, "src");
const STYLES_DIR = path.join(SRC_DIR, "styles");
const TOKENS_CSS = path.join(STYLES_DIR, "tokens.css");

const violations = [];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, "/");
}

for (const filePath of walk(SRC_DIR)) {
  const relative = rel(filePath);
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);

  if (filePath.endsWith(".css")) {
    if (filePath !== TOKENS_CSS) {
      lines.forEach((line, idx) => {
        if (/^\s*\/\*/.test(line) || /^\s*\*/.test(line)) {
          return;
        }
        if (/#[0-9a-fA-F]{3,8}\b/.test(line) || /\brgba?\s*\(/i.test(line)) {
          violations.push(`${relative}:${idx + 1}: hardcoded CSS colour outside tokens.css`);
        }
      });
    }
    continue;
  }

  if (!filePath.endsWith(".ts") && !filePath.endsWith(".tsx")) {
    continue;
  }

  const isEngine = relative.startsWith("src/engine/");
  const isData = relative.startsWith("src/data/");

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const isComment =
      trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*");

    if (/\bconsole\.(log|warn|error|debug|info)\b/.test(line)) {
      violations.push(`${relative}:${idx + 1}: console.* call is forbidden in src/`);
    }
    if (/@ts-ignore|@ts-expect-error/.test(line)) {
      violations.push(`${relative}:${idx + 1}: @ts-ignore / @ts-expect-error is forbidden`);
    }
    if (!isComment && /(:\s*any\b|\bas\s+any\b)/.test(line)) {
      violations.push(`${relative}:${idx + 1}: explicit any is forbidden`);
    }
    if (
      /\b(localStorage|sessionStorage|indexedDB|dangerouslySetInnerHTML|innerHTML|XMLHttpRequest|WebSocket|document\.cookie)\b/.test(
        line
      ) ||
      /\beval\s*\(/.test(line)
    ) {
      violations.push(`${relative}:${idx + 1}: banned browser storage or unsafe DOM/network API`);
    }
    if (!isEngine && !isData && !isComment) {
      if (
        /(AI-powered|supercharge|\bguaranteed\b|detects scope creep|\bpredicts\b|\bmagic\b)/i.test(
          line
        )
      ) {
        violations.push(`${relative}:${idx + 1}: banned marketing or unverified claim phrasing`);
      }
    }
    if (!isEngine && !isData && !isComment) {
      // Flag non-null assertions in UI/App code outside strings/comments
      const strippedStrings = line.replace(/"[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*'|`[^`\\]*(?:\\.[^`\\]*)*`/g, '""');
      if (/[A-Za-z0-9_\)\]]!(\.|\[|\s*;|\s*,|\s*\)|\s*:|\s*$)/.test(strippedStrings)) {
        violations.push(`${relative}:${idx + 1}: non-null assertion (!) is forbidden outside engine`);
      }
    }
  });
}

if (violations.length > 0) {
  process.stderr.write(`Lint found ${violations.length} violation(s):\n`);
  for (const item of violations) {
    process.stderr.write(`  - ${item}\n`);
  }
  process.exit(1);
}

process.stdout.write("Lint passed: 0 violations across src/.\n");
