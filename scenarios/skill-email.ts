/**
 * Scenario: Skill + Email Summary
 *
 * Tests token usage when the email-summary skill is loaded and
 * the agent is asked to summarize a batch of emails from a JSON file.
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const name = "skill-email";
export const description = "Email summary using the email-summary skill with 8 mocked emails";

export async function run(config: GatewayConfig): Promise<ScenarioResult> {
  const sessionKey = newSessionKey(name);
  const start = Date.now();

  // Load the mock email data — this will be included in the message
  const emailData = readFileSync(
    resolve(__dirname, "../data/emails/inbox.json"),
    "utf-8",
  );

  const message = `Here are my recent emails in JSON format. Please use the email-summary skill to give me a daily digest with priorities, action items, and FYI categories.

\`\`\`json
${emailData}
\`\`\``;

  try {
    const agentResponse = await runAgent(config, {
      message,
      sessionKey,
    });

    // small delay to let usage data flush
    await new Promise((r) => setTimeout(r, 2000));

    const [usageResult, historyResult] = await Promise.all([
      getSessionUsage(config, sessionKey),
      getChatHistory(config, sessionKey),
    ]);
    const sessionUsage = usageResult.sessions?.[0]?.usage ?? null;

    return {
      scenario: name,
      description,
      sessionKey,
      agentResponse,
      usage: sessionUsage,
      chatHistory: historyResult.messages ?? null,
      durationMs: Date.now() - start,
    };
  } catch (error) {
    return {
      scenario: name,
      description,
      sessionKey,
      agentResponse: { runId: "", status: "error", error: String(error) },
      usage: null,
      chatHistory: null,
      durationMs: Date.now() - start,
      error: String(error),
    };
  }
}
