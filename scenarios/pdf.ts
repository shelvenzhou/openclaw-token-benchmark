/**
 * Scenario: PDF Reading
 *
 * Tests token usage when asking the agent to read and summarize a PDF.
 * The user should place a sample PDF at data/sample.pdf before running.
 */

import { existsSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const name = "pdf";
export const description = "Read and summarize a PDF document";

export async function run(config: GatewayConfig): Promise<ScenarioResult> {
  const sessionKey = newSessionKey(name);
  const start = Date.now();

  const pdfPath = resolve(__dirname, "../data/sample.pdf");

  if (!existsSync(pdfPath)) {
    return {
      scenario: name,
      description,
      sessionKey,
      agentResponse: { runId: "", status: "error", error: "Missing data/sample.pdf — place a sample PDF file there" },
      usage: null,
      chatHistory: null,
      durationMs: Date.now() - start,
      error: "Missing data/sample.pdf",
    };
  }

  const pdfSize = statSync(pdfPath).size;

  console.log(`  [debug] PDF path: ${pdfPath}`);
  console.log(`  [debug] PDF size: ${pdfSize} bytes`);
  console.log(`  [debug] Session key: ${sessionKey}`);
  console.log(`  [debug] Gateway URL: ${config.url}`);
  console.log(`  [debug] Auth: token=${!!config.token}, password=${!!config.password}`);

  // In real usage (e.g. Telegram), documents are downloaded to the local
  // filesystem and the agent receives the file path via MediaPath context.
  // Mimic that flow: point the agent at the local PDF path.
  const message = `Please read the PDF document at ${pdfPath} and provide a comprehensive summary. Include the main topics, key points, and any actionable items.`;

  try {
    console.log(`  [debug] Sending agent request...`);
    const agentResponse = await runAgent(config, {
      message,
      sessionKey,
    });
    console.log(`  [debug] Agent response status: ${agentResponse.status}, runId: ${agentResponse.runId}`);
    if (agentResponse.error) console.log(`  [debug] Agent error: ${agentResponse.error}`);
    if (agentResponse.summary) console.log(`  [debug] Agent summary: ${agentResponse.summary.slice(0, 200)}...`);

    await new Promise((r) => setTimeout(r, 2000));

    console.log(`  [debug] Fetching usage and chat history...`);
    const [usageResult, historyResult] = await Promise.all([
      getSessionUsage(config, sessionKey),
      getChatHistory(config, sessionKey),
    ]);
    const sessionUsage = usageResult.sessions?.[0]?.usage ?? null;
    console.log(`  [debug] Usage sessions found: ${usageResult.sessions?.length ?? 0}`);
    console.log(`  [debug] Usage data: ${sessionUsage ? JSON.stringify(sessionUsage) : "null"}`);
    console.log(`  [debug] Chat history messages: ${historyResult.messages?.length ?? 0}`);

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
    const err = error as Error;
    console.error(`  [debug] CAUGHT ERROR: ${err.message}`);
    console.error(`  [debug] Error stack: ${err.stack}`);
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
