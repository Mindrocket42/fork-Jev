/**
 * Interactive visual lesson controllers for Jev Lesson Lab.
 * Every tab re-hydrates automatically when the user switches canned domains
 * or generates a custom AI use-case suite.
 */

import {
  adjustSimplex,
  choiceConfidence,
  clamp,
  computeFanoutEconomics,
  escapeHtml,
  evaluateTicketPolicy,
  expectedScore,
  fmtPct,
  fmtUsd,
  noulCertainty,
  noulLane,
  padBoxEdges,
  scoreConfidence,
  topToSecondRatio,
} from "./math.js";
import {
  renderBoxCanvasSvg,
  renderConfidencePlaneSvg,
  renderFanoutPatternSvg,
  renderNoulDialSvg,
  renderPipelineSvg,
  renderPlaygroundCircuitSvg,
  renderProbBarsHtml,
  renderTaxonomySvg,
  renderTokenWallSvg,
} from "./visuals.js";

function $(id) {
  return document.getElementById(id);
}

/** Render a Brilliant-style Predict-First Micro-Challenge */
function mountChallenge(container, challengeId, config, onSolved, solvedSet) {
  if (!container || !config) return;
  const alreadySolved = solvedSet.has(challengeId);
  let picked = alreadySolved ? config.correct_id : null;

  function draw() {
    const isCorrect = picked === config.correct_id;
    container.innerHTML = `
      <div class="challenge-card ${picked ? (isCorrect ? "solved" : "retry") : ""}">
        <div class="challenge-head">
          <span class="challenge-kicker">Check Your Intuition · Predict Before Running</span>
          ${alreadySolved || isCorrect ? '<span class="tag tag-green">Mastered ✓</span>' : '<span class="tag">Interactive Challenge</span>'}
        </div>
        <p class="challenge-prompt">${escapeHtml(config.prompt)}</p>
        <div class="challenge-options">
          ${config.options
            .map((opt) => {
              const cls =
                picked === opt.id
                  ? opt.id === config.correct_id
                    ? "opt-btn correct"
                    : "opt-btn wrong"
                  : picked && opt.id === config.correct_id
                    ? "opt-btn correct"
                    : "opt-btn";
              return `<button type="button" class="${cls}" data-opt="${escapeHtml(opt.id)}">${escapeHtml(opt.label)}</button>`;
            })
            .join("")}
        </div>
        ${
          picked
            ? `<div class="challenge-feedback">
                <strong>${isCorrect ? "Spot on!" : "Close — here is why:"}</strong>
                ${escapeHtml(config.explanation)}
              </div>`
            : ""
        }
      </div>
    `;
    container.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        picked = btn.dataset.opt;
        if (picked === config.correct_id) {
          onSolved(challengeId);
        }
        draw();
      });
    });
  }
  draw();
}

/* =========================================================================
 * TAB 1: PRIMITIVES & SKILLS STUDIO (Answers Attachment 2 + Jev 1.14 Box!)
 * ========================================================================= */
