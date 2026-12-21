import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { BENCH_BASE_SEED, buildExperimentCells } from "./experiments.js";
import { measureCell, type SampleRow, type SummaryRow } from "./timing.js";

const SUMMARY_HEADER =
  "experiment,algorithm,textType,n,m,scenario,modulus,seed,prepMs,searchMs,matches,byteComparisons,hashComparisons,spuriousHits,extraBytes";
const SAMPLES_HEADER =
  "experiment,algorithm,textType,n,m,scenario,modulus,seed,rep,prepMs,searchMs,matches";

// Parse CLI flags (--pilot, --exp=E1,E2, --out=name)
function parseArgs(argv: readonly string[]): {
  pilot: boolean;
  filter: Set<string>;
  outPrefix: string;
} {
  let pilot = false;
  const filter = new Set<string>();
  let outPrefix = "";

  for (const arg of argv) {
    if (arg === "--pilot") {
      pilot = true;
    } else if (arg.startsWith("--exp=")) {
      const ids = arg.slice("--exp=".length).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
      for (const id of ids) {
        filter.add(id);
      }
    } else if (arg.startsWith("--out=")) {
      outPrefix = arg.slice("--out=".length).trim();
    }
  }

  if (!outPrefix) {
    outPrefix = pilot ? "pilot" : "full";
  }

  return { pilot, filter, outPrefix };
}

function fmtMs(value: number): string {
  return value.toFixed(6);
}

function summaryToCsv(row: SummaryRow): string {
  return [
    row.experiment,
    row.algorithm,
    row.textType,
    row.n,
    row.m,
    row.scenario,
    row.modulus,
    row.seed,
    fmtMs(row.prepMs),
    fmtMs(row.searchMs),
    row.matches,
    row.byteComparisons,
    row.hashComparisons,
    row.spuriousHits,
    row.extraBytes,
  ].join(",");
}

function sampleToCsv(row: SampleRow): string {
  return [
    row.experiment,
    row.algorithm,
    row.textType,
    row.n,
    row.m,
    row.scenario,
    row.modulus,
    row.seed,
    row.rep,
    fmtMs(row.prepMs),
    fmtMs(row.searchMs),
    row.matches,
  ].join(",");
}

// Run selected experiment cells
function main(): void {
  const { pilot, filter, outPrefix } = parseArgs(process.argv.slice(2));
  const cells = buildExperimentCells({ pilot, filter });

  const resultsDir = path.resolve("results");
  fs.mkdirSync(resultsDir, { recursive: true });

  const summaryPath = path.join(resultsDir, `${outPrefix}-summary.csv`);
  const samplesPath = path.join(resultsDir, `${outPrefix}-samples.csv`);
  const metaPath = path.join(resultsDir, `${outPrefix}-meta.json`);

  const summaryLines: string[] = [SUMMARY_HEADER];
  const sampleLines: string[] = [SAMPLES_HEADER];
  const noisyCells: Array<{
    experiment: string;
    algorithm: string;
    textType: string;
    n: number;
    m: number;
    scenario: string;
    searchCv: number;
  }> = [];

  let sinkTotal = 0;
  const startedAt = new Date().toISOString();

  console.log(
    `Running ${cells.length} cells (${pilot ? "pilot" : "full"} mode, expose-gc=${typeof (globalThis as { gc?: unknown }).gc === "function"})...`
  );

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const measured = measureCell(cell);
    sinkTotal += measured.sinkTotal;

    for (const row of measured.summaries) {
      summaryLines.push(summaryToCsv(row));
      if (row.searchCv > 0.1) {
        noisyCells.push({
          experiment: row.experiment,
          algorithm: row.algorithm,
          textType: row.textType,
          n: row.n,
          m: row.m,
          scenario: row.scenario,
          searchCv: Number(row.searchCv.toFixed(4)),
        });
      }
    }
    for (const sample of measured.samples) {
      sampleLines.push(sampleToCsv(sample));
    }

    console.log(
      `[${i + 1}/${cells.length}] ${cell.experiment} ${cell.textType} n=${cell.text.length} m=${cell.pattern.length} (${cell.scenario})`
    );
  }

  fs.writeFileSync(summaryPath, `${summaryLines.join("\n")}\n`, "utf8");
  fs.writeFileSync(samplesPath, `${sampleLines.join("\n")}\n`, "utf8");

  const cpus = os.cpus();
  const meta = {
    mode: pilot ? "pilot" : "full",
    startedAt,
    finishedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: `${os.platform()} ${os.release()} (${os.arch()})`,
    cpuModel: cpus.length > 0 ? cpus[0].model : "unknown",
    cpuCores: cpus.length,
    exposeGc: typeof (globalThis as { gc?: unknown }).gc === "function",
    baseSeed: BENCH_BASE_SEED,
    totalCells: cells.length,
    totalSummaryRows: summaryLines.length - 1,
    totalSampleRows: sampleLines.length - 1,
    noisyCellCount: noisyCells.length,
    noisyCells,
    sinkTotal,
  };
  fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, "utf8");

  console.log(`Done. Sink total: ${sinkTotal}`);
  console.log(`Summary: ${summaryPath}`);
  console.log(`Samples: ${samplesPath}`);
  console.log(`Meta:    ${metaPath}`);
  if (noisyCells.length > 0) {
    console.log(`Note: ${noisyCells.length} algorithm-cells had search CV > 10% (see ${metaPath}).`);
  }
}

main();
