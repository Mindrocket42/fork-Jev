---
name: jev
description: Use TypeSafe Jev for typed judgments (Choice, Score, Noul) instead of asking a chat model to classify. Pair with a generative model for prose. Use when classifying, routing, scoring, guardrailing, or the user runs /jev.
---

# Jev — System One judgments

Jev is TypeSafe's decision model, accessed in this repo through OpenRouter. Use the existing Python or TypeScript client to send the state and typed questions and parse the answers.

```http
POST https://openrouter.ai/api/alpha/decisions
Authorization: Bearer $OPENROUTER_API_KEY
```

Use the environment key and keep its value out of logs. The provider request uses model `typesafe/jev-1.14`, a state string, and typed questions. The response includes the model's probabilities.

## When to call Jev

- Classify, route, score, guardrail, re-rank, verify a citation or tool trace
- You need a value software can `if` on, with a probability
- You would otherwise prompt an LLM to "return JSON"

## When not to

- Writing, explaining, coding, chatting
- Counting, arithmetic, date math (do that in code)
- Open-ended extraction (candidate-generate, then Choice)

## Three primitives

| Type | Returns | Use |
|------|---------|-----|
| `choice` | `choice`, `probabilities`, `confidence` | One of a closed set (≤255) |
| `score` | `score`, `legend`, `probabilities`, `confidence` | Ordered rubric; can land between levels |
| `noul` | `noul` (0–1) | P(yes). No separate confidence field |

Question IDs identify results. Put the whole question in `instructions`.

## Rules

1. Ask every independent question in **one** request (speculative fan-out).
2. Keep control flow, weights, and side effects in **code**.
3. Gate on **confidence** for Choice/Score; gate on the **probability** for Noul.
4. Do not reuse a Noul threshold on a Choice.
5. Send only the state the questions need. Point at fields with `` `ticket.messages[0].text` ``.
6. A second HTTP call is only for true dependencies (next options or next state cannot be built yet).
7. Use `typesafe/jev-1.14` through OpenRouter.

## Minimal client input

```json
{
  "state": "I was charged twice. Please refund the duplicate today.",
  "questions": {
    "department": {
      "type": "choice",
      "instructions": "Which team should handle this?",
      "criteria": {
        "billing": "Payments and refunds",
        "technical": "Bugs or integrations",
        "other": "Neither fits"
      }
    },
    "refund_requested": {
      "type": "noul",
      "instructions": "Does the message request a refund?"
    },
    "urgency": {
      "type": "score",
      "instructions": "How time-sensitive is this?",
      "criteria": ["No deadline", "Within a week", "Today or sooner"]
    }
  }
}
```

Official skill and cookbooks: https://docs.typesafe.ai/agent-skill

Sibling skills in this repo: `skills/jev-fanout`, `skills/jev-guardrail`, `skills/jev-route`.