export function renderPrimitivesTab(suite, ctx) {
  const root = $("primitivesRoot");
  if (!root || !suite?.primitives) return;

  let activeSkill = "jev";
  let activePrim = "noul";

  // Interactive state for each primitive
  const pNoul = suite.primitives.noul;
  const pChoice = suite.primitives.choice;
  const pScore = suite.primitives.score;
  const pBox = suite.primitives.box;

  let noulP = pNoul.default_p;
  let noulYesAt = pNoul.yes_at;
  let noulNoAt = pNoul.no_at;

  let choiceOutOfScope = false;
  let choiceN = pChoice.options.length;
  let choiceTopSlider = pChoice.options[0]?.in_scope_p ?? 0.88;

  let scoreProbs = [...(pScore.presets[0]?.probs || [0.05, 0.1, 0.75, 0.08, 0.02])];
  let scoreNote = pScore.presets[0]?.note || "";

  let boxConf = pBox.default_confidence;
  let boxResIdx = 1;
  const resolutions = [
    { label: "640 × 480", w: 640, h: 480 },
    { label: "1920 × 1080", w: 1920, h: 1080 },
    { label: "3840 × 2160 (4K)", w: 3840, h: 2160 },
  ];

  const skillsCatalog = [
    {
      id: "jev",
      name: "jev",
      purpose: "Primitives and when to call Jev",
      explain: "Foundation skill: teaches an agent the 4 typed primitives (Noul, Choice, Score, Box) and when to call System One instead of prompting a chat LLM for JSON.",
    },
    {
      id: "jev-fanout",
      name: "jev-fanout",
      purpose: "Speculative fan-out (one request, many questions)",
      explain: "Composition skill: bundles independent & speculative questions over one shared state so state tokens are paid 1× instead of N×.",
    },
    {
      id: "jev-guardrail",
      name: "jev-guardrail",
      purpose: "Input/output hazard screen",
      explain: "Safety skill: combines independent hazard Nouls (jailbreak, prompt_injection, secret_leak) + a harm Score with fail-closed code rules.",
    },
    {
      id: "jev-route",
      name: "jev-route",
      purpose: "Confidence lanes and model-tier routing",
      explain: "Routing skill: uses Choice + confidence (act / confirm / human) and risk-scaled probability gates to route traffic or pick cheap vs frontier models.",
    },
  ];

  root.innerHTML = `
    <div class="lesson-banner">
      <div>
        <span class="pill-tag gold">Clarifying Launch vs Today (Jev 1.13 → Jev 1.14)</span>
        <h3>3 primitives at launch → 4 primitives today — and why “fan-out” isn’t a primitive</h3>
        <p class="lede compact">
          Jev 1.13 launched with <strong>3 typed output primitives</strong> (<code>Noul</code>, <code>Choice</code>, <code>Score</code>).
          <strong>Jev 1.14</strong> added a 4th primitive: <strong><code>Box</code></strong> (normalized bounding boxes over images, Dreamer-ready).
          <strong>Fan-out</strong> is a <em>composition pattern</em> (sending multiple primitives together in 1 request), and the 4 rows in your README table (<code>jev</code>, <code>jev-fanout</code>, <code>jev-guardrail</code>, <code>jev-route</code>) are portable <em>agent skills</em> that bundle primitives + patterns.
        </p>
      </div>
    </div>

    <div class="surface-box">
      <div class="section-head">
        <h4>Interactive 3-Layer Mental Model · Click any Agent Skill to highlight what it uses</h4>
        <div class="chips" id="skillFilterChips"></div>
      </div>
      <div id="taxonomySvgWrap"></div>
      <div class="skill-matrix" id="skillMatrix"></div>
    </div>

    <div class="surface-box" style="margin-block-start:1rem">
      <div class="section-head">
        <h4>Hands-On Visual Lab · All 4 Typed Primitives (${escapeHtml(suite.name)})</h4>
        <div class="seg-control" id="primSelector" role="group" aria-label="Select primitive lesson">
          <button type="button" class="seg-btn active" data-prim="noul">1. Noul (Yes/No)</button>
          <button type="button" class="seg-btn" data-prim="choice">2. Choice (1 of N)</button>
          <button type="button" class="seg-btn" data-prim="score">3. Score (Rubric)</button>
          <button type="button" class="seg-btn" data-prim="box">4. Box · Jev 1.14</button>
        </div>
      </div>
      <div id="primStage"></div>
    </div>

    <div id="primChallenge" style="margin-block-start:1rem"></div>
  `;

  function drawTaxonomy() {
    const chips = $("skillFilterChips");
    chips.innerHTML = skillsCatalog
      .map(
        (s) =>
          `<button type="button" class="chip ${s.id === activeSkill ? "on" : ""}" data-skill="${s.id}"><code>${s.name}</code></button>`
      )
      .join("");
    chips.querySelectorAll("[data-skill]").forEach((b) =>
      b.addEventListener("click", () => {
        activeSkill = b.dataset.skill;
        drawTaxonomy();
      })
    );

    $("taxonomySvgWrap").innerHTML = renderTaxonomySvg(activeSkill);
    const current = skillsCatalog.find((s) => s.id === activeSkill) || skillsCatalog[0];
    $("skillMatrix").innerHTML = `
      <div class="skill-callout">
        <div>
          <span class="tag tag-accent">Agent Skill · ${escapeHtml(current.name)}</span>
          <strong>${escapeHtml(current.purpose)}</strong>
        </div>
        <p>${escapeHtml(current.explain)}</p>
      </div>
    `;
  }

  function drawPrimStage() {
    const stage = $("primStage");
    root.querySelectorAll("#primSelector .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.prim === activePrim);
    });

    if (activePrim === "noul") {
      const lane = noulLane(noulP, noulYesAt, noulNoAt);
      const cert = noulCertainty(noulP);
      const outcomeText =
        lane === "yes" ? pNoul.yes_action : lane === "no" ? pNoul.no_action : pNoul.review_action;
      const laneClass = lane === "yes" ? "ok" : lane === "no" ? "cyan" : "warn";

      stage.innerHTML = `
        <div class="split-2">
          <div>
            <div class="meta-label">Primitive #1 · Binary Condition (<code>type: "noul"</code>)</div>
            <p class="prompt-quote">“${escapeHtml(pNoul.instructions)}”</p>
            <div class="chips" style="margin-block-end:0.75rem">
              <button type="button" class="chip" id="noulClearBtn">Clear case (p = ${pNoul.default_p})</button>
              <button type="button" class="chip" id="noulAmbigBtn">Ambiguous trap (p = ${pNoul.ambiguous_p})</button>
              <button type="button" class="chip" id="noulNoBtn">Clear No (p = 0.08)</button>
            </div>
            <div class="slider-row">
              <label for="noulPSlider">Simulated Jev return <code>noul</code> = P(yes)</label>
              <span class="mono-val">${noulP.toFixed(2)}</span>
              <input id="noulPSlider" type="range" min="0" max="1" step="0.01" value="${noulP}" />
            </div>
            <div class="slider-grid-2">
              <div class="slider-row">
                <label for="noulNoSlider">No cutoff <code>no_at</code></label>
                <span class="mono-val">${noulNoAt.toFixed(2)}</span>
                <input id="noulNoSlider" type="range" min="0.05" max="0.45" step="0.05" value="${noulNoAt}" />
              </div>
              <div class="slider-row">
                <label for="noulYesSlider">Yes cutoff <code>yes_at</code></label>
                <span class="mono-val">${noulYesAt.toFixed(2)}</span>
                <input id="noulYesSlider" type="range" min="0.55" max="0.95" step="0.05" value="${noulYesAt}" />
              </div>
            </div>
            <div class="outcome-pill ${laneClass}">
              <strong>Code lane: <code>${lane.toUpperCase()}</code></strong> → ${escapeHtml(outcomeText)}
            </div>
          </div>
          <div>
            ${renderNoulDialSvg(noulP, noulYesAt, noulNoAt)}
            <div class="insight-box">
              <strong>Key insight:</strong> Noul has <strong>no separate <code>confidence</code> field</strong>.
              A value of <code>0.50</code> means maximum uncertainty (<code>|2p − 1| = 0</code>), <em>not</em> "medium intensity".
              If you want a spectrum ("mild / moderate / severe"), use <strong>Score</strong> instead!
            </div>
            <details class="code-disclosure">
              <summary>Inspect live return shape &amp; Python code</summary>
              <pre><code>// Jev response
{"type": "noul", "noul": ${noulP.toFixed(2)}}  // implied |2p - 1| = ${cert.toFixed(2)}

# Code owns the deadzone (0.30..0.70)
if noul >= ${noulYesAt.toFixed(2)}: run("${escapeHtml(pNoul.yes_action)}")
elif noul <= ${noulNoAt.toFixed(2)}: run("${escapeHtml(pNoul.no_action)}")
else: run("${escapeHtml(pNoul.review_action)}")</code></pre>
            </details>
          </div>
        </div>
      `;

      $("noulPSlider").addEventListener("input", (e) => {
        noulP = Number(e.target.value);
        drawPrimStage();
      });
      $("noulNoSlider").addEventListener("input", (e) => {
        noulNoAt = Number(e.target.value);
        drawPrimStage();
      });
      $("noulYesSlider").addEventListener("input", (e) => {
        noulYesAt = Number(e.target.value);
        drawPrimStage();
      });
      $("noulClearBtn").addEventListener("click", () => {
        noulP = pNoul.default_p;
        drawPrimStage();
      });
      $("noulAmbigBtn").addEventListener("click", () => {
        noulP = pNoul.ambiguous_p;
        drawPrimStage();
      });
      $("noulNoBtn").addEventListener("click", () => {
        noulP = 0.08;
        drawPrimStage();
      });
      return;
    }

    if (activePrim === "choice") {
      // Build active distribution for either domain options or cardinality explorer
      const opts = pChoice.options;
      const activeProbs = choiceOutOfScope
        ? opts.map((o) => o.out_of_scope_p)
        : opts.map((o, i) =>
            i === 0 ? choiceTopSlider : ((1 - choiceTopSlider) / Math.max(1, opts.length - 1))
          );

      // Compute exact confidence for both domain options AND custom cardinality N
      const confDomain = choiceConfidence(activeProbs);
      const topDomain = Math.max(...activeProbs);
      const winnerIdx = activeProbs.indexOf(topDomain);
      const winner = opts[winnerIdx] || opts[0];
      const companionP = choiceOutOfScope
        ? pChoice.companion_out_of_scope_p
        : pChoice.companion_in_scope_p;

      // Cardinality comparison: same p_max across n=2, 3, 4, 10!
      const nCompare = [2, 3, 4, 10].map((n) => {
        const rest = (1 - topDomain) / (n - 1);
        const arr = [topDomain, ...Array(n - 1).fill(rest)];
        return { n, conf: choiceConfidence(arr) };
      });
      const ratio = topToSecondRatio(activeProbs);

      stage.innerHTML = `
        <div class="split-2">
          <div>
            <div class="meta-label">Primitive #2 · Closed Unordered Set (<code>type: "choice"</code> · up to 255 options)</div>
            <p class="prompt-quote">“${escapeHtml(pChoice.instructions)}”</p>
            <div class="chips" style="margin-block-end:0.75rem">
              <button type="button" class="chip ${!choiceOutOfScope ? "on" : ""}" id="choiceInBtn">In-scope input</button>
              <button type="button" class="chip ${choiceOutOfScope ? "on" : ""}" id="choiceOutBtn">Out-of-scope trap ("None fit")</button>
            </div>
            <div class="state-snippet">${escapeHtml(choiceOutOfScope ? pChoice.out_of_scope_state : pChoice.in_scope_state)}</div>
            ${
              !choiceOutOfScope
                ? `<div class="slider-row" style="margin-block-start:0.75rem">
                    <label for="choiceTopSlider">Top option probability <code>p_max</code> (${escapeHtml(opts[0].label)})</label>
                    <span class="mono-val">${fmtPct(choiceTopSlider)}</span>
                    <input id="choiceTopSlider" type="range" min="${(1 / opts.length).toFixed(2)}" max="0.99" step="0.01" value="${choiceTopSlider}" />
                  </div>`
                : ""
            }
            <div class="bars-panel" style="margin-block-start:0.65rem">
              ${renderProbBarsHtml(
                opts.map((o, i) => ({ label: o.label, prob: activeProbs[i] })),
                choiceOutOfScope ? "red" : ""
              )}
            </div>
          </div>

          <div>
            <div class="formula-card">
              <div class="formula-title">Exact TypeSafe Choice Confidence Formula</div>
              <div class="formula-math">confidence = (p_max − 1/n) / (1 − 1/n)</div>
              <div class="stat-row-3">
                <div><span class="mini-k">Winner</span><strong class="mini-v">${escapeHtml(winner.label)}</strong></div>
                <div><span class="mini-k">Confidence (n=${choiceN})</span><strong class="mini-v gold">${confDomain.toFixed(2)}</strong></div>
                <div><span class="mini-k">Top / 2nd Ratio</span><strong class="mini-v cyan">${ratio > 50 ? ">50×" : `${ratio}×`}</strong></div>
              </div>
            </div>

            <div class="card-compare-row">
              <div class="mini-k" style="margin-block-end:0.35rem">Same <code>p_max = ${fmtPct(topDomain)}</code> across different option counts (<code>n</code>):</div>
              <div class="n-grid">
                ${nCompare
                  .map(
                    (c) => `<div class="n-cell ${c.n === opts.length ? "active" : ""}">
                    <span>n = ${c.n}</span>
                    <strong>conf ${c.conf.toFixed(2)}</strong>
                  </div>`
                  )
                  .join("")}
              </div>
            </div>

            <div class="outcome-pill ${choiceOutOfScope ? "danger" : "ok"}" style="margin-block-start:0.75rem">
              ${
                choiceOutOfScope
                  ? `<strong>Trap caught by Companion Noul!</strong> Raw Choice was forced to pick <code>${escapeHtml(winner.label)}</code> (${fmtPct(topDomain)}), even though nothing fits. Parallel Companion Noul returned <code>P(in_scope) = ${companionP.toFixed(2)}</code> → code safely rejects the Choice!`
                  : `<strong>Companion Noul confirms fit:</strong> <code>P(in_scope) = ${companionP.toFixed(2)}</code> → safe to trust <code>${escapeHtml(winner.label)}</code> if confidence passes your gate.`
              }
            </div>
          </div>
        </div>
      `;

      $("choiceInBtn").addEventListener("click", () => {
        choiceOutOfScope = false;
        drawPrimStage();
      });
      $("choiceOutBtn").addEventListener("click", () => {
        choiceOutOfScope = true;
        drawPrimStage();
      });
      const sl = $("choiceTopSlider");
      if (sl) {
        sl.addEventListener("input", (e) => {
          choiceTopSlider = Number(e.target.value);
          drawPrimStage();
        });
      }
      return;
    }

    if (activePrim === "score") {
      const exp = expectedScore(scoreProbs);
      const sConf = scoreConfidence(scoreProbs);
      const cConf = choiceConfidence(scoreProbs);
      const maxLv = pScore.levels.length - 1;

      stage.innerHTML = `
        <div class="split-2">
          <div>
            <div class="meta-label">Primitive #3 · Ordered Descriptive Rubric (<code>type: "score"</code> · 2–10 levels)</div>
            <p class="prompt-quote">“${escapeHtml(pScore.instructions)}”</p>
            <div class="chips" style="margin-block-end:0.75rem">
              ${pScore.presets
                .map(
                  (pr, idx) =>
                    `<button type="button" class="chip" data-sp="${idx}">${escapeHtml(pr.label)}</button>`
                )
                .join("")}
            </div>
            <div class="sculptor-list">
              ${pScore.levels
                .map(
                  (lv, i) => `<div class="sculpt-row">
                    <div class="sculpt-meta">
                      <span class="lv-badge">${lv.level}</span>
                      <strong>${escapeHtml(lv.short)}</strong>
                      <span class="muted-xs">${escapeHtml(lv.desc)}</span>
                    </div>
                    <div class="sculpt-ctrl">
                      <input type="range" min="0" max="1" step="0.01" value="${scoreProbs[i] ?? 0}" data-lv="${i}" aria-label="Level ${lv.level} probability" />
                      <span class="mono-val">${fmtPct(scoreProbs[i] ?? 0)}</span>
                    </div>
                  </div>`
                )
                .join("")}
            </div>
          </div>

          <div>
            ${renderConfidencePlaneSvg(exp, sConf, maxLv, 0.5, maxLv * 0.625)}
            <div class="formula-card" style="margin-block-start:0.65rem">
              <div class="formula-title">Why Score Confidence Beats Choice Confidence on Ordered Scales</div>
              <div class="stat-row-3">
                <div><span class="mini-k">Expected Score</span><strong class="mini-v cyan">${exp.toFixed(2)} / ${maxLv}</strong></div>
                <div><span class="mini-k">Score Conf (MAD)</span><strong class="mini-v ${sConf < 0.5 ? "red" : "green"}">${sConf.toFixed(2)}</strong></div>
                <div><span class="mini-k">If Choice Formula</span><strong class="mini-v muted">${cConf.toFixed(2)}</strong></div>
              </div>
              <p class="footnote" style="margin:0.45rem 0 0">${escapeHtml(scoreNote || "Drag any level slider: probability far from the peak penalizes Score confidence much harder than probability on a neighbor!")}</p>
            </div>
          </div>
        </div>
      `;

      stage.querySelectorAll("[data-sp]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pr = pScore.presets[Number(btn.dataset.sp)];
          scoreProbs = [...pr.probs];
          scoreNote = pr.note;
          drawPrimStage();
        });
      });
      stage.querySelectorAll("[data-lv]").forEach((sl) => {
        sl.addEventListener("input", (e) => {
          const idx = Number(sl.dataset.lv);
          scoreProbs = adjustSimplex(scoreProbs, idx, Number(e.target.value));
          scoreNote = "Custom distribution: notice how opposite-end splits crush Score confidence while adjacent splits keep moderate confidence.";
          drawPrimStage();
        });
      });
      return;
    }

    // Primitive #4: BOX (Jev 1.14)
    const res = resolutions[boxResIdx] || resolutions[1];
    const padded = padBoxEdges(pBox.box, boxConf, pBox.min_confidence, pBox.pad_fraction);

    stage.innerHTML = `
      <div class="split-2">
        <div>
          <div class="meta-label">Primitive #4 · Spatial Localization (<code>type: "box"</code> · NEW in Jev 1.14 · Dreamer-ready)</div>
          <p class="prompt-quote">“${escapeHtml(pBox.instructions)}”</p>
          <p class="lede compact">
            Requires opt-in header <code>TypeSafe-Danger-Zone-Images: true</code>. Returns four normalized edges
            <code>(left, top, right, bottom)</code> in <code>0..1</code> plus <code>confidence</code>, so the same answer scales cleanly to any image resolution.
          </p>
          <div class="chips" style="margin-block:0.6rem">
            ${resolutions
              .map(
                (r, idx) =>
                  `<button type="button" class="chip ${idx === boxResIdx ? "on" : ""}" data-res="${idx}">${r.label}</button>`
              )
              .join("")}
          </div>
          <div class="slider-row" style="margin-block-start:0.65rem">
            <label for="boxConfSlider">Simulated Box <code>confidence</code> (auto-pads below ${pBox.min_confidence.toFixed(2)})</label>
            <span class="mono-val">${boxConf.toFixed(2)}</span>
            <input id="boxConfSlider" type="range" min="0.2" max="0.99" step="0.01" value="${boxConf}" />
          </div>
          <div class="chips" style="margin-block:0.5rem">
            <button type="button" class="chip" id="boxHighBtn">High confidence (${pBox.default_confidence})</button>
            <button type="button" class="chip" id="boxLowBtn">Low confidence (${pBox.low_confidence_example}) → Pad crop!</button>
          </div>
          <div class="outcome-pill ${padded.padded ? "warn" : "ok"}">
            ${
              padded.padded
                ? `<strong>Confidence ${boxConf.toFixed(2)} &lt; ${pBox.min_confidence.toFixed(2)}:</strong> Code pads each edge outward by <code>+${pBox.pad_fraction}</code> so the high-res re-crop never slices off the target!`
                : `<strong>Confidence ${boxConf.toFixed(2)} ≥ ${pBox.min_confidence.toFixed(2)}:</strong> Tight crop directly to Jev's normalized edges.`
            }
          </div>
        </div>
        <div>
          ${renderBoxCanvasSvg(pBox, padded, boxConf, res)}
          <details class="code-disclosure">
            <summary>Inspect Jev 1.14 Box request &amp; crop code</summary>
            <pre><code># Header required: TypeSafe-Danger-Zone-Images: true
