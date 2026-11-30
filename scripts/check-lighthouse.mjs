import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = "lighthouse-reports";
if (!existsSync(dir)) {
  console.error(`[lighthouse-check] каталог ${dir} не найден`);
  process.exit(1);
}

const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
if (files.length === 0) {
  console.error("[lighthouse-check] нет JSON-отчётов");
  process.exit(1);
}

// Лабораторные пороги для desktop-пресета (близки к p75-нормам из статьи):
// LCP ≤ 2.5 с, CLS ≤ 0.1, performance score ≥ 85.
const THRESHOLDS = { lcp: 2500, cls: 0.1, score: 0.85 };

let failed = false;
const rows = [];

for (const file of files) {
  const report = JSON.parse(readFileSync(join(dir, file), "utf8"));
  const url = report.requestedUrl || report.finalUrl || file;
  const lcp = report.audits?.["largest-contentful-paint"]?.numericValue;
  const cls = report.audits?.["cumulative-layout-shift"]?.numericValue;
  const tbt = report.audits?.["total-blocking-time"]?.numericValue;
  const score = report.categories?.performance?.score;

  rows.push({ url, lcp, cls, tbt, score });

  if (typeof lcp === "number" && lcp > THRESHOLDS.lcp) {
    console.error(`  ✗ ${url}: LCP ${lcp.toFixed(0)} мс > ${THRESHOLDS.lcp} мс`);
    failed = true;
  }
  if (typeof cls === "number" && cls > THRESHOLDS.cls) {
    console.error(`  ✗ ${url}: CLS ${cls.toFixed(3)} > ${THRESHOLDS.cls}`);
    failed = true;
  }
  if (typeof score === "number" && score < THRESHOLDS.score) {
    console.error(`  ✗ ${url}: performance score ${(score * 100).toFixed(0)} < ${THRESHOLDS.score * 100}`);
    failed = true;
  }
}

console.log("\nLighthouse (лабораторные данные):");
console.log("URL".padEnd(40), "LCP(ms)".padStart(9), "CLS".padStart(7), "TBT(ms)".padStart(9), "Score".padStart(7));
for (const r of rows) {
  console.log(
    String(r.url).padEnd(40),
    (r.lcp?.toFixed(0) ?? "—").padStart(9),
    (r.cls?.toFixed(3) ?? "—").padStart(7),
    (r.tbt?.toFixed(0) ?? "—").padStart(9),
    ((r.score ?? 0) * 100).toFixed(0).padStart(7),
  );
}
console.log("");

if (failed) {
  console.error("[lighthouse-check] пороги превышены — см. выше");
  process.exit(1);
}
console.log("[lighthouse-check] все страницы в пределах порогов");
