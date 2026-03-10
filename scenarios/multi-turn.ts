/**
 * Scenario: Multi-Turn Conversation
 *
 * Measures how token usage grows as conversation history accumulates.
 * Sends a sequence of related messages in the SAME session and captures
 * per-turn usage, demonstrating the quadratic cost growth of chat history.
 *
 * This is the most realistic scenario — most users don't start a new session
 * for each question.
 */

import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

export const name = "multi-turn";
export const description = "Multi-turn conversation: 5 turns in one session, measuring history growth";

/**
 * A realistic 5-turn programming conversation where the user iterates.
 * Each turn builds on the previous — exactly how people actually use chat.
 */
const TURNS = [
  // Turn 1: Initial request
  "Write a TypeScript function called `debounce` that takes a callback and a delay in ms, and returns a debounced version of that function.",

  // Turn 2: Follow-up refinement
  "Good, but can you add a `leading` option so it fires on the leading edge instead of the trailing edge? Also add proper TypeScript generics so the return type matches the input function.",

  // Turn 3: Bug fix
  "There's a bug — when `leading` is true and the function is called rapidly, it fires on every call instead of only the first. The timer should prevent re-firing until the delay has elapsed. Fix it.",

  // Turn 4: Tests
  "Now write unit tests for this using Vitest. Cover: basic trailing debounce, leading edge mode, cancel method, rapid calls, and that the correct arguments are forwarded.",

  // Turn 5: Documentation
  "Add JSDoc comments to the debounce function with @param, @returns, @example tags. Also explain the time complexity and memory usage.",
];

type TurnResult = {
  turn: number;
  message: string;
  usage: ScenarioResult["usage"];
  durationMs: number;
  error?: string;
};

export async function run(config: GatewayConfig): Promise<ScenarioResult & { turns: TurnResult[] }> {
  // Use a single session for all turns — this is the whole point
  const sessionKey = newSessionKey(name);
  const start = Date.now();
  const turnResults: TurnResult[] = [];

  for (let i = 0; i < TURNS.length; i++) {
    const turnStart = Date.now();
    const turnNum = i + 1;
    console.log(`  [multi-turn] Turn ${turnNum}/${TURNS.length}: "${TURNS[i].slice(0, 60)}..."`);

    try {
      await runAgent(config, {
        message: TURNS[i],
        sessionKey, // same session!
        timeout: 120_000,
      });

      // Let usage data flush
      await new Promise((r) => setTimeout(r, 2000));

      const usageResult = await getSessionUsage(config, sessionKey);
      const sessionUsage = usageResult.sessions?.[0]?.usage ?? null;

      turnResults.push({
        turn: turnNum,
        message: TURNS[i],
        usage: sessionUsage,
        durationMs: Date.now() - turnStart,
      });

      console.log(
        `  [multi-turn] Turn ${turnNum} done: ` +
        `input=${sessionUsage?.input?.toLocaleString() ?? "?"}, ` +
        `output=${sessionUsage?.output?.toLocaleString() ?? "?"}, ` +
        `total=${sessionUsage?.totalTokens?.toLocaleString() ?? "?"}, ` +
        `cost=$${sessionUsage?.totalCost?.toFixed(4) ?? "?"}`,
      );
    } catch (error) {
      turnResults.push({
        turn: turnNum,
        message: TURNS[i],
        usage: null,
        durationMs: Date.now() - turnStart,
        error: String(error),
      });
      console.error(`  [multi-turn] Turn ${turnNum} failed: ${error}`);
      // Continue with remaining turns even if one fails
    }
  }

  // Fetch final chat history
  let chatHistory: ScenarioResult["chatHistory"] = null;
  try {
    const historyResult = await getChatHistory(config, sessionKey);
    chatHistory = historyResult.messages ?? null;
  } catch {}

  // The final usage is the cumulative total across all turns
  const finalUsage = turnResults[turnResults.length - 1]?.usage ?? null;

  return {
    scenario: name,
    description,
    sessionKey,
    agentResponse: { runId: "", status: "ok" },
    usage: finalUsage,
    chatHistory,
    durationMs: Date.now() - start,
    turns: turnResults,
  };
}
