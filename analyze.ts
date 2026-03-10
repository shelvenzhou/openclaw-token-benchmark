#!/usr/bin/env tsx
/**
 * Token Usage Analyzer
 *
 * Reads benchmark results and produces statistical analysis:
 * token counts, cache efficiency, cost breakdowns, and cron projections.
 *
 * Usage:
 *   tsx analyze.ts                                    # analyze latest result
 *   tsx analyze.ts --input results/bench-xxx.json     # analyze specific file
 *   tsx analyze.ts -i results/bench-xxx.json          # short form
 */

import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ScenarioResult } from "./gateway-client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Extended result types (scenario-specific extra fields)
// ---------------------------------------------------------------------------

type CronResult = ScenarioResult & { modes?: ScenarioResult[] };
type MultiTurnResult = ScenarioResult & {
  turns?: Array<{ turn: number; message: string; usage: UsageData | null; durationMs: number }>;
};

// ---------------------------------------------------------------------------
// Load results
// ---------------------------------------------------------------------------

function loadResults(path?: string): ScenarioResult[] {
  if (path) {
    return JSON.parse(readFileSync(path, "utf-8"));
  }

  // Find latest result file
  const resultsDir = resolve(__dirname, "results");
  const files = readdirSync(resultsDir)
    .filter((f) => f.startsWith("bench-") && f.endsWith(".json"))
    .sort()
    .reverse();

  if (files.length === 0) {
    console.error("No result files found in results/. Run benchmarks first.");
    process.exit(1);
  }

  const latest = resolve(resultsDir, files[0]);
  console.log(`Analyzing: ${files[0]}\n`);
  return JSON.parse(readFileSync(latest, "utf-8"));
}

/**
 * Expand cron results that have `modes` into individual per-mode entries.
 * The aggregate "cron" entry is replaced by "cron-main" and "cron-isolated".
 */
function expandCronModes(results: ScenarioResult[]): ScenarioResult[] {
  const expanded: ScenarioResult[] = [];
  for (const r of results) {
    const asCron = r as CronResult;
    if (asCron.scenario === "cron" && asCron.modes?.length) {
      expanded.push(...asCron.modes);
    } else {
      expanded.push(r);
    }
  }
  return expanded;
}

// ---------------------------------------------------------------------------
// Analysis functions
// ---------------------------------------------------------------------------

type UsageData = NonNullable<ScenarioResult["usage"]>;

function cacheHitRate(u: UsageData): number {
  const totalInput = (u.input ?? 0) + (u.cacheRead ?? 0);
  if (totalInput === 0) return 0;
  return ((u.cacheRead ?? 0) / totalInput) * 100;
}

function cacheSavingsPercent(u: UsageData): number {
  // How much cheaper was this compared to no-cache scenario?
  // Without cache: all cacheRead tokens would be full-price input tokens
  const actualCost = u.totalCost ?? 0;
  const noCacheCost =
    (u.inputCost ?? 0) +
    (u.outputCost ?? 0) +
    // cacheRead tokens at full input price instead of discounted
    ((u.cacheRead ?? 0) * ((u.inputCost ?? 0) / Math.max(u.input ?? 1, 1)));
  if (noCacheCost === 0) return 0;
  return ((noCacheCost - actualCost) / noCacheCost) * 100;
}

function tokenEfficiency(u: UsageData): number {
  // Output tokens as percentage of total — higher = more "productive"
  const total = u.totalTokens ?? 0;
  if (total === 0) return 0;
  return ((u.output ?? 0) / total) * 100;
}

// ---------------------------------------------------------------------------
// Report generation
// ---------------------------------------------------------------------------

