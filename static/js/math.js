/**
 * Exact TypeSafe System One math, confidence formulas, cost calculations,
 * box padding, and deterministic policy helpers.
 */

export const JEV_INPUT_PER_MTOK = 0.042;
export const LLM_INPUT_PER_MTOK = 2.0;
export const LLM_OUTPUT_PER_MTOK = 6.0;

export function clamp(n, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, Number(n) || 0));
}

export function fmtPct(n, digits = 1) {
  const factor = 10 ** digits;
  return `${Math.round(clamp(n, 0, 1) * 100 * factor) / factor}%`;
}

export function fmtUsd(n) {
  const v = Number(n) || 0;
  if (v === 0) return "$0.00";
  if (v < 0.0001) return `$${v.toFixed(6)}`;
  if (v < 0.01) return `$${v.toFixed(5)}`;
  if (v < 1) return `$${v.toFixed(4)}`;
  if (v < 1000) return `$${v.toFixed(2)}`;
  return `$${Math.round(v).toLocaleString("en-US")}`;
}

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Noul certainty distance from 0.5: |2p - 1| */
export function noulCertainty(p) {
  const v = clamp(p, 0, 1);
  return Math.round(Math.abs(2 * v - 1) * 1000) / 1000;
}

export function noulLane(p, yesAt = 0.7, noAt = 0.3) {
  if (p >= yesAt) return "yes";
  if (p <= noAt) return "no";
  return "review";
}

/** Exact TypeSafe Choice confidence: (p_max - 1/n) / (1 - 1/n) */
export function choiceConfidence(probs) {
  const arr = Array.isArray(probs) ? probs.map((x) => Math.max(0, Number(x) || 0)) : [];
  const n = arr.length;
  if (n <= 1) return n === 1 ? 1 : 0;
  const total = arr.reduce((a, b) => a + b, 0);
  const norm = total > 0 ? arr.map((x) => x / total) : arr.map(() => 1 / n);
  const pMax = Math.max(...norm);
  const uniform = 1 / n;
  const raw = (pMax - uniform) / (1 - uniform);
  return Math.round(clamp(raw, 0, 1) * 1000) / 1000;
}

/** Top-to-second probability ratio */
export function topToSecondRatio(probs) {
  const sorted = [...probs].map((x) => Math.max(0, Number(x) || 0)).sort((a, b) => b - a);
  if (sorted.length < 2) return Infinity;
  if (sorted[1] <= 0.0001) return 99.9;
  return Math.round((sorted[0] / sorted[1]) * 100) / 100;
}

/** Expected value of a Score distribution */
export function expectedScore(probs) {
  const arr = probs.map((x) => Math.max(0, Number(x) || 0));
  const total = arr.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  const val = arr.reduce((acc, p, i) => acc + (p / total) * i, 0);
  return Math.round(val * 100) / 100;
}

/** Exact TypeSafe Score confidence: distance-aware spread relative to uniform MAD */
export function scoreConfidence(probs) {
  const arr = probs.map((x) => Math.max(0, Number(x) || 0));
  const n = arr.length;
  if (n <= 1) return n === 1 ? 1 : 0;
  const total = arr.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  const norm = arr.map((p) => p / total);
  let peak = 0;
  for (let i = 1; i < n; i += 1) {
    if (norm[i] > norm[peak]) peak = i;
  }
  const spread = norm.reduce((acc, p, i) => acc + p * Math.abs(i - peak), 0);
  let evenSum = 0;
  for (let i = 0; i < n; i += 1) {
    evenSum += Math.abs(i - (n - 1) / 2);
  }
  const evenSpread = evenSum / n;
  if (evenSpread <= 0) return 1;
  return Math.round(clamp(1 - spread / evenSpread, 0, 1) * 1000) / 1000;
}

/** Adjust one slider inside a probability simplex while keeping total = 1.0 */
export function adjustSimplex(probs, changedIdx, newVal) {
  const v = clamp(newVal, 0, 1);
  const next = probs.map((x) => Math.max(0, Number(x) || 0));
  const remaining = Math.max(0, 1 - v);
  const otherSum = next.reduce((acc, p, i) => (i === changedIdx ? acc : acc + p), 0);
  const otherCount = next.length - 1;
  for (let i = 0; i < next.length; i += 1) {
    if (i === changedIdx) {
      next[i] = v;
    } else if (otherSum > 0.0001) {
      next[i] = (next[i] / otherSum) * remaining;
    } else {
      next[i] = otherCount > 0 ? remaining / otherCount : 0;
    }
  }
  return next.map((x) => Math.round(x * 1000) / 1000);
}

