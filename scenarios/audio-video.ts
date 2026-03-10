/**
 * Scenario: Video Processing
 *
 * Tests token usage when asking the agent to analyze video content.
 * The user should place a sample file at data/sample.mp4.
 */

import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const name = "video";
export const description = "Analyze video content: key frames, visuals, and speech";

export async function run(config: GatewayConfig): Promise<ScenarioResult> {
  const sessionKey = newSessionKey(name);
  const start = Date.now();

  const videoPath = resolve(__dirname, "../data/sample.mp4");

  if (!existsSync(videoPath)) {
    return {
      scenario: name,
      description,
      sessionKey,
      agentResponse: { runId: "", status: "error", error: "Missing data/sample.mp4" },
      usage: null,
      chatHistory: null,
      durationMs: Date.now() - start,
      error: "Missing data/sample.mp4 — place a sample video file there",
    };
  }

  const message = `Please analyze the video at ${videoPath}. Extract key frames, describe the visual content, and transcribe any speech.`;

  try {
    const agentResponse = await runAgent(config, {
      message,
      sessionKey,
      timeout: 300_000, // video processing can be slow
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