function generateReport(rawResults: ScenarioResult[]): string {
  // Expand cron modes so each mode gets its own row in all tables
  const results = expandCronModes(rawResults);
  const successful = results.filter((r) => r.usage != null);
  const failed = results.filter((r) => r.usage == null);

  const lines: string[] = [];

  lines.push("# Token Usage Analysis Report");
  lines.push(`\nGenerated: ${new Date().toISOString()}`);
  lines.push(`Scenarios run: ${results.length} (${successful.length} successful, ${failed.length} failed)`);

  // ── Overview Table ──
  lines.push("\n## 1. Token Usage Overview\n");
  lines.push("| Scenario | Input | Output | Cache Read | Cache Write | Total | Cost |");
  lines.push("|----------|------:|-------:|-----------:|------------:|------:|-----:|");

  for (const r of successful) {
    const u = r.usage!;
    lines.push(
      `| ${r.scenario} | ${u.input?.toLocaleString()} | ${u.output?.toLocaleString()} | ${u.cacheRead?.toLocaleString()} | ${u.cacheWrite?.toLocaleString()} | ${u.totalTokens?.toLocaleString()} | $${u.totalCost?.toFixed(4)} |`,
    );
  }

  // ── Cache Analysis ──
  lines.push("\n## 2. Context Cache Analysis\n");
  lines.push("| Scenario | Cache Hit Rate | Cache Savings | Input Cost | Cache Read Cost |");
  lines.push("|----------|---------------:|--------------:|-----------:|----------------:|");

  for (const r of successful) {
    const u = r.usage!;
    const hitRate = cacheHitRate(u);
    const savings = cacheSavingsPercent(u);
    lines.push(
      `| ${r.scenario} | ${hitRate.toFixed(1)}% | ${savings.toFixed(1)}% | $${u.inputCost?.toFixed(6)} | $${u.cacheReadCost?.toFixed(6)} |`,
    );
  }

  lines.push("\n### Cache Observations\n");

  const avgHitRate =
    successful.reduce((sum, r) => sum + cacheHitRate(r.usage!), 0) / Math.max(successful.length, 1);
  lines.push(`- **Average cache hit rate**: ${avgHitRate.toFixed(1)}%`);

  const highCache = successful.filter((r) => cacheHitRate(r.usage!) > 50);
  const lowCache = successful.filter((r) => cacheHitRate(r.usage!) < 10);
  if (highCache.length > 0) {
    lines.push(`- **High cache utilization**: ${highCache.map((r) => r.scenario).join(", ")}`);
  }
  if (lowCache.length > 0) {
    lines.push(`- **Low cache utilization**: ${lowCache.map((r) => r.scenario).join(", ")} — these scenarios may benefit from cache warm-up strategies`);
  }

  // ── Efficiency Analysis ──
  lines.push("\n## 3. Token Efficiency\n");
  lines.push("| Scenario | Output % | Input/Output Ratio | Duration |");
  lines.push("|----------|---------:|-------------------:|---------:|");

  for (const r of successful) {
    const u = r.usage!;
    const eff = tokenEfficiency(u);
    const ratio = (u.input ?? 0) / Math.max(u.output ?? 1, 1);
    lines.push(
      `| ${r.scenario} | ${eff.toFixed(1)}% | ${ratio.toFixed(1)}:1 | ${(r.durationMs / 1000).toFixed(1)}s |`,
    );
  }

  lines.push("\n### Efficiency Observations\n");

  const highRatio = successful
    .filter((r) => r.usage!.input! / Math.max(r.usage!.output ?? 1, 1) > 10)
    .map((r) => r.scenario);
  if (highRatio.length > 0) {
    lines.push(
      `- **High input/output ratio** (${highRatio.join(", ")}): These scenarios send a lot of context relative to the response. Consider whether all that context is needed.`,
    );
  }

  // ── Cost Breakdown ──
  lines.push("\n## 4. Cost Breakdown\n");

  const totalCost = successful.reduce((sum, r) => sum + (r.usage?.totalCost ?? 0), 0);
  const totalInput = successful.reduce((sum, r) => sum + (r.usage?.inputCost ?? 0), 0);
  const totalOutput = successful.reduce((sum, r) => sum + (r.usage?.outputCost ?? 0), 0);
  const totalCacheRead = successful.reduce((sum, r) => sum + (r.usage?.cacheReadCost ?? 0), 0);
  const totalCacheWrite = successful.reduce((sum, r) => sum + (r.usage?.cacheWriteCost ?? 0), 0);

  lines.push(`- **Total cost across all scenarios**: $${totalCost.toFixed(4)}`);
  lines.push(`- **Input cost**: $${totalInput.toFixed(4)} (${((totalInput / totalCost) * 100).toFixed(1)}%)`);
  lines.push(`- **Output cost**: $${totalOutput.toFixed(4)} (${((totalOutput / totalCost) * 100).toFixed(1)}%)`);
  lines.push(`- **Cache read cost**: $${totalCacheRead.toFixed(4)} (${((totalCacheRead / totalCost) * 100).toFixed(1)}%)`);
  lines.push(`- **Cache write cost**: $${totalCacheWrite.toFixed(4)} (${((totalCacheWrite / totalCost) * 100).toFixed(1)}%)`);

  // ── Cron Extrapolation ──
  const cronModes = successful.filter((r) => r.scenario.startsWith("cron"));
  const hasCron = cronModes.length > 0;
  if (hasCron) {
    lines.push("\n## 5. Cron Job Cost Projection\n");

    const frequencies = [
      { name: "Every 5 min", perDay: 288 },
      { name: "Every 15 min", perDay: 96 },
      { name: "Every 30 min", perDay: 48 },
      { name: "Hourly", perDay: 24 },
      { name: "Every 6 hours", perDay: 4 },
      { name: "Daily", perDay: 1 },
    ];

    for (const mode of cronModes) {
      lines.push(`### ${mode.scenario} — ${mode.description}\n`);
      const perRun = mode.usage!.totalCost;
      lines.push("| Frequency | Runs/Day | Daily Cost | Monthly Cost | Yearly Cost |");
      lines.push("|-----------|--------:|-----------:|-------------:|------------:|");

      for (const freq of frequencies) {
        const daily = perRun * freq.perDay;
        const monthly = daily * 30;
        const yearly = daily * 365;
        lines.push(
          `| ${freq.name} | ${freq.perDay} | $${daily.toFixed(4)} | $${monthly.toFixed(2)} | $${yearly.toFixed(2)} |`,
        );
      }

      lines.push(`\n*Per-execution cost: $${perRun.toFixed(6)} (${mode.usage!.totalTokens?.toLocaleString()} tokens)*\n`);
    }
  }

  // ── Multi-Turn Growth ──
  // Search in rawResults since expandCronModes doesn't affect multi-turn
  const multiTurnResult = rawResults.find((r) => r.scenario === "multi-turn") as
    | MultiTurnResult
    | undefined;
  if (multiTurnResult?.turns?.length) {
    const sectionNum = hasCron ? 6 : 5;
    lines.push(`\n## ${sectionNum}. Multi-Turn Conversation Growth\n`);
    lines.push("This section shows how token usage grows as conversation history accumulates ");
    lines.push("in a single session. Each turn resends all previous messages as input.\n");

    lines.push("| Turn | Input | Output | Cache Read | Total | Cost | Δ Cost |");
    lines.push("|-----:|------:|-------:|-----------:|------:|-----:|-------:|");

    let prevCost = 0;
    for (const t of multiTurnResult.turns) {
      if (!t.usage) {
        lines.push(`| ${t.turn} | — | — | — | — | — | — |`);
        continue;
      }
      const cost = t.usage.totalCost ?? 0;
      const delta = cost - prevCost;
      lines.push(
        `| ${t.turn} | ${t.usage.input?.toLocaleString()} | ${t.usage.output?.toLocaleString()} | ${t.usage.cacheRead?.toLocaleString()} | ${t.usage.totalTokens?.toLocaleString()} | $${cost.toFixed(4)} | +$${delta.toFixed(4)} |`,
      );
      prevCost = cost;
    }

    // Calculate growth metrics
    const validTurns = multiTurnResult.turns.filter((t) => t.usage != null);
    if (validTurns.length >= 2) {
      const first = validTurns[0].usage!;
      const last = validTurns[validTurns.length - 1].usage!;
      const totalCostAllTurns = last.totalCost ?? 0;
      const firstTurnCost = first.totalCost ?? 0;
      const multiplier = firstTurnCost > 0 ? totalCostAllTurns / firstTurnCost : 0;

      lines.push("\n### Growth Observations\n");
      lines.push(`- **Turn 1 cost**: $${firstTurnCost.toFixed(4)}`);
      lines.push(`- **Turn ${validTurns.length} cumulative cost**: $${totalCostAllTurns.toFixed(4)}`);
      lines.push(`- **Cost multiplier** (turn ${validTurns.length} vs turn 1): ${multiplier.toFixed(1)}x`);

      // Input token growth per turn (shows history accumulation)
      const inputPerTurn = validTurns.map((t) => t.usage!.input ?? 0);
      if (inputPerTurn.length >= 2) {
        const inputGrowthPerTurn = inputPerTurn.slice(1).map((v, i) => v - inputPerTurn[i]);
        const avgGrowth = inputGrowthPerTurn.reduce((a, b) => a + b, 0) / inputGrowthPerTurn.length;
        lines.push(`- **Average input token growth per turn**: +${Math.round(avgGrowth).toLocaleString()} tokens`);
        lines.push(`- **Implication**: A 10-turn conversation would cost ~${multiplier > 0 ? `${(firstTurnCost * multiplier * 2).toFixed(2)}` : "N/A"} — not 10x the single-turn cost, but significantly more due to history resending.`);
      }
    }
  }

  // ── Failed scenarios ──
  if (failed.length > 0) {
    lines.push("\n## Failed Scenarios\n");
    for (const r of failed) {
      lines.push(`- **${r.scenario}**: ${r.error ?? "unknown error"}`);
    }
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function parseArgs() {
  const args = process.argv.slice(2);
  let input: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if ((args[i] === "--input" || args[i] === "-i") && args[i + 1]) {
      input = args[i + 1];
      i++;
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: tsx analyze.ts [--input|-i <file>]");
      console.log("  --input, -i  Path to a bench-*.json result file");
      console.log("               Defaults to the latest file in results/");
      process.exit(0);
    }
  }

  return { input };
}

async function main() {
  const { input } = parseArgs();
  const results = loadResults(input);
  const report = generateReport(results);

  console.log(report);

  // Also write the report as markdown
  const resultsDir = resolve(__dirname, "results");
  const reportPath = resolve(resultsDir, "analysis.md");
  const fs = await import("node:fs");
  fs.writeFileSync(reportPath, report);
  console.log(`\n📄 Report saved to: ${reportPath}`);
}

main();
