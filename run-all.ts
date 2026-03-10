#!/usr/bin/env tsx
/**
 * Token Usage Benchmark Runner
 *
 * Runs all (or selected) scenarios against an OpenClaw gateway,
 * collects token usage data, and writes results to results/.
 *
 * Prerequisites:
 *   - OpenClaw gateway running (default: ws://127.0.0.1:18789)
 *   - Set OPENCLAW_GATEWAY_TOKEN or OPENCLAW_GATEWAY_PASSWORD env vars
 *
 * Usage:
 *   tsx run-all.ts                          # run all scenarios
 *   tsx run-all.ts --scenario skill-email   # run one scenario
 *   tsx run-all.ts --scenario cron,web-fetch # run multiple
 *   tsx run-all.ts --list                   # list available scenarios
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBenchConfig, type ScenarioResult } from "./gateway-client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Scenario registry
// ---------------------------------------------------------------------------

type ScenarioModule = {
  name: string;
  description: string;
  run: (config: any) => Promise<ScenarioResult>;
};

async function loadScenarios(): Promise<Map<string, ScenarioModule>> {
  const modules = new Map<string, ScenarioModule>();
  const scenarioFiles = [
    "skill-email",
    "pdf",
    "audio-video",
    "image",
    "programming",
    "cron",
    "web-fetch",
    "multi-turn",
  ];

  for (const file of scenarioFiles) {
    const mod = await import(`./scenarios/${file}.js`) as ScenarioModule;
    modules.set(mod.name, mod);
  }

  return modules;
}

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    scenarios: null as string[] | null,
    list: false,
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--list") {
      opts.list = true;
    } else if (args[i] === "--scenario" && args[i + 1]) {
      opts.scenarios = args[i + 1].split(",").map((s) => s.trim());
      i++;
    }
  }

  return opts;
}

// ---------------------------------------------------------------------------
// Result formatting
// ---------------------------------------------------------------------------

function formatUsage(result: ScenarioResult): string {
  const u = result.usage;
  if (!u) return "  (no usage data)";

  const lines = [
    `  Input tokens:       ${u.input?.toLocaleString() ?? "—"}`,
    `  Output tokens:      ${u.output?.toLocaleString() ?? "—"}`,
    `  Cache read tokens:  ${u.cacheRead?.toLocaleString() ?? "—"}`,
    `  Cache write tokens: ${u.cacheWrite?.toLocaleString() ?? "—"}`,
    `  Total tokens:       ${u.totalTokens?.toLocaleString() ?? "—"}`,
    `  ──────────────────`,
    `  Input cost:         $${u.inputCost?.toFixed(6) ?? "—"}`,
    `  Output cost:        $${u.outputCost?.toFixed(6) ?? "—"}`,
    `  Cache read cost:    $${u.cacheReadCost?.toFixed(6) ?? "—"}`,
    `  Cache write cost:   $${u.cacheWriteCost?.toFixed(6) ?? "—"}`,
    `  Total cost:         $${u.totalCost?.toFixed(6) ?? "—"}`,
  ];
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs();
  const scenarios = await loadScenarios();

  if (opts.list) {
    console.log("\nAvailable scenarios:\n");
    for (const [name, mod] of scenarios) {
      console.log(`  ${name.padEnd(16)} ${mod.description}`);
    }
    console.log("");
    process.exit(0);
  }

  const config = loadBenchConfig();
  console.log(`\n🔌 Gateway: ${config.url}`);
  console.log(`🔑 Auth: ${config.token ? "token" : config.password ? "password" : "none"}\n`);

  // Determine which scenarios to run
  const toRun = opts.scenarios
    ? opts.scenarios.filter((s) => {
        if (!scenarios.has(s)) {
          console.error(`Unknown scenario: ${s}`);
          return false;
        }
        return true;
      })
    : [...scenarios.keys()];

  if (toRun.length === 0) {
    console.error("No scenarios to run.");
    process.exit(1);
  }

  console.log(`Running ${toRun.length} scenario(s): ${toRun.join(", ")}\n`);
  console.log("═".repeat(60));

  const results: ScenarioResult[] = [];

  for (const name of toRun) {
    const mod = scenarios.get(name)!;
    console.log(`\n▶ ${name}: ${mod.description}`);
    console.log("─".repeat(60));

    try {
      const result = await mod.run(config);
      results.push(result);

      if (result.error) {
        console.log(`  ✗ Error: ${result.error}`);
      } else {
        console.log(`  ✓ Status: ${result.agentResponse.status}`);
        console.log(`  ⏱ Duration: ${(result.durationMs / 1000).toFixed(1)}s`);
        console.log(formatUsage(result));
      }
    } catch (err) {
      console.error(`  ✗ Fatal: ${err}`);
      results.push({
        scenario: name,
        description: mod.description,
        sessionKey: "",
        agentResponse: { runId: "", status: "error", error: String(err) },
        usage: null,
        durationMs: 0,
        error: String(err),
      });
    }

    console.log("─".repeat(60));
  }

  // Write results to file
  const resultsDir = resolve(__dirname, "results");
  mkdirSync(resultsDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outputPath = resolve(resultsDir, `bench-${timestamp}.json`);
  writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`\n📄 Results saved to: ${outputPath}`);

  // Summary table
  console.log("\n" + "═".repeat(60));
  console.log("SUMMARY");
  console.log("═".repeat(60));
  console.log(
    "Scenario".padEnd(16) +
    "Input".padStart(10) +
    "Output".padStart(10) +
    "Cache R".padStart(10) +
    "Cache W".padStart(10) +
    "Total".padStart(10) +
    "Cost".padStart(12),
  );
  console.log("─".repeat(78));

  for (const r of results) {
    const u = r.usage;
    if (!u) {
      console.log(`${r.scenario.padEnd(16)} ${"(error)".padStart(10)}`);
      continue;
    }
    console.log(
      r.scenario.padEnd(16) +
      (u.input?.toLocaleString() ?? "—").padStart(10) +
      (u.output?.toLocaleString() ?? "—").padStart(10) +
      (u.cacheRead?.toLocaleString() ?? "—").padStart(10) +
      (u.cacheWrite?.toLocaleString() ?? "—").padStart(10) +
      (u.totalTokens?.toLocaleString() ?? "—").padStart(10) +
      `$${u.totalCost?.toFixed(4) ?? "—"}`.padStart(12),
    );
  }
  console.log("═".repeat(78));

  // Multi-turn growth analysis
  const multiTurnResult = results.find((r) => r.scenario === "multi-turn") as
    | (ScenarioResult & { turns?: Array<{ turn: number; usage: ScenarioResult["usage"]; durationMs: number }> })
    | undefined;
  if (multiTurnResult?.turns?.length) {
    console.log("\n📈 Multi-Turn Token Growth:");
    console.log(
      "  Turn".padEnd(8) +
      "Input".padStart(10) +
      "Output".padStart(10) +
      "Cache R".padStart(10) +
      "Total".padStart(10) +
      "Cost".padStart(12) +
      "Duration".padStart(10),
    );
    console.log("  " + "─".repeat(66));
    for (const t of multiTurnResult.turns) {
      if (!t.usage) {
        console.log(`  ${String(t.turn).padEnd(6)} (error)`);
        continue;
      }
      console.log(
        `  ${String(t.turn).padEnd(6)}` +
        `${t.usage.input?.toLocaleString() ?? "—"}`.padStart(10) +
        `${t.usage.output?.toLocaleString() ?? "—"}`.padStart(10) +
        `${t.usage.cacheRead?.toLocaleString() ?? "—"}`.padStart(10) +
        `${t.usage.totalTokens?.toLocaleString() ?? "—"}`.padStart(10) +
        `$${t.usage.totalCost?.toFixed(4) ?? "—"}`.padStart(12) +
        `${(t.durationMs / 1000).toFixed(1)}s`.padStart(10),
      );
    }
  }

  // Cron cost extrapolation — show both modes if available
  const cronResult = results.find((r) => r.scenario === "cron") as
    | (ScenarioResult & { modes?: ScenarioResult[] })
    | undefined;
  if (cronResult) {
    const modes = cronResult.modes ?? [cronResult];
    console.log("\n📊 Cron Job Cost Extrapolation (every 15 min):");
    for (const mode of modes) {
      if (!mode.usage) continue;
      const perRun = mode.usage.totalCost;
      console.log(`\n   [${mode.scenario}] ${mode.description}`);
      console.log(`   Per execution:   $${perRun.toFixed(6)}`);
      console.log(`   Daily (96x):     $${(perRun * 96).toFixed(4)}`);
      console.log(`   Monthly (2880x): $${(perRun * 2880).toFixed(4)}`);
    }
  }

  console.log("");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
