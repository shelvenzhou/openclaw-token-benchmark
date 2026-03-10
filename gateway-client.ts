/**
 * Lightweight gateway RPC client for benchmarking.
 * Speaks the OpenClaw gateway WebSocket JSON-RPC protocol directly,
 * without importing the full OpenClaw codebase.
 */

import crypto, { randomUUID } from "node:crypto";
import WebSocket from "ws";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type GatewayConfig = {
  url: string;       // e.g. "ws://127.0.0.1:18789"
  token?: string;    // gateway auth token
  password?: string; // gateway auth password
};

export type NormalizedUsage = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
};

export type SessionUsageResult = {
  sessions: Array<{
    key: string;
    label?: string;
    model?: string;
    usage: {
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite: number;
      totalTokens: number;
      totalCost: number;
      inputCost: number;
      outputCost: number;
      cacheReadCost: number;
      cacheWriteCost: number;
    } | null;
  }>;
  totals: Record<string, unknown>;
  aggregates: Record<string, unknown>;
};

export type AgentResponse = {
  runId: string;
  status: "accepted" | "ok" | "error";
  acceptedAt?: number;
  summary?: string;
  result?: unknown;
  error?: string;
};

export type ChatHistoryResult = {
  sessionKey: string;
  sessionId?: string;
  messages: Array<Record<string, unknown>>;
  thinkingLevel?: string;
  verboseLevel?: string;
};

export type ScenarioResult = {
  scenario: string;
  description: string;
  sessionKey: string;
  agentResponse: AgentResponse;
  usage: SessionUsageResult["sessions"][0]["usage"] | null;
  chatHistory: ChatHistoryResult["messages"] | null;
  durationMs: number;
  error?: string;
};

// ---------------------------------------------------------------------------
// Protocol helpers
// ---------------------------------------------------------------------------

const PROTOCOL_VERSION = 3; // must match openclaw/src/gateway/protocol/schema/protocol-schemas.ts

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

function base64UrlEncode(buf: Buffer): string {
  return buf.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

/** Generate an ephemeral Ed25519 device identity for the benchmark client. */
function generateBenchDevice() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const spki = publicKey.export({ type: "spki", format: "der" }) as Buffer;
  const raw = spki.length === ED25519_SPKI_PREFIX.length + 32 &&
    spki.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX)
    ? spki.subarray(ED25519_SPKI_PREFIX.length)
    : spki;
  const deviceId = crypto.createHash("sha256").update(raw).digest("hex");
  const publicKeyBase64Url = base64UrlEncode(raw);
  return { deviceId, publicKeyBase64Url, privateKeyPem };
}

function buildDeviceAuthPayload(params: {
  deviceId: string;
  clientId: string;
  clientMode: string;
  role: string;
  scopes: string[];
  signedAtMs: number;
  token: string;
}): string {
  return [
    "v1",
    params.deviceId,
    params.clientId,
    params.clientMode,
    params.role,
    params.scopes.join(","),
    String(params.signedAtMs),
    params.token,
  ].join("|");
}

// Lazily generated once per process
let _benchDevice: ReturnType<typeof generateBenchDevice> | null = null;
function getBenchDevice() {
  if (!_benchDevice) _benchDevice = generateBenchDevice();
  return _benchDevice;
}

function buildRequestFrame(method: string, params: unknown) {
  return JSON.stringify({
    type: "req",
    id: randomUUID(),
    method,
    params,
  });
}

function buildConnectFrame(config: GatewayConfig) {
  const auth: Record<string, string> = {};
  if (config.token) auth.token = config.token;
  if (config.password) auth.password = config.password;

  const role = "operator";
  const scopes = ["operator.admin", "operator.read", "operator.write"];
  const clientId = "cli";
  const clientMode = "cli";

  const device = getBenchDevice();
  const signedAt = Date.now();
  const payload = buildDeviceAuthPayload({
    deviceId: device.deviceId,
    clientId,
    clientMode,
    role,
    scopes,
    signedAtMs: signedAt,
    token: config.token ?? "",
  });
  const key = crypto.createPrivateKey(device.privateKeyPem);
  const signature = base64UrlEncode(crypto.sign(null, Buffer.from(payload, "utf8"), key) as Buffer);

  return buildRequestFrame("connect", {
    minProtocol: PROTOCOL_VERSION,
    maxProtocol: PROTOCOL_VERSION,
    client: {
      id: clientId,
      displayName: "Token Benchmark",
      version: "1.0.0",
      platform: process.platform,
      mode: clientMode,
      instanceId: randomUUID(),
    },
    device: {
      id: device.deviceId,
      publicKey: device.publicKeyBase64Url,
      signedAt,
      signature,
    },
    caps: [],
    role,
    scopes,
    ...(Object.keys(auth).length > 0 ? { auth } : {}),
  });
}

