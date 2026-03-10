/**
 * Scenario: Cron Job
 *
 * Tests token usage for a typical cron job, matching OpenClaw's actual cron
 * execution paths. OpenClaw supports two cron modes:
 *
 * 1. **Main session** (`cron-main`): The cron event is wrapped by
 *    `buildCronEventPrompt()` and injected into the heartbeat runner's main
 *    session. The wrapper adds "A scheduled reminder has been triggered..."
 *    framing around the event content.
 *
 * 2. **Isolated** (`cron-isolated`): A dedicated agent turn runs in a fresh
 *    `cron:<jobId>` session with no prior history. The prompt is prefixed
 *    with `[cron:<jobId> <jobName>]` and a current-time line for traceability.
 *
 * Both modes are tested to capture the token overhead each path introduces.
 */

import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory } from "../gateway-client.js";

export const name = "cron";
export const description = "Cron job token cost (main-session + isolated modes)";

// ---------------------------------------------------------------------------
// Shared simulated status data (the "event content" the cron job carries)
// ---------------------------------------------------------------------------

const SYSTEM_STATUS = `Simulated system status:
- API latency: 142ms avg (normal)
- Error rate: 0.02% (normal)
- CPU: 45% (normal)
- Memory: 72% (watch)
- Disk: 88% (warning — approaching threshold)
- Active sessions: 1,247
- Queue depth: 3 (normal)
- Last deploy: 6 hours ago (stable)`;

const CRON_TASK = `Perform a quick system health check:

1. Report the current time and date
2. Check if there are any high-priority issues to flag
3. Summarize: "All systems operational" or list any concerns

Keep your response concise — under 100 words. This runs every 15 minutes so brevity matters.

${SYSTEM_STATUS}`;

// ---------------------------------------------------------------------------
// Prompt builders — mirrors OpenClaw's src/infra/heartbeat-events-filter.ts
// and src/cron/isolated-agent/run.ts
// ---------------------------------------------------------------------------

/**
 * Replicates `buildCronEventPrompt()` from OpenClaw.
 * Used for main-session cron jobs where the event is delivered via heartbeat.
 */
function buildCronEventPrompt(
  pendingEvents: string[],
  opts?: { deliverToUser?: boolean },
): string {
  const deliverToUser = opts?.deliverToUser ?? true;
  const eventText = pendingEvents.join("\n").trim();
  if (!eventText) {
    if (!deliverToUser) {
      return (
        "A scheduled cron event was triggered, but no event content was found. " +
        "Handle this internally and reply HEARTBEAT_OK when nothing needs user-facing follow-up."
      );
    }
    return (
      "A scheduled cron event was triggered, but no event content was found. " +
      "Reply HEARTBEAT_OK."
    );
  }
  if (!deliverToUser) {
    return (
      "A scheduled reminder has been triggered. The reminder content is:\n\n" +
      eventText +
      "\n\nHandle this reminder internally. Do not relay it to the user unless explicitly requested."
    );
  }
  return (
    "A scheduled reminder has been triggered. The reminder content is:\n\n" +
    eventText +
    "\n\nPlease relay this reminder to the user in a helpful and friendly way."
  );
}

/**
 * Replicates the isolated-cron prompt prefix from OpenClaw's
 * `runCronIsolatedAgentTurn()` in src/cron/isolated-agent/run.ts.
 */
function buildIsolatedCronPrompt(
  jobId: string,
  jobName: string,
  message: string,
): string {
  const now = new Date();
  const localTime = now.toLocaleString("en-US", { timeZone: "UTC" });
  const utcTime = now.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  return `[cron:${jobId} ${jobName}]\nCurrent time: ${localTime} (UTC) / ${utcTime}\n\n${message}`;
}

// ---------------------------------------------------------------------------
// Sub-scenario runner
// ---------------------------------------------------------------------------

type CronMode = "main-session" | "isolated";

async function runCronMode(
  config: GatewayConfig,
  mode: CronMode,
): Promise<ScenarioResult> {
  const jobId = `bench-${Date.now()}`;
  const jobName = "health-check";
  const scenarioName = mode === "main-session" ? "cron-main" : "cron-isolated";

  // Session key format differs per mode, but both need the agent:main: prefix
  // for the gateway API to resolve them correctly.
  const sessionKey =
    mode === "main-session"
      ? `agent:main:bench-cron-main-${Date.now()}`
      : `agent:main:cron:${jobId}`;

  // Build the prompt the same way OpenClaw does
  const message =
    mode === "main-session"
      ? buildCronEventPrompt([CRON_TASK], { deliverToUser: false })
      : buildIsolatedCronPrompt(jobId, jobName, CRON_TASK);

  const start = Date.now();

  try {
    const agentResponse = await runAgent(config, {
      message,
      sessionKey,
      timeout: 30_000,
    });

    await new Promise((r) => setTimeout(r, 2000));

    const [usageResult, historyResult] = await Promise.all([
      getSessionUsage(config, sessionKey),
      getChatHistory(config, sessionKey),
    ]);
    const sessionUsage = usageResult.sessions?.[0]?.usage ?? null;

    return {
      scenario: scenarioName,
      description: `Cron ${mode}: ${jobName}`,
      sessionKey,
      agentResponse,
      usage: sessionUsage,
      chatHistory: historyResult.messages ?? null,
      durationMs: Date.now() - start,
    };
  } catch (error) {
    return {
      scenario: scenarioName,
      description: `Cron ${mode}: ${jobName}`,
      sessionKey,
      agentResponse: { runId: "", status: "error", error: String(error) },
      usage: null,
      chatHistory: null,
      durationMs: Date.now() - start,
      error: String(error),
    };
  }
}

// ---------------------------------------------------------------------------
// Exported scenario entry point
// ---------------------------------------------------------------------------

/**
 * Runs both cron modes and returns the isolated-job result as the primary
 * result (since isolated cron is the more common and cost-relevant path).
 * The main-session result is attached under `extra`.
 */
export async function run(config: GatewayConfig): Promise<ScenarioResult & { modes?: ScenarioResult[] }> {
  const [mainResult, isolatedResult] = await Promise.all([
    runCronMode(config, "main-session"),
    runCronMode(config, "isolated"),
  ]);

  // Return isolated as the primary result, include both in modes[]
  return {
    ...isolatedResult,
    scenario: name,
    description,
    modes: [mainResult, isolatedResult],
  };
}
