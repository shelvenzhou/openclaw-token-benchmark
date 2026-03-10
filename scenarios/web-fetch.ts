/**
 * Scenario: Web Fetch
 *
 * Tests token usage when the agent fetches a webpage and summarizes it.
 * Uses a well-known, stable URL to ensure reproducibility.
 */

import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

export const name = "web-fetch";
export const description = "Fetch a webpage and summarize its content";

const WEB_FETCH_PROMPT = `Please fetch the following URL and provide a comprehensive summary:

https://en.wikipedia.org/wiki/Large_language_model

Specifically:
1. What is the main topic about?
2. List the key sections and their main points
3. What are the most important facts or figures mentioned?
4. Keep the summary under 300 words`;

export async function run(config: GatewayConfig): Promise<ScenarioResult> {
  const sessionKey = newSessionKey(name);
  const start = Date.now();

  try {
    const agentResponse = await runAgent(config, {
      message: WEB_FETCH_PROMPT,
      sessionKey,
      timeout: 60_000,
    });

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
