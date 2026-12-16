#!/usr/bin/env node

// check-buttons.mjs
//
// Enforces the project-wide button styling convention:
// Taiga UI buttons (`tuiButton` / `tuiIconButton`) must rely exclusively on
// Taiga `appearance` (and `tuiAppearanceMode`) + `size` for visual styling,
// without Tailwind visual/style override classes or inline color styles.
//
// Usage:
//   node scripts/check-buttons.mjs [file...]
//
//   file...  Check specific files (default: all non-spec src/**/*.{ts,html})

import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = resolve(__dirname, "..");
const SRC_DIR = resolve(ROOT_DIR, "src");

const TUI_BUTTON_TAG_RE =
  /<(?:button|a|label)\b[^>]*\b(?:tuiButton|tuiIconButton)\b[^>]*>/gs;

// Minimal container/layout positioning classes permitted on Taiga buttons.
// Everything else (colors, backgrounds, borders, radii, shadows, opacity,
// padding, height, typography, transitions, hover/active/focus variants, etc.)
// is disallowed and must be expressed via Taiga `appearance` and `size`.
const ALLOWED_LAYOUT_CLASS_RE =
  /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-full|w-auto|w-fit|min-w-0|min-w-fit!?|max-w-\S+|shrink-0|flex-1|flex-none|grow|grow-0|self-(?:auto|start|end|center|stretch)|justify-(?:start|center|end|between)|items-(?:start|center|end)|col-span-\S+|order-\S+|relative|absolute|fixed|sticky|inset-\S+|top-\S+|bottom-\S+|left-\S+|right-\S+|-?translate-[xy]-\S+|z-\S+|-?m[trblxy]?-\S+|hidden!?|block!?|flex|inline-flex|pointer-events-(?:none|auto)|group|lw-button-wrap)$/;

const FORBIDDEN_STYLE_ATTR_RE =
  /\[style\.(?:background|background-color|color|border|border-color|border-radius|box-shadow|opacity|padding|height)\b|\bstyle="[^"]*(?:background|color|border|shadow|opacity|padding|height)\s*:/i;

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      results.push(...walk(fullPath));
    } else if (
      (fullPath.endsWith(".ts") || fullPath.endsWith(".html")) &&
      !fullPath.endsWith(".spec.ts")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

function checkFile(filePath) {
  const content = readFileSync(filePath, "utf8");
  const violations = [];

  let match;
  while ((match = TUI_BUTTON_TAG_RE.exec(content)) !== null) {
    const tag = match[0];
    const line = content.slice(0, match.index).split("\n").length;

    const classAttrMatch = tag.match(/\bclass="([^"]*)"/);
    if (classAttrMatch) {
      const classes = classAttrMatch[1].trim().split(/\s+/).filter(Boolean);
      const bad = classes.filter((cls) => !ALLOWED_LAYOUT_CLASS_RE.test(cls));
      if (bad.length > 0) {
        violations.push({
          line,
          reason: `Disallowed Tailwind visual class(es) on Taiga button: ${bad.join(", ")}`,
        });
      }
    }

    for (const dynMatch of tag.matchAll(/\[class\.([^\]]+)\]/g)) {
      const cls = dynMatch[1].trim();
      if (!ALLOWED_LAYOUT_CLASS_RE.test(cls)) {
        violations.push({
          line,
          reason: `Disallowed dynamic visual class binding [class.${cls}] on Taiga button`,
        });
      }
    }

    if (FORBIDDEN_STYLE_ATTR_RE.test(tag)) {
      violations.push({
        line,
        reason:
          "Disallowed inline visual style override on Taiga button (use Taiga appearance / tuiAppearanceMode instead)",
      });
    }
  }

  return violations;
}

const args = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
const files =
  args.length > 0
    ? args
        .map((f) => resolve(f))
        .filter(
          (f) =>
            (f.endsWith(".ts") || f.endsWith(".html")) &&
            !f.endsWith(".spec.ts") &&
            f.startsWith(SRC_DIR),
        )
    : walk(SRC_DIR);

let totalViolations = 0;

for (const file of files) {
  const violations = checkFile(file);
  if (violations.length > 0) {
    const rel = relative(ROOT_DIR, file);
    for (const v of violations) {
      console.error(`${rel}:${v.line}: ${v.reason}`);
      totalViolations++;
    }
  }
}

if (totalViolations > 0) {
  console.error(
    `\nFound ${totalViolations} Taiga button styling violation(s). Use Taiga \`appearance\` / \`tuiAppearanceMode\` instead of Tailwind styling classes.`,
  );
  process.exit(1);
}

console.log(`Checked ${files.length} files — all Taiga buttons are clean.`);
