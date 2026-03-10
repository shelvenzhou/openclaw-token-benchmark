# Token Usage Analysis Report

Generated: 2026-03-10T01:59:44.074Z
Scenarios run: 1 (1 successful, 0 failed)

## 1. Token Usage Overview

| Scenario | Input | Output | Cache Read | Cache Write | Total | Cost |
|----------|------:|-------:|-----------:|------------:|------:|-----:|
| multi-turn | 6,214 | 5,220 | 52,352 | 0 | 63,786 | $0.0665 |

## 2. Context Cache Analysis

| Scenario | Cache Hit Rate | Cache Savings | Input Cost | Cache Read Cost |
|----------|---------------:|--------------:|-----------:|----------------:|
| multi-turn | 89.4% | 47.0% | $0.007768 | $0.006544 |

### Cache Observations

- **Average cache hit rate**: 89.4%
- **High cache utilization**: multi-turn

## 3. Token Efficiency

| Scenario | Output % | Input/Output Ratio | Duration |
|----------|---------:|-------------------:|---------:|
| multi-turn | 8.2% | 1.2:1 | 67.6s |

### Efficiency Observations


## 4. Cost Breakdown

- **Total cost across all scenarios**: $0.0665
- **Input cost**: $0.0078 (11.7%)
- **Output cost**: $0.0522 (78.5%)
- **Cache read cost**: $0.0065 (9.8%)
- **Cache write cost**: $0.0000 (0.0%)

## 5. Multi-Turn Conversation Growth

This section shows how token usage grows as conversation history accumulates 
in a single session. Each turn resends all previous messages as input.

| Turn | Input | Output | Cache Read | Total | Cost | Δ Cost |
|-----:|------:|-------:|-----------:|------:|-----:|-------:|
| 1 | 1,091 | 242 | 9,856 | 11,189 | $0.0050 | +$0.0050 |
| 2 | 2,421 | 570 | 19,712 | 22,703 | $0.0112 | +$0.0062 |
| 3 | 4,126 | 3,371 | 29,568 | 37,065 | $0.0426 | +$0.0314 |
| 4 | 5,255 | 4,583 | 40,448 | 50,286 | $0.0575 | +$0.0149 |
| 5 | 6,214 | 5,220 | 52,352 | 63,786 | $0.0665 | +$0.0091 |

### Growth Observations

- **Turn 1 cost**: $0.0050
- **Turn 5 cumulative cost**: $0.0665
- **Cost multiplier** (turn 5 vs turn 1): 13.3x
- **Average input token growth per turn**: +1,281 tokens
- **Implication**: A 10-turn conversation would cost ~0.13 — not 10x the single-turn cost, but significantly more due to history resending.