import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = fileURLToPath(new URL("../", import.meta.url));
const sourceRoot = join(frontendRoot, "src");
const designTokenRoot = join(frontendRoot, "..", "design-system", "tokens");
const supportedExtensions = new Set([".css", ".ts", ".tsx"]);
const failures = [];

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectFiles(path);
    return supportedExtensions.has(extname(entry.name)) ? [path] : [];
  }));
  return nested.flat();
}

function report(file, lineIndex, message, source) {
  failures.push(`${relative(frontendRoot, file)}:${lineIndex + 1} ${message}\n  ${source.trim()}`);
}

const files = [
  ...await collectFiles(sourceRoot),
  ...await collectFiles(designTokenRoot),
];

for (const file of files) {
  const lines = (await readFile(file, "utf8")).split("\n");

  lines.forEach((line, lineIndex) => {
    if (/\b\d+\.\d+px\b/.test(line)) {
      report(file, lineIndex, "fractional pixel values are forbidden", line);
    }

    if (/\b\d*\.\d+(?:em|rem)\b/.test(line)) {
      report(file, lineIndex, "fractional relative type geometry is forbidden", line);
    }

    if (extname(file) !== ".css") return;

    const declaration = line.match(/^\s*([\w-]+)\s*:\s*([^;]+);/);
    if (!declaration) return;

    const [, property, value] = declaration;
    const guardedProperty = /^(?:font-size|line-height|gap|row-gap|column-gap|padding(?:-.+)?|margin(?:-.+)?|inset(?:-.+)?|top|right|bottom|left|width|height|min-width|min-height|max-width|max-height|border-radius|--vdx-(?:type|leading|space|inset|radius|track-size|track-radius|sidebar|topbar|content-padding|grid-gap|touch-target).*)$/;
    if (!guardedProperty.test(property)) return;

    if (property === "line-height" && /^-?\d*\.\d+$/.test(value.trim())) {
      report(file, lineIndex, "unitless fractional line-height is forbidden", line);
    }

    for (const match of value.matchAll(/(-?\d+)px/g)) {
      const numericValue = Math.abs(Number(match[1]));
      if (numericValue % 2 !== 0 && numericValue !== 999) {
        report(file, lineIndex, `${property} must use the 2px micro-grid`, line);
      }
    }
  });
}

if (failures.length) {
  console.error(`Design rule violations (${failures.length}):\n${failures.join("\n")}`);
  process.exit(1);
}

console.log("Design rules passed: no fractional px and no off-grid geometry or type sizes.");
