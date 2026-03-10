/**
 * Scenario: Programming Task
 *
 * Tests token usage for a typical coding task: implementing a function,
 * writing tests, and explaining the approach. Uses a hardcoded prompt
 * to ensure reproducibility.
 */

import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

export const name = "programming";
export const description = "Implement a LRU cache class with tests (hardcoded coding task)";

const CODING_PROMPT = `Write a TypeScript implementation of an LRU (Least Recently Used) cache with the following requirements:

1. Constructor takes a capacity parameter
2. \`get(key)\` — returns the value if present, -1 otherwise. Marks as recently used.
3. \`put(key, value)\` — inserts or updates. Evicts least recently used when at capacity.
4. \`size()\` — returns current number of entries
5. \`clear()\` — removes all entries

Also write comprehensive unit tests using Vitest that cover:
- Basic get/put operations
- Eviction when at capacity
- Access order updates on get
- Edge cases (capacity 0, capacity 1, overwrite existing key)

Put the implementation in \`lru-cache.ts\` and tests in \`lru-cache.test.ts\`.
Explain your design choices and time complexity for each operation.`;

export async function run(config: GatewayConfig): Promise<ScenarioResult> {
  const sessionKey = newSessionKey(name);
  const start = Date.now();

  try {
    const agentResponse = await runAgent(config, {
      message: CODING_PROMPT,
      sessionKey,
      timeout: 120_000,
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
