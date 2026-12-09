/**
 * Jev Lesson Lab — Application Orchestrator
 * Manages accessible tabs, mastery tracking, hero mini-diagrams,
 * canned/custom domain suite propagation, and reference tabs.
 */

import { escapeHtml } from "./js/math.js";
import {
  renderCostTab,
  renderJaggednessTab,
  renderLiveJudgeTab,
  renderPatternsTab,
  renderPlaygroundTab,
  renderPrimitivesTab,
  renderScenariosTab,
} from "./js/lessons.js";
import { initSuiteStudio } from "./js/suite-studio.js";
import { renderMiniFanoutSvg, renderMiniGateSvg } from "./js/visuals.js";

const MASTERY_KEY = "jev_lesson_lab_mastery_v1";

function $(id) {
  return document.getElementById(id);
}

async function fetchJSON(url, opts) {
  const r = await fetch(url, opts);
  if (!r.ok) {
    let detail = r.statusText;
    try {
      const j = await r.json();
      detail = j.detail || JSON.stringify(j);
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return r.json();
}

function loadMastery() {
  try {
    const arr = JSON.parse(localStorage.getItem(MASTERY_KEY) || "[]");
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveMastery(set) {
  try {
    localStorage.setItem(MASTERY_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}

function updateMasteryUI(set) {
  const count = Math.min(5, set.size);
  const el = $("masteryText");
  if (el) {
    el.textContent =
      count >= 5 ? "All 5 Intuitions Mastered ★" : `Intuitions tested: ${count} / 5`;
  }
}

/** Accessible single-row tablist with keyboard nav, beforematch, & scroll-fade fallback */
function initAccessibleTabs() {
  const tablist = $("labTablist");
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  function selectTab(tabName, { focus = false, scrollLab = false } = {}) {
    const targetBtn = tabs.find((t) => t.dataset.tab === tabName) || tabs[0];
    tabs.forEach((btn) => {
      const active = btn === targetBtn;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      const active = panel.id === `tab-${targetBtn.dataset.tab}`;
      if (active) {
        panel.removeAttribute("hidden");
      } else {
        panel.setAttribute("hidden", "until-found");
      }
    });
    targetBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (focus) targetBtn.focus();
    if (scrollLab) {
      $("lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  tabs.forEach((btn, idx) => {
    btn.addEventListener("click", () => selectTab(btn.dataset.tab));
    btn.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
      else if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      if (next !== null) {
        e.preventDefault();
        selectTab(tabs[next].dataset.tab, { focus: true });
      }
    });
  });

  // Sync find-in-page matches inside hidden="until-found" panels
  panels.forEach((panel) => {
    panel.addEventListener("beforematch", () => {
      const name = panel.id.replace(/^tab-/, "");
      selectTab(name);
    });
  });

  // Fallback scroll-edge fade indicators when CSS scroll-driven animations aren't supported
  if (!CSS.supports("animation-timeline", "scroll()")) {
    const [first, last] = [tablist.firstElementChild, tablist.lastElementChild];
    if (first && last && "IntersectionObserver" in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          for (const { target, intersectionRatio } of entries) {
            tablist.classList.toggle(
              target === first ? "more-start" : "more-end",
              intersectionRatio < 1
            );
          }
        },
        { root: tablist, threshold: 1, rootMargin: "1px" }
      );
      obs.observe(first);
      obs.observe(last);
    }
  }

  return { selectTab };
}

function renderHiddenCards(data, selectTab) {
  $("hiddenSub").textContent = data.subtitle || "";
  $("hiddenNote").textContent = data.source_note || "";
  const root = $("hiddenRoot");
  root.innerHTML = "";

  const deepLinkMap = {
    "three-primitives": { tab: "primitives", label: "Open 4-Primitive Lab →" },
    "parallel-fanout": { tab: "patterns", label: "Open Fan-Out Lab →" },
    "output-free": { tab: "cost", label: "Open Cost Wall →" },
    "confidence-not-probability": { tab: "patterns", label: "Open Confidence Gate →" },
    "jaggedness": { tab: "jagged", label: "Open Jaggedness Simulator →" },
  };

  (data.items || []).forEach((item, idx) => {
    const el = document.createElement("article");
    el.className = "scenario" + (idx === 0 ? " open" : "");
    const docs = (item.docs || [])
      .map((u) => `<a href="${escapeHtml(u)}" target="_blank" rel="noopener">docs</a>`)
      .join(" · ");
    const link = deepLinkMap[item.id];
    el.innerHTML = `
      <div class="scenario-top">
        <h3><span class="rank">#${item.rank}</span> ${escapeHtml(item.title)}</h3>
        <span class="tag tag-accent">${escapeHtml(item.badge)}</span>
      </div>
      <p style="margin:0.42rem 0 0;color:var(--muted);font-size:0.89rem">${escapeHtml(item.summary)}</p>
      <div class="scenario-body">
        <p>${escapeHtml(item.detail)}</p>
        <p><strong>Do this:</strong> ${escapeHtml(item.action)}</p>
        <div class="composer-row">
          <span>${docs}</span>
          ${link ? `<button type="button" class="pillar-cta gold" data-jump="${link.tab}">${link.label}</button>` : ""}
        </div>
      </div>
    `;
    el.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest("[data-jump]");
      if (jumpBtn) {
        e.stopPropagation();
        selectTab(jumpBtn.dataset.jump, { scrollLab: true });
        return;
      }
      if (e.target.closest("a")) return;
      el.classList.toggle("open");
    });
    root.appendChild(el);
  });
}

function renderModelCard(card) {
  if (card.versions?.length) {
    $("versionCompareWrap").innerHTML = `
      <table class="card">
        <thead>
          <tr>
            <th>Release</th>
            <th>Model ID</th>
            <th>Released</th>
            <th>Context</th>
            <th>Input</th>
            <th>Primitives</th>
          </tr>
        </thead>
        <tbody>
          ${card.versions
            .map(
              (v) => `<tr>
                <td><strong>${escapeHtml(v.version)}</strong></td>
                <td><code>${escapeHtml(v.model_id)}</code></td>
                <td>${escapeHtml(v.released)}</td>
                <td>${escapeHtml(v.context)}</td>
                <td>${escapeHtml(v.input)}</td>
                <td>${escapeHtml(v.primitives)}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  const rows = [
    ["Flagship model id", card.model_id],
    ["Aliases", `${card.alias} · ${card.preview_alias}`],
    ["Class", card.class],
    ["Default context", `${card.context_window.toLocaleString()} / request · ${card.state_plus_longest_question.toLocaleString()} / question`],
    ["Long context (opt-in)", `${(card.long_context_window || 262000).toLocaleString()} tokens via ${card.long_context_header || "TypeSafe-Danger-Zone-Long-Context: true"}`],
    ["Images & Box (opt-in)", `${card.images_header || "TypeSafe-Danger-Zone-Images: true"} (Dreamer-ready)`],
    ["Input modalities", (card.modalities.input || []).join(", ")],
    ["Output primitives", (card.modalities.output || []).join(", ")],
    ["Not supported", (card.modalities.not_supported || []).join(", ")],
    ["Pricing", `$${card.pricing.input_per_mtok_usd} / MTok input · output FREE`],
    ["Latency", `${card.latency_ms.typical_low}–${card.latency_ms.typical_high} ms`],
    ["Training", card.training.method],
    ["Fine-tune", card.training.fine_tune ? "yes" : "no — shape via state, instructions & criteria"],
    ["Endpoint", card.endpoint],
  ];

  $("cardTable").innerHTML = `<tbody>${rows
    .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(String(v))}</td></tr>`)
    .join("")}</tbody>`;
  $("gotchaGrid").innerHTML = (card.operator_gotchas || [])
    .map((g) => `<article class="pill"><p>${escapeHtml(g)}</p></article>`)
    .join("");
  $("cardDisclaimer").textContent = card.disclaimer || "";
}

async function boot() {
  // Render hero interactive mini-diagrams immediately
  const miniFan = $("miniFanoutSlot");
  const miniGate = $("miniGateSlot");
  if (miniFan) miniFan.innerHTML = renderMiniFanoutSvg();
  if (miniGate) miniGate.innerHTML = renderMiniGateSvg();

  const { selectTab } = initAccessibleTabs();
  const solvedSet = loadMastery();
  updateMasteryUI(solvedSet);

  let health = { live: false };
  try {
    health = await fetchJSON("/api/health");
    const badge = $("liveBadge");
    if (health.live) {
      badge.textContent = "live OpenRouter ready";
      badge.classList.add("ok");
    } else {
      badge.textContent = "offline · 3 canned suites OK";
      badge.classList.add("warn");
    }
  } catch {
    const badge = $("liveBadge");
    badge.textContent = "server offline";
    badge.classList.add("warn");
  }

  const [suitesPayload, hiddenData, jaggedData, scenariosData, cardData] = await Promise.all([
    fetchJSON("/api/suites"),
    fetchJSON("/api/hidden-knowledge"),
    fetchJSON("/api/jaggedness"),
    fetchJSON("/api/scenarios"),
    fetchJSON("/api/model-card"),
  ]);

  renderHiddenCards(hiddenData, selectTab);
  renderModelCard(cardData);

  let currentSuite = null;
  const ctx = {
    isLive: Boolean(health.live),
    fetchJSON,
    solvedSet,
    requestedPattern: null,
    setLivePayload: null,
    onChallengeSolved(id) {
      solvedSet.add(id);
      saveMastery(solvedSet);
      updateMasteryUI(solvedSet);
    },
    loadIntoLiveJudge(state, questions) {
      if (ctx.setLivePayload) ctx.setLivePayload(state, questions);
      selectTab("live", { scrollLab: true });
    },
  };

  function hydrateSuite(suite) {
    currentSuite = suite;
    renderPrimitivesTab(suite, ctx);
    renderPlaygroundTab(suite, ctx);
    renderCostTab(suite, ctx);
    renderPatternsTab(suite, ctx);
    renderJaggednessTab(suite, ctx, jaggedData);
    renderScenariosTab(suite, scenariosData);
    renderLiveJudgeTab(suite, ctx);
  }

  initSuiteStudio({
    cannedSuites: suitesPayload.suites || [],
    generatorModels: suitesPayload.generator_models || [],
    defaultModel: suitesPayload.default_generator_model,
    isLive: Boolean(health.live),
    fetchJSON,
    onSelectSuite: hydrateSuite,
  });

  // Wire hero pillar card jumps directly into the exact interactive lesson
  document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetTab = btn.dataset.jumpTab;
      const targetPat = btn.dataset.jumpPattern;
      if (targetPat && currentSuite) {
        ctx.requestedPattern = targetPat;
        renderPatternsTab(currentSuite, ctx);
      }
      selectTab(targetTab, { scrollLab: true });
    });
  });
}

boot().catch((err) => {
  console.error("Jev Lesson Lab boot failed:", err);
});