// ---------------------------------------------------------------------------
// Core RPC call
// ---------------------------------------------------------------------------

export async function callGateway<T = Record<string, unknown>>(
  config: GatewayConfig,
  method: string,
  params: unknown,
  opts: { expectFinal?: boolean; timeoutMs?: number } = {},
): Promise<T> {
  const { expectFinal = false, timeoutMs = 120_000 } = opts;

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let connected = false;
    const ws = new WebSocket(config.url);

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        ws.close();
        reject(new Error(`Gateway timeout after ${timeoutMs}ms for ${method}`));
      }
    }, timeoutMs);

    const finish = (err?: Error, value?: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      if (err) reject(err);
      else resolve(value as T);
    };

    ws.on("error", (err) => finish(err as Error));
    ws.on("close", (code, reason) => {
      if (!settled) finish(new Error(`WS closed (${code}): ${reason}`));
    });

    // Build the connect frame once so we can track its id
    const connectFrame = buildConnectFrame(config);
    const connectFrameId = JSON.parse(connectFrame).id as string;

    ws.on("open", () => {
      ws.send(connectFrame);
    });

    ws.on("message", (data) => {
      let frame: any;
      try {
        frame = JSON.parse(data.toString());
      } catch {
        return; // ignore non-JSON frames
      }

      // Handle response frames
      if (frame.type === "res") {
        // Check for errors
        if (frame.ok === false || frame.error) {
          const errMsg = frame.error?.message ?? JSON.stringify(frame.error ?? frame);
          finish(new Error(`RPC error (${connected ? method : "connect"}): ${errMsg}`));
          return;
        }

        // Connect response — send the actual request
        if (!connected && frame.id === connectFrameId) {
          connected = true;
          ws.send(buildRequestFrame(method, params));
          return;
        }

        // Method response
        if (connected) {
          const result = frame.result ?? frame.payload ?? frame;

          // If expectFinal, skip "accepted" status and wait for final
          if (expectFinal && result?.status === "accepted") {
            return; // wait for the final response
          }

          finish(undefined, result as T);
          return;
        }
      }

      // Handle event frames (tick, etc.) — ignore them
      if (frame.type === "evt") {
        return;
      }
    });
  });
}

// ---------------------------------------------------------------------------
// High-level helpers
// ---------------------------------------------------------------------------

export function newIdempotencyKey(): string {
  return randomUUID();
}

export function newSessionKey(scenario: string): string {
  return `agent:main:bench-token-usage-${scenario}-${Date.now()}`;
}

/**
 * Send a message to the agent and wait for completion.
 */
export async function runAgent(
  config: GatewayConfig,
  params: {
    message: string;
    sessionKey: string;
    extraSystemPrompt?: string;
    attachments?: Array<{ type?: string; mimeType?: string; fileName?: string; content?: unknown }>;
    timeout?: number;
  },
): Promise<AgentResponse> {
  return callGateway<AgentResponse>(config, "agent", {
    message: params.message,
    sessionKey: params.sessionKey,
    idempotencyKey: newIdempotencyKey(),
    deliver: false, // don't deliver to any channel
    ...(params.extraSystemPrompt ? { extraSystemPrompt: params.extraSystemPrompt } : {}),
    ...(params.attachments ? { attachments: params.attachments } : {}),
    ...(params.timeout ? { timeout: params.timeout } : {}),
  }, {
    expectFinal: true,
    timeoutMs: params.timeout ?? 120_000,
  });
}

/**
 * Query token usage for a specific session.
 */
export async function getSessionUsage(
  config: GatewayConfig,
  sessionKey: string,
): Promise<SessionUsageResult> {
  return callGateway<SessionUsageResult>(config, "sessions.usage", {
    key: sessionKey,
    includeContextWeight: true,
  }, { timeoutMs: 30_000 });
}

/**
 * Fetch the full chat history (messages) for a session.
 */
export async function getChatHistory(
  config: GatewayConfig,
  sessionKey: string,
  limit = 200,
): Promise<ChatHistoryResult> {
  return callGateway<ChatHistoryResult>(config, "chat.history", {
    sessionKey,
    limit,
  }, { timeoutMs: 30_000 });
}

/**
 * Load gateway config from environment variables.
 */
export function loadBenchConfig(): GatewayConfig {
  return {
    url: process.env.OPENCLAW_GATEWAY_URL ?? "ws://127.0.0.1:18789",
    token: process.env.OPENCLAW_GATEWAY_TOKEN,
    password: process.env.OPENCLAW_GATEWAY_PASSWORD,
  };
}