box = res["answers"]["${escapeHtml(pBox.question_id)}"]["box"]
conf = res["answers"]["${escapeHtml(pBox.question_id)}"]["confidence"]  # ${boxConf.toFixed(2)}
edges = pad_box_edges(box, conf, min_confidence=${pBox.min_confidence}, pad=${pBox.pad_fraction})
crop_px = (round(edges["left"]*${res.w}), round(edges["top"]*${res.h}),
           round(edges["right"]*${res.w}), round(edges["bottom"]*${res.h}))</code></pre>
          </details>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-res]").forEach((b) =>
      b.addEventListener("click", () => {
        boxResIdx = Number(b.dataset.res);
        drawPrimStage();
      })
    );
    $("boxConfSlider").addEventListener("input", (e) => {
      boxConf = Number(e.target.value);
      drawPrimStage();
    });
    $("boxHighBtn").addEventListener("click", () => {
      boxConf = pBox.default_confidence;
      drawPrimStage();
    });
    $("boxLowBtn").addEventListener("click", () => {
      boxConf = pBox.low_confidence_example;
      drawPrimStage();
    });
  }

  root.querySelectorAll("#primSelector .seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      activePrim = b.dataset.prim;
      drawPrimStage();
    });
  });

  drawTaxonomy();
  drawPrimStage();

  mountChallenge(
    $("primChallenge"),
    "primitives-1",
    {
      prompt:
        "You want Jev to rate customer anger from calm to hostile AND detect if the model is torn between opposite ends (e.g., polite sarcasm). Which primitive fits best?",
      options: [
        { id: "noul", label: "Noul (0.50 = medium anger)" },
        { id: "choice", label: "Choice over 5 unordered labels" },
        { id: "score", label: "Score (ordered rubric with distance-aware confidence)" },
        { id: "box", label: "Box (bounding coordinates)" },
      ],
      correct_id: "score",
      explanation:
        "Score models an ordered spectrum AND computes distance-aware confidence (MAD_unif) so opposite-ends splits drop confidence to 0.00! Noul 0.50 means uncertainty, not medium intensity.",
    },
    ctx.onChallengeSolved,
    ctx.solvedSet
  );
}

/* =========================================================================
 * TAB 2: PLAYGROUND — Decision Circuit + Zero-Cost Threshold Lab
 * ========================================================================= */
export function renderPlaygroundTab(suite, ctx) {
  const root = $("playgroundRoot");
  if (!root || !suite?.playground) return;

  const presets = suite.playground.presets || [];
  let activeIdx = 0;
  let thresholds = { act_at: 0.8, confirm_at: 0.5, urgent_at: 0.7, angry_at: 1.5 };

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Decision Circuit Playground · ${escapeHtml(suite.name)}</h2>
        <p class="lede compact">
          Pick a scenario, inspect the parallel <strong>Choice + Score + Noul</strong> outputs, then drag the
          <strong>code-owned policy thresholds</strong> below and watch your app re-route <em>instantly for $0</em>.
        </p>
      </div>
      <span class="tag tag-green">Zero-cost policy retuning</span>
    </div>

    <div class="chips" id="pgPresetChips"></div>

    <div class="surface-box" style="margin-block:0.85rem">
      <div id="pgCircuitWrap"></div>
    </div>

    <div class="split-2">
      <div class="surface-box">
        <div class="meta-label">Shared State Sent Once to Jev</div>
        <pre class="state-pre" id="pgStatePre"></pre>
        <div class="insight-box" id="pgTeachingNote" style="margin-block-start:0.75rem"></div>
        <div class="answer-grid" id="pgAnswerCards"></div>
      </div>

      <div class="surface-box">
        <div class="meta-label">Your Policy Code · Drag Thresholds ($0 Re-Evaluation!)</div>
        <div class="slider-row">
          <label for="thAct">Auto-act confidence <code>act_at</code></label>
          <span class="mono-val" id="thActVal">0.80</span>
          <input id="thAct" type="range" min="0.55" max="0.98" step="0.01" value="0.80" />
        </div>
        <div class="slider-row">
          <label for="thConfirm">Confirm confidence <code>confirm_at</code></label>
          <span class="mono-val" id="thConfirmVal">0.50</span>
          <input id="thConfirm" type="range" min="0.15" max="0.79" step="0.01" value="0.50" />
        </div>
        <div class="slider-row">
          <label for="thUrg">Urgency Noul bar <code>urgent_at</code></label>
          <span class="mono-val" id="thUrgVal">0.70</span>
          <input id="thUrg" type="range" min="0.20" max="0.95" step="0.05" value="0.70" />
        </div>
        <div class="slider-row">
          <label for="thAngry">Severity/Frustration bar <code>angry_at</code></label>
          <span class="mono-val" id="thAngryVal">1.50</span>
          <input id="thAngry" type="range" min="0.40" max="2.00" step="0.10" value="1.50" />
        </div>

        <div id="pgPolicyBanner" style="margin-block-start:0.85rem"></div>
        <pre class="code-live" id="pgPolicyCode"></pre>
        <div class="composer-row" style="margin-block-start:0.65rem">
          <button type="button" class="btn ghost" id="pgResetTh">Reset default thresholds</button>
          <button type="button" class="btn primary" id="pgSendToLive">Open in Live Judge →</button>
        </div>
      </div>
    </div>

    <div id="pgChallenge" style="margin-block-start:1rem"></div>
  `;

  function drawPreset() {
    const p = presets[activeIdx] || presets[0];
    if (!p) return;

    // Ensure confirm_at <= act_at - 0.05
    if (thresholds.confirm_at >= thresholds.act_at) {
      thresholds.confirm_at = Math.max(0.15, Math.round((thresholds.act_at - 0.05) * 100) / 100);
      $("thConfirm").value = String(thresholds.confirm_at);
    }

    $("thActVal").textContent = thresholds.act_at.toFixed(2);
    $("thConfirmVal").textContent = thresholds.confirm_at.toFixed(2);
    $("thUrgVal").textContent = thresholds.urgent_at.toFixed(2);
    $("thAngryVal").textContent = thresholds.angry_at.toFixed(2);

    const chips = $("pgPresetChips");
    chips.innerHTML = presets
      .map(
        (pr, idx) =>
          `<button type="button" class="chip ${idx === activeIdx ? "on" : ""}" data-pg="${idx}">${escapeHtml(pr.label)}${pr.live_verified ? " · Live ✓" : ""}</button>`
      )
      .join("");
    chips.querySelectorAll("[data-pg]").forEach((b) =>
      b.addEventListener("click", () => {
        activeIdx = Number(b.dataset.pg);
        drawPreset();
      })
    );

    const policy = evaluateTicketPolicy(p.answers, thresholds);
    $("pgCircuitWrap").innerHTML = renderPlaygroundCircuitSvg(p.answers, policy);
    $("pgStatePre").textContent =
      typeof p.state === "string" ? p.state : JSON.stringify(p.state, null, 2);
    $("pgTeachingNote").innerHTML = `<strong>What to notice:</strong> ${escapeHtml(
      p.teaching_note || "All 3 questions evaluated in parallel over the exact same state."
    )}`;

    // Render 3 rich primitive answer cards
    const d = p.answers.department;
    const f = p.answers.frustration;
    const u = p.answers.is_urgent;
    $("pgAnswerCards").innerHTML = `
      <article class="answer-card">
        <h3>Choice · department</h3>
        <div class="answer-value">${escapeHtml(d.choice)}</div>
        ${renderProbBarsHtml(Object.entries(d.probabilities || {}).map(([k, v]) => ({ label: k, prob: Number(v) })))}
        <p class="footnote">confidence <strong>${Number(d.confidence).toFixed(2)}</strong></p>
      </article>
      <article class="answer-card">
        <h3>Score · severity</h3>
        <div class="answer-value">${Number(f.score).toFixed(2)}</div>
        ${renderProbBarsHtml(
          Object.entries(f.probabilities || {}).map(([k, v]) => ({ label: `Level ${k}`, prob: Number(v) })),
          "cyan"
        )}
        <p class="footnote">confidence <strong>${Number(f.confidence).toFixed(2)}</strong></p>
      </article>
      <article class="answer-card">
        <h3>Noul · is_urgent</h3>
        <div class="answer-value">${Number(u.noul).toFixed(2)}</div>
        ${renderProbBarsHtml([{ label: "P(yes)", prob: Number(u.noul) }], "green")}
        <p class="footnote">No separate confidence field · ${p.latency_ms} ms</p>
      </article>
    `;

    const cls = policy.lane === "human" ? "human" : policy.lane === "confirm" ? "warn" : "";
    $("pgPolicyBanner").innerHTML = `
      <div class="policy-box ${cls}" style="margin-top:0">
        <strong>Deterministic outcome:</strong> <code>${escapeHtml(policy.action)}</code>
        · lane <code>${escapeHtml(policy.lane)}</code>
        · priority <code>${escapeHtml(policy.priority)}</code>
      </div>
    `;

    $("pgPolicyCode").textContent =
      `# Code owns the thresholds — 0 model calls to retune!\n` +
      `conf = ans["department"]["confidence"]    # ${policy.confidence.toFixed(2)}\n` +
      `urg  = ans["is_urgent"]["noul"]           # ${policy.urgency_noul.toFixed(2)}\n` +
      `sev  = ans["frustration"]["score"]        # ${policy.frustration_score.toFixed(2)}\n\n` +
      `if conf >= ${thresholds.act_at.toFixed(2)}:      lane = "act"      ${policy.lane === "act" ? "<-- ACTIVE" : ""}\n` +
      `elif conf >= ${thresholds.confirm_at.toFixed(2)}:    lane = "confirm"  ${policy.lane === "confirm" ? "<-- ACTIVE" : ""}\n` +
      `else:                lane = "human"    ${policy.lane === "human" ? "<-- ACTIVE" : ""}\n\n` +
      `priority = "high" if (urg >= ${thresholds.urgent_at.toFixed(2)} or sev >= ${thresholds.angry_at.toFixed(2)}) else "normal"  # "${policy.priority}"`;
  }

  ["thAct", "thConfirm", "thUrg", "thAngry"].forEach((id) => {
    $(id).addEventListener("input", () => {
      thresholds = {
        act_at: Number($("thAct").value),
        confirm_at: Number($("thConfirm").value),
        urgent_at: Number($("thUrg").value),
        angry_at: Number($("thAngry").value),
      };
      drawPreset();
    });
  });

  $("pgResetTh").addEventListener("click", () => {
    thresholds = { act_at: 0.8, confirm_at: 0.5, urgent_at: 0.7, angry_at: 1.5 };
    $("thAct").value = "0.80";
    $("thConfirm").value = "0.50";
    $("thUrg").value = "0.70";
    $("thAngry").value = "1.50";
    drawPreset();
  });

  $("pgSendToLive").addEventListener("click", () => {
    const p = presets[activeIdx] || presets[0];
    ctx.loadIntoLiveJudge(p.state, suite.playground.questions);
  });

  drawPreset();

  mountChallenge(
    $("pgChallenge"),
    `playground-${suite.id}`,
    suite.playground.challenge,
    ctx.onChallengeSolved,
    ctx.solvedSet
  );
}

