import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const indexPath = join(dist, "index.html");

if (!existsSync(indexPath)) {
  console.error("dist/index.html não existe. Rode npm run build antes.");
  process.exit(1);
}

const KiB = 1024;
const budgets = {
  js: 180 * KiB,
  css: 30 * KiB,
  fonts: 80 * KiB,
  total: 350 * KiB,
};

function gzipSize(path) {
  return gzipSync(readFileSync(path), { level: 9 }).length;
}

function localAsset(reference, fromDir = dist) {
  const clean = reference.split(/[?#]/, 1)[0];
  if (!clean || /^(?:[a-z]+:)?\/\//i.test(clean) || clean.startsWith("data:")) return null;
  const path = clean.startsWith("/")
    ? join(dist, clean.slice(1))
    : normalize(join(fromDir, clean));
  return existsSync(path) && statSync(path).isFile() ? path : null;
}

const html = readFileSync(indexPath, "utf8");
const initial = new Set([indexPath]);
for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
  const path = localAsset(match[1]);
  if (path) initial.add(path);
}

// Fontes citadas pelo CSS inicial também fazem parte da primeira transferência.
for (const path of [...initial].filter((file) => extname(file) === ".css")) {
  const css = readFileSync(path, "utf8");
  for (const match of css.matchAll(/url\((?:["']?)([^"')]+)(?:["']?)\)/g)) {
    const font = localAsset(match[1], dirname(path));
    if (font) initial.add(font);
  }
}

const rows = [...initial].map((path) => ({
  path: path.slice(dist.length + 1),
  raw: statSync(path).size,
  gzip: gzipSize(path),
  ext: extname(path).toLowerCase(),
}));
const sum = (filter) => rows.filter(filter).reduce((total, row) => total + row.gzip, 0);
const totals = {
  js: sum((row) => row.ext === ".js"),
  css: sum((row) => row.ext === ".css"),
  fonts: sum((row) => [".woff", ".woff2", ".ttf", ".otf"].includes(row.ext)),
  total: sum(() => true),
};

const format = (bytes) => `${(bytes / KiB).toFixed(2)} KiB`;
console.log("Transferência inicial (gzip):");
for (const row of rows.sort((a, b) => b.gzip - a.gzip)) {
  console.log(`  ${row.path}: ${format(row.gzip)} (${format(row.raw)} bruto)`);
}
for (const [name, value] of Object.entries(totals)) {
  const label = { js: "JS", css: "CSS", fonts: "Fontes", total: "Total" }[name];
  console.log(`${label}: ${format(value)} / ${format(budgets[name])}`);
}

const assetDir = join(dist, "assets");
if (existsSync(assetDir)) {
  const deferred = readdirSync(assetDir)
    .map((name) => join(assetDir, name))
    .filter((path) => statSync(path).isFile() && !initial.has(path))
    .map((path) => ({ name: path.slice(dist.length + 1), gzip: gzipSize(path) }))
    .sort((a, b) => b.gzip - a.gzip);
  if (deferred.length) {
    console.log("Chunks sob demanda (gzip):");
    for (const row of deferred) console.log(`  ${row.name}: ${format(row.gzip)}`);
  }
}

const failures = Object.entries(totals).filter(([name, value]) => value > budgets[name]);
if (failures.length) {
  console.error(`Orçamento estourado: ${failures.map(([name]) => name).join(", ")}`);
  process.exit(1);
}
console.log("Orçamento de performance aprovado.");
