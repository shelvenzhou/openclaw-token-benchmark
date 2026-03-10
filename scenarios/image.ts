/**
 * Scenario: Image Analysis
 *
 * Tests token usage when asking the agent to analyze an image.
 * The user should place a sample file at data/sample.png (or .jpg/.webp).
 */

import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { GatewayConfig, ScenarioResult } from "../gateway-client.js";
import { runAgent, getSessionUsage, getChatHistory, newSessionKey } from "../gateway-client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const name = "image";
export const description = "Analyze image content: describe visuals, extract text, identify objects";

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

function findSampleImage(): string | null {
  for (const ext of IMAGE_EXTENSIONS) {
    const p = resolve(__dirname, `../data/sample${ext}`);
    if (existsSync(p)) return p;
  }
  return null;
}

export async function run(config: GatewayConfig): Promise<ScenarioResult> {
  const sessionKey = newSessionKey(name);
  const start = Date.now();

  const imagePath = findSampleImage();

  if (!imagePath) {
    return {
      scenario: name,
      description,
      sessionKey,
      agentResponse: {
        runId: "",
        status: "error",
        error: `Missing sample image — place a file at data/sample.{${IMAGE_EXTENSIONS.map((e) => e.slice(1)).join(",")}}`,
      },
      usage: null,
      chatHistory: null,
      durationMs: Date.now() - start,
      error: "Missing sample image file in data/",
    };
  }

  const message = `Please analyze the image at ${imagePath}. Describe what you see in detail: identify objects, people, text, colors, and overall composition. If there is any text in the image, extract it.`;

  try {
    const agentResponse = await runAgent(config, {
      message,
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
