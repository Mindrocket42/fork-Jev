/**
 * Domain Suite Manager (3 canned domains + localStorage custom suites)
 * and the native <dialog> LLM Custom Use-Case Synthesizer with live
 * transparent pre-flight inference billing.
 */

import { escapeHtml, fmtUsd } from "./math.js";

const STORAGE_KEY = "jev_lesson_lab_custom_suites_v1";

function $(id) {
  return document.getElementById(id);
}

export function loadSavedCustomSuites() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomSuites(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* quota ignore */
  }
}

export function initSuiteStudio({
  cannedSuites,
  generatorModels,
  defaultModel,
  isLive,
  fetchJSON,
  onSelectSuite,
}) {
  let customSuites = loadSavedCustomSuites();
  let activeId = cannedSuites[0]?.id || "support-triage";

  const dialog = $("useCaseDialog");
  const modelSelect = $("genModelSelect");
  const useCaseInput = $("genUseCase");
  const industryInput = $("genIndustry");
  const volumeInput = $("genVolume");
  const riskSelect = $("genRisk");
  const verifyCheck = $("genVerifyJev");
  const billPreview = $("genBillPreview");
  const genErr = $("genErr");
  const genBtn = $("genSubmitBtn");
  const genStatus = $("genStatusBanner");

  // Populate generator models
  modelSelect.innerHTML = (generatorModels || [])
    .map(
      (m) => `<option value="${escapeHtml(m.id)}" ${m.id === defaultModel ? "selected" : ""}>
        ${escapeHtml(m.label)} · ${escapeHtml(m.tier)} ($${m.input_per_mtok}/$${m.output_per_mtok} MTok)
      </option>`
    )
    .join("");

  const starterIdeas = [
    {
      label: "Legal NDA Redlining",
      industry: "LegalTech / Enterprise Procurement",
      useCase: "Triage incoming vendor NDAs and MSAs: classify clause types, score indemnification risk, detect non-compete traps, and box signature blocks on scanned PDFs.",
      volume: 8000,
      risk: "high",
    },
    {
      label: "Clinical Intake Triage",
      industry: "Digital Health / Telemedicine",
      useCase: "Route patient symptom intake messages to nurse triage, urgent care, or prescription refill, score red-flag urgency, and box dosage fields on pill bottle photos.",
      volume: 35000,
      risk: "high",
    },
    {
      label: "Gaming Chat & Anti-Cheat",
      industry: "Multiplayer Gaming Trust & Safety",
      useCase: "Screen live lobby chat for harassment, account-phishing scams, and griefing severity, auto-mute high-confidence abuse, and route borderline banter to moderators.",
      volume: 250000,
      risk: "medium",
    },
  ];

  const starterWrap = $("genStarterChips");
  starterWrap.innerHTML = starterIdeas
    .map((s, i) => `<button type="button" class="chip" data-idea="${i}">${escapeHtml(s.label)}</button>`)
    .join("");
  starterWrap.querySelectorAll("[data-idea]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idea = starterIdeas[Number(btn.dataset.idea)];
      useCaseInput.value = idea.useCase;
      industryInput.value = idea.industry;
      volumeInput.value = String(idea.volume);
      riskSelect.value = idea.risk;
      refreshEstimate();
    });
  });

  function allSuites() {
    return [...cannedSuites, ...customSuites];
  }

  function renderSwitcherBar() {
    const wrap = $("suiteChips");
    const suites = allSuites();
    wrap.innerHTML = suites
      .map(
        (s) => `<button type="button" class="suite-chip ${s.id === activeId ? "active" : ""} ${s.custom ? "custom" : ""}" data-suite="${escapeHtml(s.id)}">
          <span class="suite-chip-title">${s.custom ? "✨ " : ""}${escapeHtml(s.name)}</span>
          <span class="suite-chip-sub">${escapeHtml(s.badge || s.industry)}</span>
        </button>`
      )
      .join("");

    wrap.querySelectorAll("[data-suite]").forEach((b) => {
      b.addEventListener("click", () => {
        selectSuite(b.dataset.suite);
      });
    });

    const active = suites.find((s) => s.id === activeId) || suites[0];
    $("activeSuiteDesc").innerHTML = `
      <strong>${escapeHtml(active.name)}</strong> — ${escapeHtml(active.tagline)}
      ${
        active.custom
          ? `<button type="button" class="inline-link-btn" id="exportSuiteBtn">Export JSON</button>
             <button type="button" class="inline-link-btn danger" id="deleteSuiteBtn">Remove</button>`
          : ""
      }
    `;

    const exportBtn = $("exportSuiteBtn");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const blob = new Blob([JSON.stringify(active, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${active.id}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
    }
    const delBtn = $("deleteSuiteBtn");
    if (delBtn) {
      delBtn.addEventListener("click", () => {
        customSuites = customSuites.filter((s) => s.id !== active.id);
        saveCustomSuites(customSuites);
        selectSuite(cannedSuites[0].id);
      });
    }
  }

  function selectSuite(id) {
    const found = allSuites().find((s) => s.id === id) || cannedSuites[0];
    activeId = found.id;
    renderSwitcherBar();
    onSelectSuite(found);
  }

  let estTimer = null;
  async function refreshEstimate() {
    clearTimeout(estTimer);
    estTimer = setTimeout(async () => {
      try {
        const est = await fetchJSON("/api/suites/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            use_case: useCaseInput.value || "",
            model: modelSelect.value,
            verify_with_jev: verifyCheck.checked,
          }),
        });
        billPreview.innerHTML = `
          <div class="bill-head">
            <span>Transparent Pre-Flight Inference Bill Estimate</span>
            <strong class="gold">${fmtUsd(est.est_total_usd)} total</strong>
          </div>
          <div class="bill-grid">
            <div>
              <span class="mini-k">1. LLM Suite Synthesis (${escapeHtml(est.model)})</span>
              <strong>${fmtUsd(est.llm.est_usd)}</strong>
              <span class="muted-xs">~${est.llm.est_input_tokens.toLocaleString()} in + ~${est.llm.est_output_tokens.toLocaleString()} out</span>
            </div>
            <div>
              <span class="mini-k">2. Live Jev Verification (${est.jev.calls} calls)</span>
              <strong class="green">${est.jev.enabled ? fmtUsd(est.jev.est_usd) : "$0.00 (off)"}</strong>
              <span class="muted-xs">${
                est.jev.enabled
                  ? `~${est.jev.est_input_tokens.toLocaleString()} in · output FREE (${est.ratio_llm_to_jev}× cheaper than LLM!)`
                  : "Uses LLM-estimated probabilities"
              }</span>
            </div>
          </div>
          <p class="footnote" style="margin:0.45rem 0 0">${escapeHtml(est.note)}</p>
        `;
      } catch {
        /* ignore transient estimate error */
      }
    }, 120);
  }

  $("openStudioBtn").addEventListener("click", () => {
    genErr.hidden = true;
    genStatus.hidden = true;
    if (!isLive) {
      genStatus.hidden = false;
      genStatus.innerHTML =
        "<strong>Heads up:</strong> <code>OPENROUTER_API_KEY</code> is not set in <code>.env</code> yet. " +
        "You can inspect the pre-flight bill below; add your key to <code>.env</code> and restart to synthesize live custom suites.";
    }
    refreshEstimate();
    dialog.showModal();
  });

  $("closeStudioBtn").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  [useCaseInput, modelSelect, verifyCheck].forEach((el) => {
    el.addEventListener("input", refreshEstimate);
    el.addEventListener("change", refreshEstimate);
  });

  $("genForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    genErr.hidden = true;
    genStatus.hidden = true;
    const text = useCaseInput.value.trim();
    if (text.length < 6) {
      genErr.hidden = false;
      genErr.textContent = "Please describe your use case (at least a short sentence).";
      return;
    }
    genBtn.disabled = true;
    genBtn.textContent = verifyCheck.checked
      ? "Synthesizing suite + calibrating on live Jev 1.14…"
      : "Synthesizing custom learning suite…";
    try {
      const res = await fetchJSON("/api/suites/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          use_case: text,
          industry: industryInput.value.trim(),
          daily_volume: Number(volumeInput.value) || 20000,
          risk_level: riskSelect.value,
          model: modelSelect.value,
          verify_with_jev: verifyCheck.checked,
        }),
      });
      const suite = res.suite;
      suite.billing = res.billing;
      customSuites = [suite, ...customSuites.filter((s) => s.id !== suite.id)];
      saveCustomSuites(customSuites);

      const b = res.billing;
      genStatus.hidden = false;
      genStatus.innerHTML = `<strong>Suite synthesized in ${(b.latency_ms / 1000).toFixed(1)}s!</strong>
        Actual bill: LLM ${fmtUsd(b.llm_usd)} (${b.llm_input_tokens} in / ${b.llm_output_tokens} out)` +
        (b.jev_calls ? ` + Jev 1.14 ${fmtUsd(b.jev_usd)} (${b.jev_calls} live calls, output $0)` : "") +
        ` · Total <strong>${fmtUsd(b.total_usd)}</strong>. Propagated across every lesson tab!`;

      selectSuite(suite.id);
      setTimeout(() => dialog.close(), 950);
    } catch (err) {
      genErr.hidden = false;
      genErr.textContent = err.message;
    } finally {
      genBtn.disabled = false;
      genBtn.textContent = "Synthesize Suite (Uses OpenRouter Credits)";
    }
  });

  // Allow importing a previously exported JSON suite
  const importInput = $("importSuiteFile");
  if (importInput) {
    importInput.addEventListener("change", async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed?.id || !parsed?.primitives || !parsed?.playground) {
          throw new Error("Invalid suite JSON structure.");
        }
        parsed.custom = true;
        customSuites = [parsed, ...customSuites.filter((s) => s.id !== parsed.id)];
        saveCustomSuites(customSuites);
        selectSuite(parsed.id);
        dialog.close();
      } catch (err) {
        genErr.hidden = false;
        genErr.textContent = `Import failed: ${err.message}`;
      } finally {
        importInput.value = "";
      }
    });
  }

  selectSuite(activeId);
  return { selectSuite };
}