/* =========================================================================
 * TAB 3: COST LAB — Token Wall + Latency Waterfall Race
 * ========================================================================= */
export function renderCostTab(suite, ctx) {
  const root = $("costLabRoot");
  if (!root || !suite?.cost_profile) return;

  const cp = suite.cost_profile;
  let stateTokens = cp.state_tokens;
  let questionTokens = cp.question_tokens;
  let nQuestions = cp.n_questions;
  let dailyRequests = cp.daily_requests;

  const presets = [
    { label: cp.preset_label, st: cp.state_tokens, qt: cp.question_tokens, nq: cp.n_questions, dr: cp.daily_requests },
    { label: "Official GDPR 13-Q Briefing", st: 3000, qt: 80, nq: 13, dr: 10000 },
    { label: "High-Volume Guardrail (6-Q)", st: 600, qt: 55, nq: 6, dr: 250000 },
  ];

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Visual Cost &amp; Latency Lab</h2>
        <p class="lede compact">
          Jev bills <strong>input tokens only</strong> at <code>$0.042 / MTok</code>. <strong>Output is free.</strong>
          Batching questions over one shared state is the entire economic story — slide the knobs to feel why speculative questions are nearly free.
        </p>
      </div>
      <span class="tag tag-accent">$42 / Billion input tokens</span>
    </div>

    <div class="chips" id="costPresets" style="margin-block-end:0.9rem"></div>

    <div class="split-2">
      <div class="surface-box">
        <div class="meta-label">Tune Workload Parameters</div>
        <div class="slider-row">
          <label for="costSt">Shared state tokens (paid 1× in fan-out)</label>
          <span class="mono-val" id="costStVal"></span>
          <input id="costSt" type="range" min="150" max="8000" step="50" value="${stateTokens}" />
        </div>
        <div class="slider-row">
          <label for="costQt">Avg tokens per question (instructions + criteria)</label>
          <span class="mono-val" id="costQtVal"></span>
          <input id="costQt" type="range" min="25" max="240" step="5" value="${questionTokens}" />
        </div>
        <div class="slider-row">
          <label for="costNq">Questions evaluated in parallel (<code>N</code>)</label>
          <span class="mono-val" id="costNqVal"></span>
          <input id="costNq" type="range" min="1" max="25" step="1" value="${nQuestions}" />
        </div>
        <div class="slider-row">
          <label for="costDr">Daily requests</label>
          <span class="mono-val" id="costDrVal"></span>
          <input id="costDr" type="range" min="500" max="250000" step="500" value="${dailyRequests}" />
        </div>
        <p class="footnote" style="margin-block-start:0.5rem">${escapeHtml(cp.note)}</p>
      </div>

      <div class="surface-box">
        <div class="meta-label">Monthly Economics Breakdown</div>
        <div class="kpi-grid-3" id="costKpis"></div>
        <div class="waterfall-box" id="waterfallBox">
          <div class="section-head" style="margin-block-end:0.45rem">
            <span class="mini-k">End-to-End Latency Race (1 Parallel Call vs N Serial Calls)</span>
            <button type="button" class="btn primary btn-sm" id="runRaceBtn">Run Race ▶</button>
          </div>
          <div id="waterfallBars"></div>
        </div>
      </div>
    </div>

    <div class="surface-box" style="margin-block-start:1rem">
      <div class="meta-label">Token Billing Wall · Why Adding a Speculative Question Costs Almost Nothing</div>
      <div id="tokenWallWrap"></div>
    </div>

    <div id="costChallenge" style="margin-block-start:1rem"></div>
  `;

  function drawCost() {
    const econ = computeFanoutEconomics(stateTokens, questionTokens, nQuestions, dailyRequests);

    $("costStVal").textContent = `${stateTokens.toLocaleString()} tok`;
    $("costQtVal").textContent = `${questionTokens} tok`;
    $("costNqVal").textContent = `${nQuestions} Qs`;
    $("costDrVal").textContent = `${dailyRequests.toLocaleString()} / day`;

    $("costKpis").innerHTML = `
      <div class="kpi-tile green">
        <span class="mini-k">Jev 1-Call Fan-Out / mo</span>
        <strong>${fmtUsd(econ.monthlyBatchedUsd)}</strong>
        <span class="muted-xs">${fmtUsd(econ.batchedUsd)} / req</span>
      </div>
      <div class="kpi-tile warn">
        <span class="mini-k">Jev Serial (N calls) / mo</span>
        <strong>${fmtUsd(econ.monthlySerialUsd)}</strong>
        <span class="muted-xs">${econ.cheaperVsSerial}× pricier than fan-out</span>
      </div>
      <div class="kpi-tile red">
        <span class="mini-k">LLM Stand-In ($2/$6) / mo</span>
        <strong>${fmtUsd(econ.monthlyLlmUsd)}</strong>
        <span class="muted-xs">${Math.round(econ.savingsVsLlm * 100)}% saved · ${fmtUsd(econ.annualSavedVsLlm)}/yr</span>
      </div>
    `;

    $("tokenWallWrap").innerHTML = renderTokenWallSvg(econ);
    drawWaterfall(false);
  }

  function drawWaterfall(animate) {
    const singleMs = 180;
    const serialMs = singleMs * nQuestions;
    const batchedPct = Math.max(4, (singleMs / serialMs) * 100);
    const serialSteps = Math.min(nQuestions, 13);

    $("waterfallBars").innerHTML = `
      <div class="race-row">
        <span class="race-lbl">Batched (${nQuestions}Q)</span>
        <div class="race-track">
          <div class="race-fill green ${animate ? "animate" : ""}" style="--target-w:${batchedPct}%;--dur:0.45s">
            ${singleMs} ms
          </div>
        </div>
      </div>
      <div class="race-row">
        <span class="race-lbl">Serial (${nQuestions}×)</span>
        <div class="race-track">
          <div class="race-fill red ${animate ? "animate" : ""}" style="--target-w:100%;--dur:${Math.min(2.6, 0.35 + serialSteps * 0.16)}s">
            ${serialMs.toLocaleString()} ms (${nQuestions}× slower)
          </div>
        </div>
      </div>
    `;
  }

  const presetWrap = $("costPresets");
  presetWrap.innerHTML = presets
    .map((pr, idx) => `<button type="button" class="chip ${idx === 0 ? "on" : ""}" data-cp="${idx}">${escapeHtml(pr.label)}</button>`)
    .join("");
  presetWrap.querySelectorAll("[data-cp]").forEach((b) =>
    b.addEventListener("click", () => {
      const pr = presets[Number(b.dataset.cp)];
      stateTokens = pr.st;
      questionTokens = pr.qt;
      nQuestions = pr.nq;
      dailyRequests = pr.dr;
      $("costSt").value = String(stateTokens);
      $("costQt").value = String(questionTokens);
      $("costNq").value = String(nQuestions);
      $("costDr").value = String(dailyRequests);
      presetWrap.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      drawCost();
    })
  );

  ["costSt", "costQt", "costNq", "costDr"].forEach((id) => {
    $(id).addEventListener("input", () => {
      stateTokens = Number($("costSt").value);
      questionTokens = Number($("costQt").value);
      nQuestions = Number($("costNq").value);
      dailyRequests = Number($("costDr").value);
      drawCost();
    });
  });

  $("runRaceBtn").addEventListener("click", () => {
    drawWaterfall(false);
    requestAnimationFrame(() => drawWaterfall(true));
  });

  drawCost();

  mountChallenge(
    $("costChallenge"),
    "cost-1",
    {
      prompt:
        "Your state is 3,000 tokens and you already ask 3 questions (60 tokens each). You add 5 speculative questions (60 tokens each) to the SAME request. Roughly how much does the call cost increase?",
      options: [
        { id: "a", label: "+167% (almost triples the cost)" },
        { id: "b", label: "+9.4% (state is paid once; you only pay 300 extra question tokens)" },
        { id: "c", label: "+500% (each new question re-bills the state)" },
      ],
      correct_id: "b",
      explanation:
        "3,000 + 3×60 = 3,180 tokens → adding 5 questions adds just 300 input tokens (+9.4%), and output tokens are $0. That's why speculative fan-out dominates!",
    },
    ctx.onChallengeSolved,
    ctx.solvedSet
  );
}

/* =========================================================================
 * TAB 4: PATTERNS STUDIO — All 6 Official TypeSafe Patterns Interactive!
 * ========================================================================= */
export function renderPatternsTab(suite, ctx) {
  const root = $("patternsStudioRoot");
  if (!root || !suite?.patterns) return;

  let activePat = ctx.requestedPattern || "fan-out";
  ctx.requestedPattern = null;

  const patList = [
    { id: "fan-out", label: "1. Speculative Fan-Out", badge: "Cost · Speed" },
    { id: "confidence-routing", label: "2. Confidence Gate", badge: "Safety · 2nd Axis" },
    { id: "probability-routing", label: "3. Risk Probability Gate", badge: "Irreversible Ops" },
    { id: "noul-screen", label: "4. Screen with Noul First", badge: "Funnel Savings" },
    { id: "companion-noul", label: "5. Companion Noul", badge: "Catch No-Match" },
    { id: "composite-scoring", label: "6. Composite Scoring", badge: "$0 Weight Tuning" },
  ];

  // Pattern-specific interactive states
  let fanScenarioIdx = 0;
  let confGate = 0.5;
  let confProbs = [...(suite.primitives.score.presets[0]?.probs || [0.02, 0.08, 0.82, 0.06, 0.02])];
  let probVal = 0.88;
  let selectedRiskIdx = 2;
  let passRate = suite.patterns.noul_screen?.default_pass_rate ?? 0.25;
  let compOutOfScope = true;
  const dims = suite.patterns.composite_scoring?.dimensions || [];
  let weights = dims.map((d) => d.default_weight);

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>6 Interactive Architecture Patterns · ${escapeHtml(suite.name)}</h2>
        <p class="lede compact">
          Every pattern from <code>docs.typesafe.ai/patterns</code> turned into a live, tactile circuit.
          Manipulate probabilities, risk gates, traffic funnels, and weights directly — Jev supplies the signals, <strong>code owns the graph</strong>.
        </p>
      </div>
    </div>

    <div class="pat-nav" id="patNav">
      ${patList
        .map(
          (p) => `<button type="button" class="pat-pill ${p.id === activePat ? "active" : ""}" data-pat="${p.id}">
            <strong>${p.label}</strong>
            <span>${p.badge}</span>
          </button>`
        )
        .join("")}
    </div>

    <div class="surface-box" id="patStage" style="margin-block-start:0.85rem"></div>
    <div id="patChallenge" style="margin-block-start:1rem"></div>
  `;

  function drawPat() {
    root.querySelectorAll("#patNav .pat-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.pat === activePat);
    });
    const stage = $("patStage");

    if (activePat === "fan-out") {
      const scenarios = suite.patterns.fan_out?.scenarios || [];
      const sc = scenarios[fanScenarioIdx] || scenarios[0];
      if (!sc) {
        stage.innerHTML = "<p>No fan-out scenarios available for this suite.</p>";
        return;
      }
      const consumedCount = (sc.branches || []).filter((b) => b.consumed).length;
      const ignoredCount = (sc.branches || []).length - consumedCount;

      stage.innerHTML = `
        <div class="section-head">
          <div>
            <span class="pill-tag gold">Pattern #1 · Speculative Fan-Out (Hero Pillar Lesson)</span>
            <h3>Ask every question you <em>might</em> need in ONE call — ignore unused branches in code</h3>
          </div>
          <div class="chips" id="fanScChips">
            ${scenarios
              .map(
                (s, i) =>
                  `<button type="button" class="chip ${i === fanScenarioIdx ? "on" : ""}" data-fsc="${i}">${escapeHtml(s.label)}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="state-snippet" style="margin-block-end:0.8rem"><strong>Input state:</strong> ${escapeHtml(sc.state_summary)}</div>
        ${renderFanoutPatternSvg(sc)}
        <div class="split-2" style="margin-block-start:0.85rem">
          <div class="outcome-pill ok">
            <strong>Code consumed ${consumedCount} branches · ignored ${ignoredCount} speculative branches</strong><br/>
            Resulting action: <code>${escapeHtml(sc.code_action)}</code>
          </div>
          <div class="insight-box">
            <strong>Why not wait for call #1 first?</strong> A second HTTP round-trip re-sends the entire state and doubles latency.
            Only make a 2nd request when the next question's options or evidence literally cannot be fetched until call #1 returns!
          </div>
        </div>
      `;

      stage.querySelectorAll("[data-fsc]").forEach((b) =>
        b.addEventListener("click", () => {
          fanScenarioIdx = Number(b.dataset.fsc);
          drawPat();
        })
      );
      return;
    }

    if (activePat === "confidence-routing") {
      const levels = suite.primitives.score.levels;
      const maxLv = levels.length - 1;
      const exp = expectedScore(confProbs);
      const sConf = scoreConfidence(confProbs);
      const isHuman = sConf < confGate;
      const laneText = isHuman
        ? "HUMAN REVIEW (Confidence too low — do not automate!)"
        : exp >= maxLv * 0.625
          ? "HIGH-SEVERITY ESCALATION (High confidence + High score)"
          : exp >= maxLv * 0.375
            ? "AUTO-ROUTE TO QUEUE (High confidence + Mid score)"
            : "AUTO-LOG / BACKLOG (High confidence + Low score)";

      stage.innerHTML = `
        <span class="pill-tag gold">Pattern #2 · Confidence Gate / Routing by Confidence (Hero Pillar Lesson)</span>
        <h3>The score says <em>what</em>. Distance-aware confidence says <em>whether to act</em>.</h3>
        <div class="split-2" style="margin-block-start:0.75rem">
          <div>
            <div class="chips" style="margin-block-end:0.65rem">
              ${suite.primitives.score.presets
                .map((pr, idx) => `<button type="button" class="chip" data-cpr="${idx}">${escapeHtml(pr.label)}</button>`)
                .join("")}
            </div>
            <div class="slider-row">
              <label for="confGateSlider">Human escalation gate <code>min_confidence</code></label>
              <span class="mono-val">${confGate.toFixed(2)}</span>
              <input id="confGateSlider" type="range" min="0.20" max="0.85" step="0.05" value="${confGate}" />
            </div>
            <div class="sculptor-list" style="margin-block-start:0.6rem">
              ${levels
                .map(
                  (lv, i) => `<div class="sculpt-row compact">
                    <span class="lv-badge">${lv.level}</span>
                    <span class="sculpt-lbl">${escapeHtml(lv.short)}</span>
                    <input type="range" min="0" max="1" step="0.01" value="${confProbs[i] ?? 0}" data-clv="${i}" />
                    <span class="mono-val">${fmtPct(confProbs[i] ?? 0)}</span>
                  </div>`
                )
                .join("")}
            </div>
            <div class="outcome-pill ${isHuman ? "danger" : "ok"}" style="margin-block-start:0.75rem">
              <strong>Code routes to:</strong> ${escapeHtml(laneText)}
            </div>
          </div>
          <div>
            ${renderConfidencePlaneSvg(exp, sConf, maxLv, confGate, maxLv * 0.625)}
            <div class="insight-box" style="margin-block-start:0.6rem">
              Try clicking <strong>“Opposite-ends trap”</strong>: the dot sits right in the middle on X (<code>score = ${(maxLv / 2).toFixed(1)}</code>)
              but plunges to <code>Y = 0.00</code> on Confidence, dropping straight into the red Human Review Zone!
            </div>
          </div>
        </div>
      `;

      $("confGateSlider").addEventListener("input", (e) => {
        confGate = Number(e.target.value);
        drawPat();
      });
      stage.querySelectorAll("[data-cpr]").forEach((b) =>
        b.addEventListener("click", () => {
          confProbs = [...suite.primitives.score.presets[Number(b.dataset.cpr)].probs];
          drawPat();
        })
      );
      stage.querySelectorAll("[data-clv]").forEach((sl) =>
        sl.addEventListener("input", () => {
          confProbs = adjustSimplex(confProbs, Number(sl.dataset.clv), Number(sl.value));
          drawPat();
        })
      );
      return;
    }

    if (activePat === "probability-routing") {
      const actions = suite.patterns.probability_routing?.actions || [];
      const act = actions[selectedRiskIdx] || actions[0];
      if (!act) {
        stage.innerHTML = "<p>No risk-routing actions defined.</p>";
        return;
      }
      const allowed = probVal >= act.threshold;
      const confirmBand = !allowed && probVal >= 0.67;

      stage.innerHTML = `
        <span class="pill-tag cyan">Pattern #3 · Routing by Probability (Risk-Scaled Thresholds)</span>
        <h3>One threshold does not fit all actions — raise the probability bar for irreversible risk</h3>
        <div class="split-2" style="margin-block-start:0.8rem">
          <div>
            <div class="risk-ladder">
              ${actions
                .map(
                  (a, idx) => `<button type="button" class="risk-row ${idx === selectedRiskIdx ? "active" : ""}" data-rk="${idx}">
                    <div>
                      <strong>${escapeHtml(a.label)}</strong>
                      <span class="muted-xs">${escapeHtml(a.risk)}</span>
                    </div>
                    <span class="tag tag-${a.color || "accent"}">p ≥ ${a.threshold.toFixed(2)}</span>
                  </button>`
                )
                .join("")}
            </div>
            <div class="slider-row" style="margin-block-start:0.85rem">
              <label for="riskProbSlider">Chosen option probability <code>p = probabilities[choice]</code></label>
              <span class="mono-val">${fmtPct(probVal)}</span>
              <input id="riskProbSlider" type="range" min="0.40" max="0.99" step="0.01" value="${probVal}" />
            </div>
          </div>

          <div>
            <div class="formula-card">
              <div class="formula-title">Selected Action: ${escapeHtml(act.label)}</div>
              <p style="margin:0.25rem 0 0.7rem;color:var(--muted);font-size:0.88rem">${escapeHtml(act.consequence)}</p>
              <div class="risk-bar-wrap">
                <div class="risk-bar-track">
                  <div class="risk-bar-fill" style="width:${probVal * 100}%"></div>
                  <div class="risk-marker" style="left:${act.threshold * 100}%">
                    <span>Gate ${act.threshold.toFixed(2)}</span>
                  </div>
                </div>
              </div>
              <div class="outcome-pill ${allowed ? "ok" : confirmBand ? "warn" : "danger"}" style="margin-block-start:1rem">
                ${
                  allowed
                    ? `<strong>AUTO-EXECUTE ALLOWED:</strong> p = ${probVal.toFixed(2)} clears the ${act.threshold.toFixed(2)} bar (≤${Math.round((1 - probVal) * 100)}% error risk).`
                    : confirmBand
                      ? `<strong>VERIFY / CONFIRM FIRST:</strong> p = ${probVal.toFixed(2)} is plausible, but below the ${act.threshold.toFixed(2)} bar for this stake level.`
                      : `<strong>BLOCK &amp; ROUTE TO HUMAN:</strong> p = ${probVal.toFixed(2)} &lt; 0.67 — model is genuinely unsure.`
                }
              </div>
            </div>
          </div>
        </div>
      `;

      stage.querySelectorAll("[data-rk]").forEach((b) =>
        b.addEventListener("click", () => {
          selectedRiskIdx = Number(b.dataset.rk);
          drawPat();
        })
      );
      $("riskProbSlider").addEventListener("input", (e) => {
        probVal = Number(e.target.value);
        drawPat();
      });
      return;
    }

    if (activePat === "noul-screen") {
      const ns = suite.patterns.noul_screen;
      const vol = ns.daily_volume || 30000;
      const s1PerCall = (ns.stage1_tokens / 1_000_000) * 0.042;
      const unscreenedMonthly = vol * 30 * ns.stage2_cost_usd;
      const screenedMonthly = vol * 30 * (s1PerCall + passRate * ns.stage2_cost_usd);
      const savedPct = unscreenedMonthly > 0 ? (unscreenedMonthly - screenedMonthly) / unscreenedMonthly : 0;

      stage.innerHTML = `
        <span class="pill-tag green">Pattern #4 · Screen with a Noul First (Two-Stage Cost Gate)</span>
        <h3>Drop ${Math.round((1 - passRate) * 100)}% of irrelevant traffic for fractions of a cent before heavy stages run</h3>
        <div class="split-2" style="margin-block-start:0.8rem">
          <div>
            <p class="prompt-quote">Stage-1 Noul: “${escapeHtml(ns.stage1_question)}”</p>
            <div class="slider-row">
              <label for="passRateSlider">Share of traffic that passes Stage-1 Noul</label>
              <span class="mono-val">${fmtPct(passRate, 0)} pass</span>
              <input id="passRateSlider" type="range" min="0.03" max="0.90" step="0.01" value="${passRate}" />
            </div>
            <div class="kpi-grid-2" style="margin-block-start:0.8rem">
              <div class="kpi-tile red">
                <span class="mini-k">Without Noul Screen / mo</span>
                <strong>${fmtUsd(unscreenedMonthly)}</strong>
                <span class="muted-xs">100% hit ${escapeHtml(ns.stage2_label)}</span>
              </div>
              <div class="kpi-tile green">
                <span class="mini-k">With Stage-1 Noul / mo</span>
                <strong>${fmtUsd(screenedMonthly)}</strong>
                <span class="muted-xs">${Math.round(savedPct * 100)}% cost eliminated!</span>
              </div>
            </div>
          </div>

          <div class="funnel-viz">
            <div class="funnel-step full">
              <strong>${vol.toLocaleString()} / day</strong> · Inbound traffic enters tiny Stage-1 Noul (${ns.stage1_tokens} tok · ${fmtUsd(s1PerCall)}/req)
            </div>
            <div class="funnel-split">
              <div class="funnel-drop" style="flex:${Math.max(12, Math.round((1 - passRate) * 100))}">
                <strong>${Math.round(vol * (1 - passRate)).toLocaleString()}</strong> dropped early ($0 Stage-2)
              </div>
              <div class="funnel-pass" style="flex:${Math.max(12, Math.round(passRate * 100))}">
                <strong>${Math.round(vol * passRate).toLocaleString()}</strong> pass → Stage-2
              </div>
            </div>
            <div class="funnel-step stage2">
              <strong>Stage 2:</strong> ${escapeHtml(ns.stage2_label)} (${fmtUsd(ns.stage2_cost_usd)}/call) runs ONLY on survivors.
            </div>
          </div>
        </div>
      `;

      $("passRateSlider").addEventListener("input", (e) => {
        passRate = Number(e.target.value);
        drawPat();
      });
      return;
    }

    if (activePat === "companion-noul") {
      const ch = suite.primitives.choice;
      const opts = ch.options;
      const probs = compOutOfScope ? opts.map((o) => o.out_of_scope_p) : opts.map((o) => o.in_scope_p);
      const maxP = Math.max(...probs);
      const win = opts[probs.indexOf(maxP)] || opts[0];
      const noulP = compOutOfScope ? ch.companion_out_of_scope_p : ch.companion_in_scope_p;

      stage.innerHTML = `
        <span class="pill-tag violet">Pattern #5 · Companion Noul (Catching “None of the Above”)</span>
        <h3>A Choice MUST pick an option — pair it with a parallel Noul to catch out-of-scope inputs</h3>
        <div class="chips" style="margin-block:0.65rem">
          <button type="button" class="chip ${compOutOfScope ? "on" : ""}" id="cnOut">Out-of-scope message (Breaks raw Choice!)</button>
          <button type="button" class="chip ${!compOutOfScope ? "on" : ""}" id="cnIn">In-scope message (Passes cleanly)</button>
        </div>
        <div class="state-snippet" style="margin-block-end:0.8rem">${escapeHtml(compOutOfScope ? ch.out_of_scope_state : ch.in_scope_state)}</div>
        <div class="split-2">
          <div class="compare-card ${compOutOfScope ? "bad" : "good"}">
            <h4>❌ Raw Choice Alone</h4>
            <p class="muted-xs">Forced to pick a winner even when nothing matches:</p>
            ${renderProbBarsHtml(opts.map((o, i) => ({ label: o.label, prob: probs[i] })), compOutOfScope ? "red" : "")}
            <div class="outcome-pill ${compOutOfScope ? "danger" : "ok"}" style="margin-block-start:0.65rem">
              ${compOutOfScope ? `MISROUTED to <code>${escapeHtml(win.label)}</code> (${fmtPct(maxP)})!` : `Routed to <code>${escapeHtml(win.label)}</code> (${fmtPct(maxP)})`}
            </div>
          </div>
          <div class="compare-card good">
            <h4>✅ Choice + Parallel Companion Noul (1 Call)</h4>
            <p class="muted-xs">Parallel Noul: “${escapeHtml(ch.companion_noul_instruction)}”</p>
            ${renderProbBarsHtml([{ label: "P(any fits)", prob: noulP }], noulP >= 0.5 ? "green" : "red")}
            <div class="outcome-pill ${noulP < 0.5 ? "warn" : "ok"}" style="margin-block-start:0.65rem">
              ${
                noulP < 0.5
                  ? `<strong>CIRCUIT BREAKER TRIPPED!</strong> Companion Noul = ${noulP.toFixed(2)} &lt; 0.50 → code ignores Choice and sends to general/fallback lane!`
                  : `<strong>FIT VERIFIED:</strong> Companion Noul = ${noulP.toFixed(2)} ≥ 0.50 → safe to route to <code>${escapeHtml(win.label)}</code>!`
              }
            </div>
          </div>
        </div>
      `;

      $("cnOut").addEventListener("click", () => {
        compOutOfScope = true;
        drawPat();
      });
      $("cnIn").addEventListener("click", () => {
        compOutOfScope = false;
        drawPat();
      });
      return;
    }

    // Pattern #6: Composite Scoring
    const comp = suite.patterns.composite_scoring;
    const wSum = weights.reduce((a, b) => a + b, 0) || 1;
    const ranked = (comp.candidates || [])
      .map((c) => {
        const total = dims.reduce((acc, d, i) => acc + (Number(c.scores[d.id] || 0) * weights[i]) / wSum, 0);
        return { ...c, composite: total };
      })
      .sort((a, b) => b.composite - a.composite);

    stage.innerHTML = `
      <span class="pill-tag gold">Pattern #6 · Composite Scoring (Zero-Cost Re-Ranking in Code)</span>
      <h3>Score atomic dimensions once — shift team priorities by dragging weights, never re-prompting</h3>
      <div class="split-2" style="margin-block-start:0.8rem">
        <div>
          <div class="meta-label">Code-Owned Dimension Weights (0 Model Calls!)</div>
          ${dims
            .map(
              (d, i) => `<div class="slider-row">
                <label for="cw-${i}">${escapeHtml(d.label)}</label>
                <span class="mono-val">${Math.round((weights[i] / wSum) * 100)}%</span>
                <input id="cw-${i}" type="range" min="0" max="1" step="0.05" value="${weights[i]}" data-cw="${i}" />
              </div>`
            )
            .join("")}
          <div class="chips" style="margin-block-start:0.6rem">
            <button type="button" class="chip" id="cwPreset0">Default weights</button>
            <button type="button" class="chip" id="cwPreset1">Prioritize #1 heavily</button>
            <button type="button" class="chip" id="cwPreset2">Prioritize #3 heavily</button>
          </div>
        </div>
        <div>
          <div class="meta-label">Live Ranked Queue (Recalculated Instantly in Code)</div>
          <div class="rank-list">
            ${ranked
              .map(
                (c, rankIdx) => `<div class="rank-card ${rankIdx === 0 ? "top" : ""}">
                  <div class="rank-head">
                    <span class="rank-num">#${rankIdx + 1}</span>
                    <strong>${escapeHtml(c.name)}</strong>
                    <span class="mono-val gold">${Math.round(c.composite * 100)} pts</span>
                  </div>
                  <div class="bar-track" style="margin-block:0.4rem"><span class="bar-fill ${rankIdx === 0 ? "" : "cyan"}" style="width:${c.composite * 100}%"></span></div>
                  <div class="muted-xs">${dims.map((d) => `${d.label}: ${Math.round((c.scores[d.id] || 0) * 100)}`).join(" · ")}</div>
                </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-cw]").forEach((sl) =>
      sl.addEventListener("input", () => {
        weights[Number(sl.dataset.cw)] = Number(sl.value);
        drawPat();
      })
    );
    $("cwPreset0").addEventListener("click", () => {
      weights = dims.map((d) => d.default_weight);
      drawPat();
    });
    $("cwPreset1").addEventListener("click", () => {
      weights = dims.map((_, i) => (i === 0 ? 0.85 : 0.08));
      drawPat();
    });
    $("cwPreset2").addEventListener("click", () => {
      weights = dims.map((_, i) => (i === dims.length - 1 ? 0.85 : 0.08));
      drawPat();
    });
  }

  root.querySelectorAll("#patNav .pat-pill").forEach((b) =>
    b.addEventListener("click", () => {
      activePat = b.dataset.pat;
      drawPat();
    })
  );

  drawPat();

  mountChallenge(
    $("patChallenge"),
    "patterns-1",
    {
      prompt:
        "Your 4-department Choice classifier keeps misrouting press inquiries into `sales` because a Choice must pick an option. TypeSafe docs recommend a better fix than adding an `other` choice — what is it?",
      options: [
        { id: "temp", label: "Lower model temperature to 0" },
        { id: "companion", label: "Pair the Choice with a parallel Companion Noul asking whether ANY option fits" },
        { id: "fine", label: "Fine-tune Jev on press inquiries" },
      ],
      correct_id: "companion",
      explanation:
        "An `other` option competes directly with real classes for probability mass, and Jev cannot be fine-tuned. A parallel Companion Noul runs in the same request and cleanly tells your code when none of the options apply!",
    },
    ctx.onChallengeSolved,
    ctx.solvedSet
  );
}

/* =========================================================================
 * TAB 5: JAGGEDNESS LAB — Interactive "Break Jev → Fix Architecture"
 * ========================================================================= */
export function renderJaggednessTab(suite, ctx, globalJagged) {
  const root = $("jaggedLabRoot");
  if (!root) return;

  const domainCases = suite.jaggedness || [];
  let activeIdx = 0;
  let fixedView = false;
  let noisePct = 70;

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Jaggedness Simulator · Break It, Then Fix the Architecture</h2>
        <p class="lede compact">
          Jev is fast and calibrated, <strong>not</strong> a calculator or mind-reader. Click any failure mode for
          <strong>${escapeHtml(suite.name)}</strong>, inspect why the naive question fails, then flip the switch to see the System One fix.
        </p>
      </div>
    </div>

    <div class="chips" id="jagChips" style="margin-block-end:0.85rem"></div>
    <div class="surface-box" id="jagStage"></div>

    <details class="code-disclosure" style="margin-block-start:1rem">
      <summary>Full Official TypeSafe Jaggedness Reference (${(globalJagged?.items || []).length} Failure Modes)</summary>
      <div class="pill-grid" style="margin-block-start:0.75rem">
        ${(globalJagged?.items || [])
          .map(
            (it) => `<article class="pill">
              <h3>${escapeHtml(it.title)}</h3>
              <p>${escapeHtml(it.instead)}</p>
            </article>`
          )
          .join("")}
      </div>
    </details>

    <div id="jagChallenge" style="margin-block-start:1rem"></div>
  `;

  function drawJag() {
    const item = domainCases[activeIdx] || domainCases[0];
    if (!item) return;

    const chips = $("jagChips");
    chips.innerHTML = domainCases
      .map(
        (c, idx) =>
          `<button type="button" class="chip ${idx === activeIdx ? "on" : ""}" data-jag="${idx}">${escapeHtml(c.title)}</button>`
      )
      .join("");
    chips.querySelectorAll("[data-jag]").forEach((b) =>
      b.addEventListener("click", () => {
        activeIdx = Number(b.dataset.jag);
        fixedView = false;
        drawJag();
      })
    );

    const isRot = item.id === "context_rot";
    const rotConf = Math.max(0.18, Math.round((0.95 - (noisePct / 100) * 0.72) * 100) / 100);
    const rotCostX = (1 + (noisePct / 100) * 9).toFixed(1);

    $("jagStage").innerHTML = `
      <div class="section-head">
        <div>
          <span class="pill-tag ${fixedView ? "green" : "red"}">${fixedView ? "✅ SYSTEM ONE ARCHITECTURE" : "❌ NAIVE PROMPT TRAP"}</span>
          <h3>${escapeHtml(item.title)}</h3>
        </div>
        <div class="seg-control">
          <button type="button" class="seg-btn ${!fixedView ? "active" : ""}" id="jagTrapBtn">❌ Naive Trap</button>
          <button type="button" class="seg-btn ${fixedView ? "active" : ""}" id="jagFixBtn">✅ Fixed Architecture</button>
        </div>
      </div>

      <div class="state-snippet" style="margin-block:0.75rem"><strong>State:</strong> ${escapeHtml(item.sample_state)}</div>

      ${
        isRot
          ? `<div class="rot-widget">
              <div class="slider-row">
                <label for="rotSlider">Irrelevant distractor context in <code>state</code></label>
                <span class="mono-val">${fixedView ? "0% (Filtered in code!)" : `${noisePct}% noise`}</span>
                <input id="rotSlider" type="range" min="0" max="90" step="5" value="${fixedView ? 0 : noisePct}" ${fixedView ? "disabled" : ""} />
              </div>
              <div class="stat-row-3" style="margin-block-start:0.5rem">
                <div><span class="mini-k">Signal Clarity</span><strong class="mini-v ${fixedView || rotConf > 0.7 ? "green" : "red"}">${fixedView ? "0.96" : rotConf.toFixed(2)}</strong></div>
                <div><span class="mini-k">Input Token Bloat</span><strong class="mini-v ${fixedView ? "green" : "warn"}">${fixedView ? "1.0×" : `${rotCostX}×`}</strong></div>
                <div><span class="mini-k">Fix</span><strong class="mini-v cyan">Filter in SQL / Code</strong></div>
              </div>
            </div>`
          : ""
      }

      <div class="split-2" style="margin-block-start:0.75rem">
        <div class="compare-card ${fixedView ? "muted-card" : "bad"}">
          <h4>❌ What fails in production</h4>
          <p><strong>Naive question:</strong> ${escapeHtml(item.trap_question)}</p>
          <p class="err-note">${escapeHtml(item.bad_result)}</p>
        </div>
        <div class="compare-card ${fixedView ? "good" : "muted-card"}">
          <h4>✅ System One Fix (Code + Atomic Jev)</h4>
          <p>${escapeHtml(item.good_fix)}</p>
          <p class="ok-note">${escapeHtml(item.good_result)}</p>
          <pre class="code-mini"><code>${escapeHtml(item.code_diff)}</code></pre>
        </div>
      </div>
    `;

    $("jagTrapBtn").addEventListener("click", () => {
      fixedView = false;
      drawJag();
    });
    $("jagFixBtn").addEventListener("click", () => {
      fixedView = true;
      drawJag();
    });
    const rotSlider = $("rotSlider");
    if (rotSlider) {
      rotSlider.addEventListener("input", (e) => {
        noisePct = Number(e.target.value);
        drawJag();
      });
    }
  }

  drawJag();

  mountChallenge(
    $("jagChallenge"),
    "jagged-1",
    {
      prompt:
        "You need to know how many of 18 candidate items in a JSON array are fruits. What is TypeSafe's documented reliable pattern?",
      options: [
        { id: "count", label: "Ask one Score question from 0 to 18" },
        { id: "noul", label: "Fan out 18 parallel Nouls (`Is items[i] a fruit?`) in ONE request and `sum()` them in code" },
        { id: "prose", label: "Ask Jev to list all fruits in JSON" },
      ],
      correct_id: "noul",
      explanation:
        "Jev cannot count reliably (and cannot generate lists). Fanning out one Noul per item in a single parallel request and summing in code is fast, cheap, and exact!",
    },
    ctx.onChallengeSolved,
    ctx.solvedSet
  );
}

/* =========================================================================
 * TAB 6: SCENARIOS — Step-Through Animated Production Pipelines
 * ========================================================================= */
export function renderScenariosTab(suite, globalScenarios) {
  const root = $("scenariosLabRoot");
  if (!root || !suite?.pipeline) return;

  const pipe = suite.pipeline;
  const stages = pipe.stages || [];
  let activeStep = 0;
  let timer = null;

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Interactive Production Pipeline · ${escapeHtml(pipe.title)}</h2>
        <p class="lede compact">
          Step through a live request moving from deterministic code → structured state → parallel Jev 1.14 fan-out → confidence gate → paired generative LLM.
        </p>
      </div>
      <div class="composer-row">
        <button type="button" class="btn ghost btn-sm" id="pipePrev">← Prev</button>
        <button type="button" class="btn primary btn-sm" id="pipePlay">Auto-Play ▶</button>
        <button type="button" class="btn ghost btn-sm" id="pipeNext">Next →</button>
      </div>
    </div>

    <div class="state-snippet" style="margin-block-end:0.85rem"><strong>Live Event:</strong> ${escapeHtml(pipe.sample_input)}</div>
    <div class="surface-box" id="pipeSvgWrap"></div>
    <div class="surface-box" id="pipeInspector" style="margin-block-start:0.85rem"></div>

    <details class="code-disclosure" style="margin-block-start:1rem">
      <summary>More Classic TypeSafe Architectures (${(globalScenarios?.items || []).length} Blueprints)</summary>
      <div class="pill-grid" style="margin-block-start:0.75rem">
        ${(globalScenarios?.items || [])
          .map(
            (sc) => `<article class="pill">
              <div class="scenario-top">
                <h3>${escapeHtml(sc.title)}</h3>
                <span class="tag tag-accent">${escapeHtml(sc.badge)}</span>
              </div>
              <p style="margin-block:0.4rem">${escapeHtml(sc.summary)}</p>
              <ol class="steps">${(sc.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
            </article>`
          )
          .join("")}
      </div>
    </details>
  `;

  function stopPlay() {
    if (timer) {
      clearInterval(timer);
      timer = null;
      const btn = $("pipePlay");
      if (btn) btn.textContent = "Auto-Play ▶";
    }
  }

  function drawPipe() {
    const st = stages[activeStep] || stages[0];
    if (!st) return;

    $("pipeSvgWrap").innerHTML = renderPipelineSvg(stages, activeStep);
    $("pipeSvgWrap").querySelectorAll(".pipe-node").forEach((node) => {
      node.addEventListener("click", () => {
        stopPlay();
        activeStep = Number(node.dataset.step);
        drawPipe();
      });
    });

    const totalMsSoFar = stages.slice(0, activeStep + 1).reduce((a, s) => a + (Number(s.latency_ms) || 0), 0);
    $("pipeInspector").innerHTML = `
      <div class="split-2">
        <div>
          <span class="pill-tag ${st.owner.includes("Jev") ? "gold" : st.owner.includes("LLM") ? "violet" : "cyan"}">
            Step ${st.step} of ${stages.length} · Owned by ${escapeHtml(st.owner)}
          </span>
          <h3 style="margin:0.45rem 0 0.35rem">${escapeHtml(st.name)}</h3>
          <p class="lede compact">${escapeHtml(st.summary)}</p>
          <div class="stat-row-3" style="margin-block-start:0.7rem">
            <div><span class="mini-k">Step Latency</span><strong class="mini-v cyan">${st.latency_ms} ms</strong></div>
            <div><span class="mini-k">Step Cost</span><strong class="mini-v green">${escapeHtml(st.cost)}</strong></div>
            <div><span class="mini-k">Cumulative</span><strong class="mini-v">${totalMsSoFar} ms</strong></div>
          </div>
        </div>
        <div>
          <div class="meta-label">Data Passing Through This Stage</div>
          <pre class="state-pre">${escapeHtml(st.payload)}</pre>
          <div class="meta-label" style="margin-block-start:0.6rem">Code Executed</div>
          <pre class="code-mini"><code>${escapeHtml(st.code)}</code></pre>
        </div>
      </div>
    `;
  }

  $("pipePrev").addEventListener("click", () => {
    stopPlay();
    activeStep = (activeStep - 1 + stages.length) % stages.length;
    drawPipe();
  });
  $("pipeNext").addEventListener("click", () => {
    stopPlay();
    activeStep = (activeStep + 1) % stages.length;
    drawPipe();
  });
  $("pipePlay").addEventListener("click", () => {
    if (timer) {
      stopPlay();
      return;
    }
    $("pipePlay").textContent = "Pause ❚❚";
    timer = setInterval(() => {
      activeStep = (activeStep + 1) % stages.length;
      drawPipe();
    }, 1700);
  });

  drawPipe();
}

/* =========================================================================
 * TAB 7: LIVE JUDGE WORKBENCH — Real OpenRouter Decisions API
 * ========================================================================= */
export function renderLiveJudgeTab(suite, ctx) {
  const root = $("liveWorkbenchRoot");
  if (!root || !suite?.playground) return;

  const initialPreset = suite.playground.presets[0];
  let stateText =
    typeof initialPreset?.state === "string"
      ? initialPreset.state
      : JSON.stringify(initialPreset?.state || "", null, 2);
  let questionsObj = structuredClone(suite.playground.questions);

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2>Live Decision Workbench · <code>typesafe/jev-1.14</code></h2>
        <p class="lede compact">
          Fires real <code>POST /api/alpha/decisions</code> calls through OpenRouter using server-side <code>OPENROUTER_API_KEY</code>.
          Keys never enter the browser and failures are always reported honestly.
        </p>
      </div>
      <span class="badge ${ctx.isLive ? "ok" : "warn"}">${ctx.isLive ? "OpenRouter key detected" : "Key not set (.env)"}</span>
    </div>

    <div class="chips" id="livePresetLoader" style="margin-block-end:0.85rem"></div>

    <div class="split-2">
      <div class="surface-box">
        <label class="field-lbl" for="liveStateInput">State (plain text or JSON)</label>
        <textarea id="liveStateInput" rows="5">${escapeHtml(stateText)}</textarea>

        <div class="section-head" style="margin-block-start:0.85rem">
          <span class="meta-label">Parallel Questions Sent in 1 Request</span>
          <button type="button" class="btn ghost btn-sm" id="liveAddNoulBtn">+ Add Custom Noul</button>
        </div>
        <div id="liveQuestionList" class="q-builder-list"></div>

        <div class="composer-row" style="margin-block-start:0.85rem">
          <button type="button" class="btn primary" id="liveRunBtn">Call Live Jev 1.14</button>
          <button type="button" class="btn ghost" id="liveClearBtn">Clear</button>
        </div>
        <div class="err" id="liveErrBox" hidden></div>
      </div>

      <div class="surface-box">
        <div class="meta-label">Exact Request Payload Preview</div>
        <details class="code-disclosure" open>
          <summary>POST /api/judge → OpenRouter /api/alpha/decisions</summary>
          <pre class="code-live" id="livePayloadPre"></pre>
        </details>
        <div id="liveMetricsRow" style="margin-block-start:0.75rem"></div>
        <div id="liveAnswersOut"></div>
        <div id="livePolicyOut"></div>
      </div>
    </div>
  `;

  function parseState(raw) {
    const t = raw.trim();
    if (t.startsWith("{") || t.startsWith("[")) {
      try {
        return JSON.parse(t);
      } catch {
        return t;
      }
    }
    return t;
  }

  function refreshPreview() {
    const qList = $("liveQuestionList");
    qList.innerHTML = Object.entries(questionsObj)
      .map(
        ([qid, q]) => `<div class="q-item">
          <div class="q-head">
            <span class="tag tag-accent">${escapeHtml(q.type.toUpperCase())}</span>
            <code>${escapeHtml(qid)}</code>
            ${
              !["department", "frustration", "is_urgent"].includes(qid)
                ? `<button type="button" class="q-del" data-del="${escapeHtml(qid)}" aria-label="Remove ${escapeHtml(qid)}">×</button>`
                : ""
            }
          </div>
          <input type="text" class="q-inst" data-qid="${escapeHtml(qid)}" value="${escapeHtml(q.instructions)}" />
        </div>`
      )
      .join("");

    qList.querySelectorAll(".q-inst").forEach((inp) => {
      inp.addEventListener("input", () => {
        questionsObj[inp.dataset.qid].instructions = inp.value;
        updatePayloadText();
      });
    });
    qList.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        delete questionsObj[btn.dataset.del];
        refreshPreview();
      });
    });
    updatePayloadText();
  }

  function updatePayloadText() {
    const st = parseState($("liveStateInput").value);
    $("livePayloadPre").textContent = JSON.stringify(
      { model: "typesafe/jev-1.14", state: st, questions: questionsObj },
      null,
      2
    );
  }

  const loader = $("livePresetLoader");
  loader.innerHTML = (suite.playground.presets || [])
    .map(
      (p, i) =>
        `<button type="button" class="chip ${i === 0 ? "on" : ""}" data-lp="${i}">Load: ${escapeHtml(p.label)}</button>`
    )
    .join("");
  loader.querySelectorAll("[data-lp]").forEach((b) =>
    b.addEventListener("click", () => {
      const p = suite.playground.presets[Number(b.dataset.lp)];
      $("liveStateInput").value =
        typeof p.state === "string" ? p.state : JSON.stringify(p.state, null, 2);
      loader.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      updatePayloadText();
    })
  );

  $("liveStateInput").addEventListener("input", updatePayloadText);

  $("liveAddNoulBtn").addEventListener("click", () => {
    const idx = Object.keys(questionsObj).length + 1;
    questionsObj[`custom_check_${idx}`] = {
      type: "noul",
      instructions: "Does the state require human manager sign-off before proceeding?",
    };
    refreshPreview();
  });

  $("liveClearBtn").addEventListener("click", () => {
    $("liveAnswersOut").innerHTML = "";
    $("livePolicyOut").innerHTML = "";
    $("liveMetricsRow").innerHTML = "";
    $("liveErrBox").hidden = true;
  });

  $("liveRunBtn").addEventListener("click", async () => {
    const err = $("liveErrBox");
    const btn = $("liveRunBtn");
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = "Calling Jev 1.14…";
    try {
      const data = await ctx.fetchJSON("/api/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: parseState($("liveStateInput").value),
          questions: questionsObj,
        }),
      });
      const inTok = Number(data.usage?.input_tokens || 0);
      const estBill = (inTok / 1_000_000) * 0.042;
      $("liveMetricsRow").innerHTML = `
        <div class="stat-row-3">
          <div><span class="mini-k">Model</span><strong class="mini-v">${escapeHtml(data.model || "jev-1.14")}</strong></div>
          <div><span class="mini-k">Latency</span><strong class="mini-v cyan">${data.latency_ms} ms</strong></div>
          <div><span class="mini-k">Jev Bill (out $0)</span><strong class="mini-v green">${fmtUsd(estBill)} (${inTok} in)</strong></div>
        </div>
      `;

      const cards = Object.entries(data.answers || {}).map(([qid, ans]) => {
        if (ans.type === "noul") {
          const n = Number(ans.noul || 0);
          return `<article class="answer-card">
            <h3>Noul · ${escapeHtml(qid)}</h3>
            <div class="answer-value">${n.toFixed(3)}</div>
            ${renderProbBarsHtml([{ label: "P(yes)", prob: n }], "green")}
            <p class="footnote">No separate confidence field</p>
          </article>`;
        }
        if (ans.type === "score") {
          return `<article class="answer-card">
            <h3>Score · ${escapeHtml(qid)}</h3>
            <div class="answer-value">${Number(ans.score).toFixed(2)}</div>
            ${renderProbBarsHtml(
              Object.entries(ans.probabilities || {}).map(([k, v]) => ({ label: `L${k}`, prob: Number(v) })),
              "cyan"
            )}
            <p class="footnote">confidence ${Number(ans.confidence ?? 0).toFixed(2)}</p>
          </article>`;
        }
        return `<article class="answer-card">
          <h3>Choice · ${escapeHtml(qid)}</h3>
          <div class="answer-value">${escapeHtml(ans.choice)}</div>
          ${renderProbBarsHtml(Object.entries(ans.probabilities || {}).map(([k, v]) => ({ label: k, prob: Number(v) })))}
          <p class="footnote">confidence ${Number(ans.confidence ?? 0).toFixed(2)}</p>
        </article>`;
      });

      $("liveAnswersOut").innerHTML = `<div class="answer-grid">${cards.join("")}</div>`;
      if (data.policy) {
        const cls = data.policy.lane === "human" ? "human" : data.policy.lane === "confirm" ? "warn" : "";
        $("livePolicyOut").innerHTML = `<div class="policy-box ${cls}">
          <strong>Policy output:</strong> <code>${escapeHtml(data.policy.action)}</code>
          · lane <code>${escapeHtml(data.policy.lane)}</code>
          · priority <code>${escapeHtml(data.policy.priority)}</code>
        </div>`;
      }
    } catch (e) {
      err.hidden = false;
      err.textContent = e.message;
    } finally {
      btn.disabled = false;
      btn.textContent = "Call Live Jev 1.14";
    }
  });

  // Expose programmatic loader for Playground -> Live Judge jump
  ctx.setLivePayload = (state, qs) => {
    $("liveStateInput").value = typeof state === "string" ? state : JSON.stringify(state, null, 2);
    if (qs) questionsObj = structuredClone(qs);
    refreshPreview();
  };

  refreshPreview();
}
