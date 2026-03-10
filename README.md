# OpenClaw Token Usage Benchmark

Automated benchmark suite that measures token consumption across common OpenClaw use cases.

## Prerequisites

1. OpenClaw gateway running locally (default `ws://127.0.0.1:18789`)
2. Gateway auth configured via environment variables
3. The `email-summary` skill installed (copy from `openclaw/skills/email-summary/`)

## Setup

```bash
cd benchmarks/token-usage
npm install

# Set gateway credentials
export OPENCLAW_GATEWAY_URL="ws://127.0.0.1:18789"
export OPENCLAW_GATEWAY_TOKEN="your-token-here"
```

## Sample files (user-provided)

Place these in `data/` before running the relevant scenarios:

- `data/sample.pdf` — any PDF document (for the `pdf` scenario)
- `data/sample.mp4` — any video file (for the `video` scenario)
- `data/sample.png` — any image file (for the `image` scenario; `.jpg`, `.jpeg`, `.webp` also accepted)

## Usage

```bash
# List available scenarios
npm run bench -- --list

# Run all scenarios
npm run bench

# Run specific scenarios
npm run bench -- --scenario skill-email
npm run bench -- --scenario cron,web-fetch,programming

# Analyze results (uses latest result file by default)
npm run analyze

# Analyze a specific result file
npm run analyze -- --input results/bench-2026-03-09T10-00-00-000Z.json
npm run analyze -- -i results/bench-2026-03-09T10-00-00-000Z.json
```

## Scenarios

| Name | Description |
|------|-------------|
| `skill-email` | Email summary skill with 8 mocked emails |
| `pdf` | Read and summarize a PDF document |
| `video` | Analyze video: key frames, visuals, and speech |
| `image` | Analyze image: describe visuals, extract text, identify objects |
| `programming` | Implement an LRU cache with tests |
| `cron` | Simulated periodic health check (main-session + isolated modes) |
| `web-fetch` | Fetch and summarize a Wikipedia page |
| `multi-turn` | 5-turn conversation measuring token growth from history accumulation |

## Output

- `results/bench-<timestamp>.json` — raw results per run
- `results/analysis.md` — markdown report with token usage tables, cache analysis, and cost projections