/** Pad Jev 1.14 Box edges when confidence drops below threshold */
export function padBoxEdges(box, confidence, minConfidence = 0.6, pad = 0.05) {
  let left = clamp(box.left, 0, 1);
  let top = clamp(box.top, 0, 1);
  let right = clamp(box.right, left, 1);
  let bottom = clamp(box.bottom, top, 1);
  const padded = confidence < minConfidence;
  if (padded) {
    left = clamp(left - pad, 0, 1);
    top = clamp(top - pad, 0, 1);
    right = clamp(right + pad, left, 1);
    bottom = clamp(bottom + pad, top, 1);
  }
  return {
    left: Math.round(left * 1000) / 1000,
    top: Math.round(top * 1000) / 1000,
    right: Math.round(right * 1000) / 1000,
    bottom: Math.round(bottom * 1000) / 1000,
    padded,
  };
}

/** Deterministic code policy mirroring jev_lab/policy.py for instant $0 re-scoring */
export function evaluateTicketPolicy(answers, thresholds = {}) {
  const actAt = thresholds.act_at ?? 0.8;
  const confirmAt = thresholds.confirm_at ?? 0.5;
  const urgentAt = thresholds.urgent_at ?? 0.7;
  const angryAt = thresholds.angry_at ?? 1.5;

  const dept = answers?.department || {};
  const frust = answers?.frustration || {};
  const urg = answers?.is_urgent || {};

  const choice = dept.choice || "unknown";
  const confidence = Number(dept.confidence ?? 0);
  const noul = Number(urg.noul ?? 0);
  const score = Number(frust.score ?? 0);

  let lane = "human";
  if (confidence >= actAt) lane = "act";
  else if (confidence >= confirmAt) lane = "confirm";

  const priority = noul >= urgentAt || score >= angryAt ? "high" : "normal";
  let action = `route_${choice}`;
  if (lane === "human") action = "escalate_to_human";
  else if (lane === "confirm") action = `confirm_then_route_${choice}`;

  return {
    action,
    lane,
    department: choice,
    priority,
    confidence: Math.round(confidence * 10000) / 10000,
    urgency_noul: Math.round(noul * 10000) / 10000,
    frustration_score: Math.round(score * 10000) / 10000,
    thresholds: { act_at: actAt, confirm_at: confirmAt, urgent_at: urgentAt, angry_at: angryAt },
  };
}

/** Local real-time fan-out & LLM stand-in cost model mirroring jev_lab/cost.py */
export function computeFanoutEconomics(stateTokens, questionTokens, nQuestions, dailyRequests = 10000) {
  const st = Math.max(1, Number(stateTokens) || 1);
  const qt = Math.max(1, Number(questionTokens) || 1);
  const nq = Math.max(1, Number(nQuestions) || 1);
  const dr = Math.max(1, Number(dailyRequests) || 1);

  const batchedInputTokens = st + qt * nq;
  const serialInputTokens = nq * (st + qt);

  const batchedUsd = (batchedInputTokens / 1_000_000) * JEV_INPUT_PER_MTOK;
  const serialUsd = (serialInputTokens / 1_000_000) * JEV_INPUT_PER_MTOK;

  const llmOutTokens = 80 * nq;
  const llmUsd =
    (serialInputTokens / 1_000_000) * LLM_INPUT_PER_MTOK +
    (llmOutTokens / 1_000_000) * LLM_OUTPUT_PER_MTOK;

  const cheaperVsSerial = batchedUsd > 0 ? serialUsd / batchedUsd : 1;
  const cheaperVsLlm = batchedUsd > 0 ? llmUsd / batchedUsd : 1;
  const savingsVsLlm = llmUsd > 0 ? (llmUsd - batchedUsd) / llmUsd : 0;

  return {
    stateTokens: st,
    questionTokens: qt,
    nQuestions: nq,
    dailyRequests: dr,
    batchedInputTokens,
    serialInputTokens,
    batchedUsd,
    serialUsd,
    llmUsd,
    cheaperVsSerial: Math.round(cheaperVsSerial * 100) / 100,
    cheaperVsLlm: Math.round(cheaperVsLlm * 10) / 10,
    savingsVsLlm,
    monthlyBatchedUsd: batchedUsd * dr * 30,
    monthlySerialUsd: serialUsd * dr * 30,
    monthlyLlmUsd: llmUsd * dr * 30,
    annualSavedVsLlm: (llmUsd - batchedUsd) * dr * 365,
  };
}
