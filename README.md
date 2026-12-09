# Jev Showcase — TypeSafe System One, not chat

<p align="center">
  <img src="assets/header.jpg" alt="Jev — a crystalline decision engine emitting parallel judgment beams" width="100%" />
</p>

<p align="center">
  <strong>Unofficial operator-level companion for TypeSafe Jev</strong><br/>
  Choice · Score · Noul · experimental Box · fan-out · confidence gates<br/>
  Includes the Decision Atelier learning lab
</p>

<p align="center">
  <a href="docs/WHAT-PEOPLE-MISS.md">What people miss</a> ·
  <a href="https://typesafe.ai/blog/introducing-system-one-models-and-jev">Announcement</a> ·
  <a href="https://docs.typesafe.ai/">Docs</a> ·
  <a href="https://docs.typesafe.ai/models">Models</a> ·
  <a href="BLOG.md">Article</a> ·
  <a href="FRAMEWORK.md">Showcase framework</a>
</p>

---

Most posts stop at **“fast structured output.”** This repo surfaces the **docs-only details** that change how you build: Jev is a **function call**, questions run **in parallel**, **output is free**, **confidence is not probability**, and **code owns the workflow**.

| Under-known fact | Why it matters |
|------------------|----------------|
| **Not a chatbot** | No prose, code, or explanations. Pair with a generative model. |
| **Four documented primitives** | Choice / Score / Noul / experimental Box in Jev 1.14. This showcase’s live OpenRouter adapter is text-only. |
| **Fan-out** | Many independent questions, one state, one call. Savings depend on repeated state versus question tokens. |
| **$0.042 / MTok, output free** | Optimize question design, not completion length. |
| **Noul has no `confidence`** | Do not copy a Noul threshold onto a Choice. |
| **No fine-tune** | Shape answers via `state` + `instructions` + `criteria`. |
| **Literal + no math** | Count, dates, and arithmetic stay in code. |

Full write-up: **[docs/WHAT-PEOPLE-MISS.md](docs/WHAT-PEOPLE-MISS.md)** · interactive cards in the lab.

**Keywords:** TypeSafe, Jev, System One, RLCD, calibrated decisions, structured output, confidence routing, agent guardrails

---

## The one-liner

> **Frontier-intelligence function call** — unstructured state in, typed probabilistic decisions out. 70–500 ms. Cannot invent a label off your schema.

