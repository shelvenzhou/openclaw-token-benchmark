# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Token usage benchmark suite for OpenClaw. Measures token consumption, cache efficiency, and cost across common OpenClaw use cases by communicating with the OpenClaw gateway over its WebSocket JSON-RPC protocol.

## Commands

```bash
# Install dependencies
npm install

# Run all benchmark scenarios
npm run bench

# Run specific scenario(s)
npm run bench -- --scenario skill-email
npm run bench -- --scenario cron,web-fetch,programming

# List available scenarios
npm run bench -- --list

# Analyze results (latest result file)
npm run analyze

# Analyze a specific result file
npm run analyze -- -i results/bench-<timestamp>.json
```

All scripts use `tsx` to run TypeScript directly — no build step.

## Architecture

- **`gateway-client.ts`** — Low-level WebSocket RPC client that speaks the OpenClaw gateway protocol (v3). Handles Ed25519 device auth, connection handshake, and exposes helpers: `runAgent()`, `getSessionUsage()`, `getChatHistory()`. All scenarios depend on this.
- **`run-all.ts`** — CLI runner. Loads scenario modules from `scenarios/`, runs them sequentially against the gateway, collects `ScenarioResult` objects, writes JSON to `results/`, and prints a summary table.
- **`analyze.ts`** — Reads result JSON files and generates a markdown report (`results/analysis.md`) with token tables, cache hit rates, cost breakdowns, cron cost projections, and multi-turn growth analysis.
- **`scenarios/*.ts`** — Each file exports `name`, `description`, and `run(config) → ScenarioResult`. Scenarios call `runAgent()` then `getSessionUsage()`/`getChatHistory()` to capture token data. The cron scenario returns a `modes` array; multi-turn returns a `turns` array.
- **`data/`** — Test fixtures. `data/emails/inbox.json` is included; other sample files (`sample.pdf`, `sample.mp4`, `sample.png`) must be user-provided.
- **`results/`** — Output directory for `bench-<timestamp>.json` files and `analysis.md`.

## Key Types (gateway-client.ts)

- `GatewayConfig` — url, token, password
- `ScenarioResult` — standard shape returned by every scenario (scenario name, usage data, chat history, duration, error)
- `SessionUsageResult` — token counts and costs returned by `sessions.usage` RPC

## Adding a Scenario

1. Create `scenarios/<name>.ts` exporting `name`, `description`, and `run(config): Promise<ScenarioResult>`
2. Add the filename (without extension) to the `scenarioFiles` array in `run-all.ts`
3. Follow the existing pattern: create session key via `newSessionKey()`, call `runAgent()`, wait 2s for usage flush, then fetch usage+history

## Environment

Requires a running OpenClaw gateway. Configure via:
- `OPENCLAW_GATEWAY_URL` (default: `ws://127.0.0.1:18789`)
- `OPENCLAW_GATEWAY_TOKEN` or `OPENCLAW_GATEWAY_PASSWORD`
