# Token Usage Analysis Report

Generated: 2026-03-10T02:00:48.015Z
Scenarios run: 8 (8 successful, 0 failed)

## 1. Token Usage Overview

| Scenario | Input | Output | Cache Read | Cache Write | Total | Cost |
|----------|------:|-------:|-----------:|------------:|------:|-----:|
| skill-email | 3,057 | 733 | 22,272 | 0 | 26,062 | $0.0139 |
| pdf | 13,135 | 1,772 | 77,312 | 0 | 92,219 | $0.0438 |
| video | 14,724 | 5,403 | 257,920 | 0 | 278,047 | $0.1047 |
| image | 3,903 | 281 | 29,568 | 0 | 33,752 | $0.0114 |
| programming | 4,717 | 2,334 | 31,616 | 0 | 38,667 | $0.0332 |
| cron-main | 1,243 | 204 | 9,856 | 0 | 11,303 | $0.0048 |
| cron-isolated | 1,066 | 86 | 6,784 | 0 | 7,936 | $0.0030 |
| web-fetch | 105,620 | 2,130 | 211,968 | 0 | 319,718 | $0.1798 |

## 2. Context Cache Analysis

| Scenario | Cache Hit Rate | Cache Savings | Input Cost | Cache Read Cost |
|----------|---------------:|--------------:|-----------:|----------------:|
| skill-email | 87.9% | 64.3% | $0.003821 | $0.002784 |
| pdf | 85.5% | 66.5% | $0.016419 | $0.009664 |
| video | 94.6% | 73.5% | $0.018405 | $0.032240 |
| image | 88.3% | 74.5% | $0.004879 | $0.003696 |
| programming | 87.0% | 51.7% | $0.005896 | $0.003952 |
| cron-main | 88.8% | 69.7% | $0.001554 | $0.001232 |
| cron-isolated | 86.4% | 71.5% | $0.001333 | $0.000848 |
| web-fetch | 66.7% | 57.0% | $0.132025 | $0.026496 |

### Cache Observations

- **Average cache hit rate**: 85.7%
- **High cache utilization**: skill-email, pdf, video, image, programming, cron-main, cron-isolated, web-fetch

## 3. Token Efficiency

| Scenario | Output % | Input/Output Ratio | Duration |
|----------|---------:|-------------------:|---------:|
| skill-email | 2.8% | 4.2:1 | 25.6s |
| pdf | 1.9% | 7.4:1 | 39.8s |
| video | 1.9% | 2.7:1 | 120.7s |
| image | 0.8% | 13.9:1 | 13.1s |
| programming | 6.0% | 2.0:1 | 23.0s |
| cron-main | 1.8% | 6.1:1 | 6.5s |
| cron-isolated | 1.1% | 12.4:1 | 4.0s |
| web-fetch | 0.7% | 49.6:1 | 47.7s |

### Efficiency Observations

- **High input/output ratio** (image, cron-isolated, web-fetch): These scenarios send a lot of context relative to the response. Consider whether all that context is needed.

## 4. Cost Breakdown

- **Total cost across all scenarios**: $0.3947
- **Input cost**: $0.1843 (46.7%)
- **Output cost**: $0.1294 (32.8%)
- **Cache read cost**: $0.0809 (20.5%)
- **Cache write cost**: $0.0000 (0.0%)

## 5. Cron Job Cost Projection

### cron-main — Cron main-session: health-check

| Frequency | Runs/Day | Daily Cost | Monthly Cost | Yearly Cost |
|-----------|--------:|-----------:|-------------:|------------:|
| Every 5 min | 288 | $1.3898 | $41.69 | $507.28 |
| Every 15 min | 96 | $0.4633 | $13.90 | $169.09 |
| Every 30 min | 48 | $0.2316 | $6.95 | $84.55 |
| Hourly | 24 | $0.1158 | $3.47 | $42.27 |
| Every 6 hours | 4 | $0.0193 | $0.58 | $7.05 |
| Daily | 1 | $0.0048 | $0.14 | $1.76 |

*Per-execution cost: $0.004826 (11,303 tokens)*

### cron-isolated — Cron isolated: health-check

| Frequency | Runs/Day | Daily Cost | Monthly Cost | Yearly Cost |
|-----------|--------:|-----------:|-------------:|------------:|
| Every 5 min | 288 | $0.8757 | $26.27 | $319.62 |
| Every 15 min | 96 | $0.2919 | $8.76 | $106.54 |
| Every 30 min | 48 | $0.1459 | $4.38 | $53.27 |
| Hourly | 24 | $0.0730 | $2.19 | $26.63 |
| Every 6 hours | 4 | $0.0122 | $0.36 | $4.44 |
| Daily | 1 | $0.0030 | $0.09 | $1.11 |

*Per-execution cost: $0.003040 (7,936 tokens)*