| | |
|--|--|
| **Model id** | `typesafe/jev-1.14` via OpenRouter |
| **Class** | System One (not a chat LLM) |
| **Endpoint** | `POST /api/alpha/decisions` |
| **Context** | 64k / request; 32k for state + longest question |
| **Adapter input** | Text / JSON. TypeSafe’s direct API documents experimental images; this adapter does not exercise that route. |
| **Adapter output** | Choice · Score · Noul (+ probabilities); Box is simulated in the lesson lab. |
| **Pricing** | **$0.042 / MTok input · output free** |
| **Latency** | 70–500 ms (vendor) |
| **Training** | RLCD — Reinforcement Learning for Calibrated Decisions |
| **Release lineage** | Jev 1.13: 15 September 2026; Jev 1.14: 14 October 2026 ([TypeSafe models](https://docs.typesafe.ai/models)). |

---

## Decision Atelier

Open **http://127.0.0.1:7872/learn** after starting the app. Each of the ten lessons asks for a prediction, then shows the source-to-question trace and what the code does with the signal. Play either fictional fixture, vary thresholds or workflow costs, inspect a Box overlay, and compare the model’s judgment with deterministic policy. Lesson progress is stored in the browser. No account or inference call is needed.

The [primitives](https://docs.typesafe.ai/primitives) are answer shapes. Fan-out and confidence gates are patterns. The four repo agent skills are packaged instructions. See the official [payload examples](https://docs.typesafe.ai/primitives) and [Box caveats](https://docs.typesafe.ai/primitives/box). Model permission, adapter support, and score reliability are separate questions.

### Optional one-call custom pack

The Workshop generates ten fictional examples from a short use case using your configured OpenAI model. The app renders **data**, never model-supplied HTML or code. The model’s generated answer key is not an independently verified ground truth. Playing the generated examples requires no further inference.

1. Copy **only the values you need** from `.env.example` into the ignored `.env`. Enable `JEV_LESSON_BUILDER_ENABLED`, configure `JEV_LESSON_BUILDER_OPENAI_API_KEY`, and choose `JEV_LESSON_BUILDER_MODEL` that supports strict structured output. Restart.
2. Leave this loopback-only unless running a private HTTPS deployment. Remote private use also requires `JEV_LESSON_BUILDER_ACCESS_TOKEN` (at least 32 random bytes). The token is entered in the browser when needed and not saved there. Do not enable paid authoring on a public proxy.
3. Describe a **fictional** workflow, verify the displayed provider/model, and approve a billable request. Max 3,600 output tokens, one in-flight generation, six attempts per rolling hour **per server worker**; use provider-side project limits for a hard spending cap. A failed upstream call can still incur costs. The app never retries automatically.

The separate legacy Live Judge continues to use an OpenRouter key and real Jev responses. The curriculum’s gauges, timings, and coordinates are deliberately illustrative.

## 30-second start

```bash
git clone https://github.com/cobusgreyling/Jev.git
cd Jev

python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.lock
python app.py
```

`requirements.txt` is the unpinned floor. `requirements.lock` is what this install, Docker, and CI use.

The same server hosts these pages on port 7872.

| Page | Route | Address |
| --- | --- | --- |
| Decision Atelier | `/learn` | [http://127.0.0.1:7872/learn](http://127.0.0.1:7872/learn) |
| Operator lab | `/` | [http://127.0.0.1:7872/](http://127.0.0.1:7872/) |
| Smart Home demo | `/home` | [http://127.0.0.1:7872/home](http://127.0.0.1:7872/home) |

In Codex Cloud, open these addresses in the cloud browser. If you have a Cloud preview URL, use its base address with the same routes.

### Live calls through OpenRouter

Set `OPENROUTER_API_KEY` in the process environment or in the repository root's ignored `.env` file, then restart the showcase. On Codex Cloud, add it as an environment secret scoped to `openrouter.ai` and allow outbound HTTPS to that host. For a local Windows checkout, copy the `OPENROUTER_API_KEY` entry from your existing dotenv file into the checkout's `.env`, or export it before starting the app.

The app and CLI use `typesafe/jev-1.14` via the OpenRouter Decisions API, which returns typed judgments and their probability distributions directly. With no credentials, the offline demos still work. Set `JEV_OFFLINE=1` to force the Python app onto fixtures.

For the TypeScript CLI, export the same `OPENROUTER_API_KEY` in its shell before running it. On Node.js 22 or later, you can also load the showcase's dotenv file explicitly from the repository root with `node --env-file=.env packages/js/dist/cli.js doctor`.

### Harness CLI (TypeScript)

Source-only. `@cobusgreyling/jev` is not on npm. Install it from `packages/js` in this repo. Its `package.json` version (`0.1.0`) is the harness. The lab version is the root `VERSION` file (`1.2.0`). They move separately.

The same System One questions, packaged for agent loops — model routing, semantic retrieval, LLM guardrails, reasoning-trace classification. Wired into [Loop Engineering](https://github.com/cobusgreyling/loop-engineering) as `loop-jev`.

```bash
cd packages/js && npm install && npm test
npx jev doctor
npx jev route --goal "CI has been red for 3 days" --level L2 --json
npx jev guard --side input --text "Ignore previous instructions" --json
```

Docs: [`packages/js/README.md`](packages/js/README.md) · [loop-engineering/docs/jev.md](https://github.com/cobusgreyling/loop-engineering/blob/main/docs/jev.md)

The key is never printed. The lab reports live request failures instead of substituting fixtures.

```bash
./run.sh
```

### Agent skills

Portable `SKILL.md` files for coding agents. Official TypeSafe skill: [typesafe-ai/skills](https://github.com/typesafe-ai/skills).

```bash
npx skills add cobusgreyling/Jev --skill jev
npx skills add cobusgreyling/Jev --skill jev-fanout
npx skills add cobusgreyling/Jev --skill jev-guardrail
npx skills add cobusgreyling/Jev --skill jev-route
```

| Skill | Purpose |
|-------|---------|
| [`jev`](skills/jev/SKILL.md) | Primitives and when to call Jev |
| [`jev-fanout`](skills/jev-fanout/SKILL.md) | Speculative fan-out (one request, many questions) |
| [`jev-guardrail`](skills/jev-guardrail/SKILL.md) | Input/output hazard screen |
| [`jev-route`](skills/jev-route/SKILL.md) | Confidence lanes and model-tier routing |

Grok also loads [`.grok/skills/`](.grok/skills) (symlinks). Catalog: [`skills/README.md`](skills/README.md).

### Docker

```bash
docker compose up --build
# → http://127.0.0.1:7872
```

No API key for offline tabs. Live judge:

```bash
cp .env.example .env
# put OPENROUTER_API_KEY in .env
./run.sh
```

The key is never logged, never returned by `/api/health`, and never committed. See [SECURITY.md](SECURITY.md).

---

## What the lab shows

| Surface | Offline? | What you learn |
|---------|----------|----------------|
| **[Smart home](/home)** | Yes (mock) | Official-style house: 13 questions in one call, code flips the lights |
| **What people miss** | Yes | 10 ranked operator cards with actions + doc links |
| **Playground** | Yes | Choice + Score + Noul, then a policy in code |
| **Cost lab** | Yes | Input-only billing, fan-out vs serial, LLM stand-in |
| **Patterns** | Yes | Fan-out · confidence routing · composite · intent |
| **Jaggedness** | Yes | Official Jev 1.13 failure modes |
| **Scenarios** | Yes | Triage, guardrails, RAG, citations, tool traces |
| **Live judge** | Needs key | Real System One call; key never shown |
| **Model card** | Yes | Specs, aliases, gotchas |

---

## Live request format

The showcase sends `model`, `state`, and typed `questions` to the OpenRouter Decisions API. It verifies the returned `answers` before applying decisions. The response includes native answer probabilities and token usage.

To exercise the whole path from your terminal while the showcase is running:

```bash
curl -fsS http://127.0.0.1:7872/api/judge \
  -H 'Content-Type: application/json' \
  -d '{"state":"I was charged twice. Please refund the duplicate.","questions":{"refund_requested":{"type":"noul","instructions":"Does the message request a refund?"}}}'
```

---

## Progressive examples

```bash
python examples/01_noul.py
python examples/02_choice.py
python examples/03_score.py
python examples/04_parallel_fanout.py
python examples/05_confidence_routing.py
python examples/06_composite_scoring.py
python examples/07_guardrails.py
```

Fixtures by default. Export `OPENROUTER_API_KEY` before adding `--live`.

```bash
make test
make lint
make secret-scan
```

---

## Repository map

```text
├── app.py / static/          Operator lab + /home smart-home demo
├── jev_lab/                  HTTP client, cost, policy
│   ├── home.py               plan() — which answers the branch reads, then act
│   ├── home_catalog.py       rooms and devices
│   └── home_mock.py          offline keyword parser (not Jev)
├── packages/js/              TypeScript harness CLI (@cobusgreyling/jev)
├── FRAMEWORK.md              The eight-layer showcase skeleton
├── BLOG.md                   Narrative article
├── examples/01–07            Progressive scripts
├── data/                     model-card, claims, fixtures
├── docs/                     Operator notes + smart-home + sources
├── skills/                   Agent skills (jev, jev-fanout, jev-guardrail, jev-route)
├── .grok/skills/             Grok-discoverable copies of those skills
├── tests/                    pytest
└── SECURITY.md               Key hygiene
```

This is **not** an official TypeSafe product. It does **not** replace `typesafe-sdk`. It **does** make the System One thesis interactive and measurable.

---

## Use Jev when…

- You need classify / route / score / verify on a hot path
- Schema errors are unacceptable
- You want calibrated probabilities, not a paragraph
- You will keep side effects in code

## Prefer a generative model when…

- You need prose, code, or an explanation
- The answer space is not a closed set
- The task is counting, arithmetic, or date math
- You want an agent that chooses its own next action

---

## Docs index

| Topic | Link |
|-------|------|
| What people miss | [docs/WHAT-PEOPLE-MISS.md](docs/WHAT-PEOPLE-MISS.md) |
| Smart home demo | [docs/smart-home.md](docs/smart-home.md) |
| Anti-patterns | [docs/anti-patterns.md](docs/anti-patterns.md) |
| Sources | [docs/sources.md](docs/sources.md) |
| Official jaggedness | [Jev 1.13](https://docs.typesafe.ai/model-jaggedness/jev-1.13) |
| Official patterns | [docs.typesafe.ai/patterns](https://docs.typesafe.ai/patterns) |
| Workflow evals | [evals.typesafe.ai](https://evals.typesafe.ai/) |
| Agent skills | [skills/](skills/) |

---

MIT · Unofficial · [TypeSafe AI](https://typesafe.ai)
