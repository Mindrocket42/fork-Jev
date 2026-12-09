/**
 * Inline SVG visual diagram builders for Jev interactive lessons.
 * Every diagram is pure vector SVG, accessible, crisp at any DPI, and reactive.
 */

import { escapeHtml, fmtPct, noulCertainty, noulLane } from "./math.js";

/** Mini preview SVG for Hero "Fan out" pillar card */
export function renderMiniFanoutSvg() {
  return `<svg class="mini-svg" viewBox="0 0 220 74" role="img" aria-label="One state fanning out into parallel questions">
    <rect x="6" y="23" width="52" height="28" rx="7" fill="#13203b" stroke="#4de2ff" stroke-width="1.3"/>
    <text x="32" y="40" text-anchor="middle" fill="#e9effc" font-size="9.5" font-weight="600">STATE ×1</text>
    <path d="M58 37 C86 37 88 13 116 13" fill="none" stroke="#e8c36a" stroke-width="1.8"/>
    <path d="M58 37 C86 37 88 37 116 37" fill="none" stroke="#4de2ff" stroke-width="1.8"/>
    <path d="M58 37 C86 37 88 61 116 61" fill="none" stroke="#3dd68c" stroke-width="1.8"/>
    <rect x="116" y="4" width="98" height="18" rx="5" fill="#1a2438" stroke="rgba(232,195,106,0.55)"/>
    <text x="165" y="16" text-anchor="middle" fill="#e8c36a" font-size="8.5" font-weight="600">Choice · consumed</text>
    <rect x="116" y="28" width="98" height="18" rx="5" fill="#122738" stroke="rgba(77,226,255,0.55)"/>
    <text x="165" y="40" text-anchor="middle" fill="#4de2ff" font-size="8.5" font-weight="600">Score · consumed</text>
    <rect x="116" y="52" width="98" height="18" rx="5" fill="#0f1c2e" stroke="rgba(149,166,199,0.35)" stroke-dasharray="3 2"/>
    <text x="165" y="64" text-anchor="middle" fill="#95a6c7" font-size="8.5">Speculative · ignored</text>
  </svg>`;
}

/** Mini preview SVG for Hero "Confidence gate" pillar card */
export function renderMiniGateSvg() {
  return `<svg class="mini-svg" viewBox="0 0 220 74" role="img" aria-label="Three confidence routing lanes: Human, Confirm, Act">
    <rect x="8" y="16" width="64" height="22" rx="5" fill="rgba(255,107,122,0.18)" stroke="#ff6b7a" stroke-width="1.2"/>
    <text x="40" y="30" text-anchor="middle" fill="#ff9ca6" font-size="8.5" font-weight="700">HUMAN &lt;.5</text>
    <rect x="78" y="16" width="64" height="22" rx="5" fill="rgba(240,180,41,0.16)" stroke="#f0b429" stroke-width="1.2"/>
    <text x="110" y="30" text-anchor="middle" fill="#f7cf6c" font-size="8.5" font-weight="700">CONFIRM</text>
    <rect x="148" y="16" width="64" height="22" rx="5" fill="rgba(61,214,140,0.18)" stroke="#3dd68c" stroke-width="1.2"/>
    <text x="180" y="30" text-anchor="middle" fill="#7be8b3" font-size="8.5" font-weight="700">ACT ≥.8</text>
    <line x1="12" y1="54" x2="208" y2="54" stroke="#243554" stroke-width="4" stroke-linecap="round"/>
    <circle cx="102" cy="54" r="6" fill="#f0b429" stroke="#060912" stroke-width="2"/>
    <text x="110" y="69" text-anchor="middle" fill="#95a6c7" font-size="8">Confidence = second axis in code</text>
  </svg>`;
}

/** Interactive Noul probability dial + |2p - 1| certainty band */
export function renderNoulDialSvg(p, yesAt = 0.7, noAt = 0.3) {
  const lane = noulLane(p, yesAt, noAt);
  const cert = noulCertainty(p);
  const x = (val) => 36 + val * 328;
  const px = x(p);
  const noX = x(noAt);
  const yesX = x(yesAt);
  const markerColor = lane === "yes" ? "#3dd68c" : lane === "no" ? "#4de2ff" : "#f0b429";

  // Build V-shaped |2p - 1| curve points
  const vPath = `M ${x(0)} 28 L ${x(0.5)} 90 L ${x(1)} 28`;
  const dotY = 90 - cert * 62;

  return `<svg class="viz-svg" viewBox="0 0 400 162" role="img" aria-label="Noul probability line and certainty V-curve">
    <defs>
      <linearGradient id="noulBarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#4de2ff" stop-opacity="0.35"/>
        <stop offset="${Math.round(noAt * 100)}%" stop-color="#4de2ff" stop-opacity="0.18"/>
        <stop offset="${Math.round(noAt * 100)}%" stop-color="#f0b429" stop-opacity="0.24"/>
        <stop offset="${Math.round(yesAt * 100)}%" stop-color="#f0b429" stop-opacity="0.24"/>
        <stop offset="${Math.round(yesAt * 100)}%" stop-color="#3dd68c" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#3dd68c" stop-opacity="0.45"/>
      </linearGradient>
    </defs>

    <!-- Upper plot: |2p - 1| Certainty V-curve -->
    <text x="36" y="16" fill="#95a6c7" font-size="10">Implied certainty |2p − 1| (note: 0.5 = 0 certainty, NOT medium intensity)</text>
    <rect x="36" y="24" width="328" height="70" rx="8" fill="#09101f" stroke="#1c2a45"/>
    <line x1="${x(0.5)}" y1="24" x2="${x(0.5)}" y2="94" stroke="#26385a" stroke-dasharray="3 3"/>
    <path d="${vPath}" fill="none" stroke="#9b8cff" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="${px}" y1="${dotY}" x2="${px}" y2="112" stroke="${markerColor}" stroke-width="1.4" stroke-dasharray="3 3"/>
    <circle cx="${px}" cy="${dotY}" r="5.5" fill="#9b8cff" stroke="#060912" stroke-width="2"/>
    <text x="${Math.min(340, Math.max(66, px))}" y="${Math.max(38, dotY - 9)}" text-anchor="middle" fill="#c7bfff" font-size="9.5" font-weight="700">|2p−1| = ${cert.toFixed(2)}</text>

    <!-- Lower track: Noul 0..1 threshold bands -->
    <rect x="36" y="108" width="328" height="24" rx="12" fill="url(#noulBarGrad)" stroke="#233658"/>
    <line x1="${noX}" y1="104" x2="${noX}" y2="136" stroke="#4de2ff" stroke-width="1.6"/>
    <line x1="${yesX}" y1="104" x2="${yesX}" y2="136" stroke="#3dd68c" stroke-width="1.6"/>

    <text x="${(36 + noX) / 2}" y="123" text-anchor="middle" fill="#7be8ff" font-size="9.5" font-weight="700">NO ≤ ${noAt.toFixed(2)}</text>
    <text x="${(noX + yesX) / 2}" y="123" text-anchor="middle" fill="#f7cf6c" font-size="9.5" font-weight="700">UNCERTAIN</text>
    <text x="${(yesX + 364) / 2}" y="123" text-anchor="middle" fill="#7be8b3" font-size="9.5" font-weight="700">YES ≥ ${yesAt.toFixed(2)}</text>

    <circle cx="${px}" cy="120" r="9" fill="${markerColor}" stroke="#060912" stroke-width="2.5"/>
    <text x="${px}" y="152" text-anchor="middle" fill="${markerColor}" font-size="11" font-weight="700">P(yes) = ${p.toFixed(2)}</text>
    <text x="36" y="152" fill="#6f83aa" font-size="9.5">0.00</text>
    <text x="364" y="152" text-anchor="end" fill="#6f83aa" font-size="9.5">1.00</text>
  </svg>`;
}

/** Interactive Jev 1.14 Box spatial canvas with live pixel coords & confidence padding */
export function renderBoxCanvasSvg(boxConfig, paddedBox, confidence, resolution) {
  const W = 440;
  const H = 260;
  const padX = 20;
  const padY = 22;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const toX = (f) => padX + f * innerW;
  const toY = (f) => padY + f * innerH;

  const raw = boxConfig.box;
  const rx = toX(raw.left);
  const ry = toY(raw.top);
  const rw = (raw.right - raw.left) * innerW;
  const rh = (raw.bottom - raw.top) * innerH;

  const px = toX(paddedBox.left);
  const py = toY(paddedBox.top);
  const pw = (paddedBox.right - paddedBox.left) * innerW;
  const ph = (paddedBox.bottom - paddedBox.top) * innerH;

  const elementsSvg = (boxConfig.elements || [])
    .map((el) => {
      const ex = toX(el.left);
      const ey = toY(el.top);
      const ew = Math.max(12, (el.right - el.left) * innerW);
      const eh = Math.max(12, (el.bottom - el.top) * innerH);
      const fill =
        el.tone === "target"
          ? "rgba(255, 107, 122, 0.2)"
          : el.tone === "card"
            ? "rgba(77, 226, 255, 0.08)"
            : "rgba(149, 166, 199, 0.09)";
      const stroke =
        el.tone === "target"
          ? "rgba(255, 107, 122, 0.65)"
          : el.tone === "card"
            ? "rgba(77, 226, 255, 0.25)"
            : "rgba(149, 166, 199, 0.25)";
      const textFill = el.tone === "target" ? "#ffb3bc" : "#95a6c7";
      return `<g>
        <rect x="${ex}" y="${ey}" width="${ew}" height="${eh}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>
        <text x="${ex + ew / 2}" y="${ey + eh / 2 + 3}" text-anchor="middle" fill="${textFill}" font-size="9.5" font-weight="${el.tone === "target" ? "700" : "500"}">${escapeHtml(el.label)}</text>
      </g>`;
    })
    .join("");

  const cropLeft = Math.round(paddedBox.left * resolution.w);
  const cropTop = Math.round(paddedBox.top * resolution.h);
  const cropRight = Math.round(paddedBox.right * resolution.w);
  const cropBottom = Math.round(paddedBox.bottom * resolution.h);

  return `<svg class="viz-svg box-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Normalized bounding box visualization">
    <defs>
      <pattern id="boxGrid" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(149,166,199,0.07)" stroke-width="1"/>
      </pattern>
    </defs>

    <!-- Image frame -->
    <rect x="${padX}" y="${padY}" width="${innerW}" height="${innerH}" rx="10" fill="#080f1d" stroke="#25385c" stroke-width="1.4"/>
    <rect x="${padX}" y="${padY}" width="${innerW}" height="${innerH}" rx="10" fill="url(#boxGrid)"/>

    <!-- Corner normalized coordinate tags -->
    <text x="${padX + 4}" y="${padY - 6}" fill="#6f83aa" font-size="9">(0.00, 0.00)</text>
    <text x="${padX + innerW - 4}" y="${padY - 6}" text-anchor="end" fill="#6f83aa" font-size="9">${escapeHtml(boxConfig.scene_title || "Image Asset")} · ${resolution.w}×${resolution.h}</text>
    <text x="${padX + innerW - 4}" y="${H - 6}" text-anchor="end" fill="#6f83aa" font-size="9">(1.00, 1.00)</text>

    <!-- Scene elements -->
    ${elementsSvg}

    <!-- Padded safety crop box (shown when confidence < min_confidence) -->
    ${
      paddedBox.padded
        ? `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="rgba(240,180,41,0.1)" stroke="#f0b429" stroke-width="2" stroke-dasharray="5 3"/>
           <text x="${px + 6}" y="${Math.max(padY + 12, py - 5)}" fill="#f7cf6c" font-size="9.5" font-weight="700">SAFE PADDED CROP (+${Math.round((boxConfig.pad_fraction || 0.05) * 100)}%)</text>`
        : ""
    }

    <!-- Raw Jev Box output -->
    <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="5" fill="rgba(232,195,106,0.12)" stroke="#e8c36a" stroke-width="2.2"/>
    <!-- Guide ticks to edges -->
    <line x1="${padX}" y1="${ry}" x2="${rx}" y2="${ry}" stroke="rgba(232,195,106,0.45)" stroke-dasharray="2 3"/>
    <line x1="${rx}" y1="${padY}" x2="${rx}" y2="${ry}" stroke="rgba(232,195,106,0.45)" stroke-dasharray="2 3"/>
    <text x="${rx + 4}" y="${ry + 12}" fill="#e8c36a" font-size="9" font-weight="700">L:${raw.left.toFixed(2)} T:${raw.top.toFixed(2)}</text>
    <text x="${rx + rw - 4}" y="${ry + rh - 5}" text-anchor="end" fill="#e8c36a" font-size="9" font-weight="700">R:${raw.right.toFixed(2)} B:${raw.bottom.toFixed(2)}</text>

    <!-- Footer live pixel crop coordinate badge -->
    <text x="${padX + 4}" y="${H - 6}" fill="${paddedBox.padded ? "#f7cf6c" : "#7be8b3"}" font-size="9.5" font-weight="600">
      Crop px: (${cropLeft}, ${cropTop}) → (${cropRight}, ${cropBottom}) · conf ${confidence.toFixed(2)}
    </text>
  </svg>`;
}

/** Visual Multi-Primitive Decision Circuit SVG for Playground tab */
export function renderPlaygroundCircuitSvg(answers, policy) {
  const dept = answers?.department || {};
  const frust = answers?.frustration || {};
  const urg = answers?.is_urgent || {};
  const laneColor =
    policy.lane === "act" ? "#3dd68c" : policy.lane === "confirm" ? "#f0b429" : "#ff6b7a";

  return `<svg class="viz-svg" viewBox="0 0 760 185" role="img" aria-label="State flowing in parallel through Choice, Score, and Noul into your policy code">
    <!-- State box -->
    <rect x="12" y="56" width="128" height="72" rx="12" fill="#101b33" stroke="#4de2ff" stroke-width="1.5"/>
    <text x="76" y="84" text-anchor="middle" fill="#4de2ff" font-size="10.5" font-weight="700">SHARED STATE</text>
    <text x="76" y="102" text-anchor="middle" fill="#95a6c7" font-size="9.5">Ingested 1× only</text>
    <text x="76" y="116" text-anchor="middle" fill="#6f83aa" font-size="8.5">Output tokens = $0</text>

    <!-- Fan-out curves -->
    <path d="M140 92 C175 92 175 34 218 34" fill="none" stroke="#e8c36a" stroke-width="2"/>
    <path d="M140 92 L218 92" fill="none" stroke="#4de2ff" stroke-width="2"/>
    <path d="M140 92 C175 92 175 150 218 150" fill="none" stroke="#3dd68c" stroke-width="2"/>
    <text x="178" y="16" text-anchor="middle" fill="#95a6c7" font-size="8.5" font-weight="600">1 PARALLEL CALL</text>

    <!-- Primitive nodes -->
    <rect x="218" y="12" width="194" height="44" rx="10" fill="#141e35" stroke="rgba(232,195,106,0.65)" stroke-width="1.4"/>
    <text x="230" y="30" fill="#e8c36a" font-size="9.5" font-weight="700">CHOICE · department</text>
    <text x="230" y="46" fill="#e9effc" font-size="10.5" font-weight="700">${escapeHtml(dept.choice || "—")} · conf ${Number(dept.confidence ?? 0).toFixed(2)}</text>

    <rect x="218" y="70" width="194" height="44" rx="10" fill="#102136" stroke="rgba(77,226,255,0.65)" stroke-width="1.4"/>
    <text x="230" y="88" fill="#4de2ff" font-size="9.5" font-weight="700">SCORE · severity/frustration</text>
    <text x="230" y="104" fill="#e9effc" font-size="10.5" font-weight="700">score ${Number(frust.score ?? 0).toFixed(2)} · conf ${Number(frust.confidence ?? 0).toFixed(2)}</text>

    <rect x="218" y="128" width="194" height="44" rx="10" fill="#0f232c" stroke="rgba(61,214,140,0.65)" stroke-width="1.4"/>
    <text x="230" y="146" fill="#3dd68c" font-size="9.5" font-weight="700">NOUL · is_urgent</text>
    <text x="230" y="162" fill="#e9effc" font-size="10.5" font-weight="700">P(yes) = ${Number(urg.noul ?? 0).toFixed(2)} (no conf field)</text>

    <!-- Merge curves into Code Policy -->
    <path d="M412 34 C448 34 450 92 484 92" fill="none" stroke="rgba(232,195,106,0.75)" stroke-width="1.8"/>
    <path d="M412 92 L484 92" fill="none" stroke="rgba(77,226,255,0.75)" stroke-width="1.8"/>
    <path d="M412 150 C448 150 450 92 484 92" fill="none" stroke="rgba(61,214,140,0.75)" stroke-width="1.8"/>

    <!-- Policy gate box -->
    <rect x="484" y="48" width="122" height="88" rx="12" fill="#121a30" stroke="#9b8cff" stroke-width="1.5"/>
    <text x="545" y="72" text-anchor="middle" fill="#c7bfff" font-size="10" font-weight="700">YOUR CODE</text>
    <text x="545" y="90" text-anchor="middle" fill="#95a6c7" font-size="9">act ≥ ${policy.thresholds.act_at.toFixed(2)}</text>
    <text x="545" y="104" text-anchor="middle" fill="#95a6c7" font-size="9">confirm ≥ ${policy.thresholds.confirm_at.toFixed(2)}</text>
    <text x="545" y="122" text-anchor="middle" fill="#3dd68c" font-size="8.5" font-weight="600">$0 to retune</text>

    <!-- Arrow to Final Lane -->
    <line x1="606" y1="92" x2="634" y2="92" stroke="${laneColor}" stroke-width="2.4"/>
    <polygon points="634,87 644,92 634,97" fill="${laneColor}"/>

    <!-- Outcome box -->
    <rect x="644" y="48" width="106" height="88" rx="12" fill="rgba(15,23,41,0.95)" stroke="${laneColor}" stroke-width="2"/>
    <text x="697" y="75" text-anchor="middle" fill="${laneColor}" font-size="12" font-weight="800">${escapeHtml(policy.lane.toUpperCase())}</text>
    <text x="697" y="96" text-anchor="middle" fill="#e9effc" font-size="9.5" font-weight="600">${escapeHtml(policy.priority)} prio</text>
    <text x="697" y="118" text-anchor="middle" fill="#95a6c7" font-size="8.5">${escapeHtml(policy.department)}</text>
  </svg>`;
}

/** Visual Token-Block Wall SVG for Cost Lab */
export function renderTokenWallSvg(econ) {
  const maxTokens = Math.max(econ.serialInputTokens, econ.batchedInputTokens, 1);
  const trackW = 470;
  const batchedStateW = Math.max(14, (econ.stateTokens / maxTokens) * trackW);
  const batchedQTotalW = Math.max(10, ((econ.questionTokens * econ.nQuestions) / maxTokens) * trackW);

  const visibleSerialHops = Math.min(econ.nQuestions, 10);
  const hopW = trackW / visibleSerialHops;
  const stateRatio = econ.stateTokens / (econ.stateTokens + econ.questionTokens);

  let serialBlocks = "";
  for (let i = 0; i < visibleSerialHops; i += 1) {
    const x = 152 + i * hopW;
    const sw = Math.max(3, hopW * stateRatio - 2);
    const qw = Math.max(2, hopW * (1 - stateRatio) - 1);
    serialBlocks += `<rect x="${x}" y="94" width="${sw}" height="28" rx="3" fill="rgba(255,107,122,0.42)" stroke="#ff6b7a" stroke-width="0.9"/>`;
    serialBlocks += `<rect x="${x + sw + 1}" y="94" width="${qw}" height="28" rx="2" fill="rgba(232,195,106,0.55)"/>`;
  }

  return `<svg class="viz-svg" viewBox="0 0 650 170" role="img" aria-label="Token billing comparison between one batched fan-out call and N serial calls">
    <!-- Row 1: Batched fan-out -->
    <text x="10" y="34" fill="#3dd68c" font-size="11" font-weight="700">1 Batched Fan-Out</text>
    <text x="10" y="49" fill="#95a6c7" font-size="9">${econ.batchedInputTokens.toLocaleString()} in · out FREE</text>

    <rect x="152" y="20" width="${batchedStateW}" height="28" rx="5" fill="rgba(77,226,255,0.35)" stroke="#4de2ff" stroke-width="1.3"/>
    <text x="${152 + batchedStateW / 2}" y="38" text-anchor="middle" fill="#e9effc" font-size="9" font-weight="700">${batchedStateW > 46 ? "STATE ×1" : "S"}</text>

    <rect x="${152 + batchedStateW + 3}" y="20" width="${batchedQTotalW}" height="28" rx="5" fill="rgba(232,195,106,0.38)" stroke="#e8c36a" stroke-width="1.3"/>
    <text x="${152 + batchedStateW + 3 + batchedQTotalW / 2}" y="38" text-anchor="middle" fill="#fff5d6" font-size="9" font-weight="700">${batchedQTotalW > 40 ? `Q1..Q${econ.nQuestions}` : `Q×${econ.nQuestions}`}</text>

    <rect x="${Math.min(570, 152 + batchedStateW + batchedQTotalW + 8)}" y="20" width="58" height="28" rx="5" fill="rgba(61,214,140,0.16)" stroke="#3dd68c" stroke-dasharray="3 2"/>
    <text x="${Math.min(570, 152 + batchedStateW + batchedQTotalW + 8) + 29}" y="38" text-anchor="middle" fill="#7be8b3" font-size="8.5" font-weight="700">OUT $0</text>

    <!-- Row 2: Serial Jev calls -->
    <text x="10" y="106" fill="#ff9ca6" font-size="11" font-weight="700">${econ.nQuestions} Serial Calls</text>
    <text x="10" y="121" fill="#95a6c7" font-size="9">${econ.serialInputTokens.toLocaleString()} in (state ×${econ.nQuestions})</text>
    ${serialBlocks}

    <!-- Legend -->
    <rect x="152" y="144" width="12" height="10" rx="2" fill="rgba(77,226,255,0.45)" stroke="#4de2ff"/>
    <text x="169" y="153" fill="#95a6c7" font-size="9.5">State paid once</text>
    <rect x="268" y="144" width="12" height="10" rx="2" fill="rgba(255,107,122,0.45)" stroke="#ff6b7a"/>
    <text x="285" y="153" fill="#95a6c7" font-size="9.5">Redundant state re-billed</text>
    <rect x="434" y="144" width="12" height="10" rx="2" fill="rgba(232,195,106,0.5)" stroke="#e8c36a"/>
    <text x="451" y="153" fill="#95a6c7" font-size="9.5">Question tokens</text>
    <text x="640" y="153" text-anchor="end" fill="#3dd68c" font-size="10.5" font-weight="700">${econ.cheaperVsSerial}× cheaper batched</text>
  </svg>`;
}

/** 2-Axis Confidence Gate Decision Plane SVG (X = Score 0..4, Y = Confidence 0..1) */
export function renderConfidencePlaneSvg(scoreVal, confVal, maxLevel = 4, confGate = 0.5, highCutoff = 2.5) {
  const W = 440;
  const H = 225;
  const x0 = 50;
  const y0 = 18;
  const plotW = 365;
  const plotH = 165;

  const toX = (s) => x0 + (Math.max(0, Math.min(maxLevel, s)) / maxLevel) * plotW;
  const toY = (c) => y0 + (1 - Math.max(0, Math.min(1, c))) * plotH;

  const gateY = toY(confGate);
  const highX = toX(highCutoff);
  const lowX = toX(maxLevel * 0.375);
  const px = toX(scoreVal);
  const py = toY(confVal);

  const isHuman = confVal < confGate;
  const dotColor = isHuman ? "#ff6b7a" : scoreVal >= highCutoff ? "#f0b429" : "#3dd68c";

  return `<svg class="viz-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Two-axis decision plane: Score versus Confidence">
    <!-- Low confidence band (Human triage regardless of score!) -->
    <rect x="${x0}" y="${gateY}" width="${plotW}" height="${y0 + plotH - gateY}" fill="rgba(255,107,122,0.16)" stroke="none"/>
    <text x="${x0 + plotW / 2}" y="${(gateY + y0 + plotH) / 2 + 4}" text-anchor="middle" fill="#ff9ca6" font-size="10.5" font-weight="700">HUMAN REVIEW ZONE (confidence &lt; ${confGate.toFixed(2)})</text>

    <!-- High confidence sub-zones -->
    <rect x="${x0}" y="${y0}" width="${lowX - x0}" height="${gateY - y0}" fill="rgba(77,226,255,0.10)"/>
    <text x="${(x0 + lowX) / 2}" y="${y0 + 18}" text-anchor="middle" fill="#7be8ff" font-size="9" font-weight="700">LOW · BACKLOG</text>

    <rect x="${lowX}" y="${y0}" width="${highX - lowX}" height="${gateY - y0}" fill="rgba(61,214,140,0.10)"/>
    <text x="${(lowX + highX) / 2}" y="${y0 + 18}" text-anchor="middle" fill="#7be8b3" font-size="9" font-weight="700">MID · AUTO-ROUTE</text>

    <rect x="${highX}" y="${y0}" width="${x0 + plotW - highX}" height="${gateY - y0}" fill="rgba(240,180,41,0.14)"/>
    <text x="${(highX + x0 + plotW) / 2}" y="${y0 + 18}" text-anchor="middle" fill="#f7cf6c" font-size="9" font-weight="700">HIGH · PAGE / ESCALATE</text>

    <!-- Axes & threshold lines -->
    <rect x="${x0}" y="${y0}" width="${plotW}" height="${plotH}" fill="none" stroke="#283d63" stroke-width="1.4"/>
    <line x1="${x0}" y1="${gateY}" x2="${x0 + plotW}" y2="${gateY}" stroke="#ff6b7a" stroke-width="1.8" stroke-dasharray="5 3"/>
    <line x1="${highX}" y1="${y0}" x2="${highX}" y2="${gateY}" stroke="#f0b429" stroke-width="1.3" stroke-dasharray="4 3"/>
    <line x1="${lowX}" y1="${y0}" x2="${lowX}" y2="${gateY}" stroke="#4de2ff" stroke-width="1.2" stroke-dasharray="4 3"/>

    <!-- Crosshairs to current point -->
    <line x1="${px}" y1="${y0}" x2="${px}" y2="${y0 + plotH}" stroke="rgba(233,239,252,0.22)" stroke-dasharray="2 3"/>
    <line x1="${x0}" y1="${py}" x2="${x0 + plotW}" y2="${py}" stroke="rgba(233,239,252,0.22)" stroke-dasharray="2 3"/>

    <!-- Live point -->
    <circle cx="${px}" cy="${py}" r="11" fill="${dotColor}" fill-opacity="0.24"/>
    <circle cx="${px}" cy="${py}" r="6" fill="${dotColor}" stroke="#060912" stroke-width="2"/>
    <text x="${Math.min(x0 + plotW - 46, Math.max(x0 + 46, px))}" y="${py > y0 + 26 ? py - 12 : py + 20}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700">
      (${scoreVal.toFixed(2)}, ${confVal.toFixed(2)})
    </text>

    <!-- Axis labels -->
    <text x="${x0 + plotW / 2}" y="${H - 8}" text-anchor="middle" fill="#95a6c7" font-size="10">Expected Score (0 → ${maxLevel}) — "WHAT"</text>
    <text x="14" y="${y0 + plotH / 2}" text-anchor="middle" fill="#95a6c7" font-size="10" transform="rotate(-90 14 ${y0 + plotH / 2})">Confidence — "WHETHER"</text>
    <text x="${x0 - 6}" y="${y0 + 6}" text-anchor="end" fill="#6f83aa" font-size="8.5">1.0</text>
    <text x="${x0 - 6}" y="${gateY + 3}" text-anchor="end" fill="#ff9ca6" font-size="8.5">${confGate.toFixed(1)}</text>
    <text x="${x0 - 6}" y="${y0 + plotH}" text-anchor="end" fill="#6f83aa" font-size="8.5">0.0</text>
  </svg>`;
}

/** Interactive 5-Stage Production Pipeline SVG for Scenarios tab */
export function renderPipelineSvg(stages, activeStep) {
  const count = Math.max(1, stages.length);
  const W = 760;
  const H = 132;
  const boxW = 128;
  const gap = (W - 24 - count * boxW) / Math.max(1, count - 1);

  const nodes = stages
    .map((st, idx) => {
      const x = 12 + idx * (boxW + gap);
      const isCurrent = idx === activeStep;
      const isDone = idx < activeStep;
      const ownerColor =
        st.owner.includes("Jev") ? "#e8c36a" : st.owner.includes("LLM") ? "#9b8cff" : "#4de2ff";
      const stroke = isCurrent ? ownerColor : isDone ? "#3dd68c" : "#243657";
      const fill = isCurrent ? "#16233d" : isDone ? "#0e2228" : "#0b1220";
      const connector =
        idx < count - 1
          ? `<line x1="${x + boxW}" y1="62" x2="${x + boxW + gap}" y2="62" stroke="${isDone ? "#3dd68c" : "#2b4066"}" stroke-width="${isDone ? "2.4" : "1.6"}"/>
             <polygon points="${x + boxW + gap - 6},58 ${x + boxW + gap},62 ${x + boxW + gap - 6},66" fill="${isDone ? "#3dd68c" : "#45608f"}"/>`
          : "";
      const shortName = st.name.length > 18 ? `${st.name.slice(0, 17)}…` : st.name;

      return `${connector}
        <g class="pipe-node" data-step="${idx}" style="cursor:pointer">
          <rect x="${x}" y="18" width="${boxW}" height="88" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="${isCurrent ? "2.4" : "1.3"}"/>
          <text x="${x + 10}" y="35" fill="${ownerColor}" font-size="8.5" font-weight="700">STEP ${st.step} · ${escapeHtml(st.owner.toUpperCase())}</text>
          <text x="${x + 10}" y="58" fill="#e9effc" font-size="10.5" font-weight="700">${escapeHtml(shortName)}</text>
          <text x="${x + 10}" y="79" fill="#95a6c7" font-size="9">${st.latency_ms} ms</text>
          <text x="${x + 10}" y="94" fill="${st.cost === "$0.000000" ? "#3dd68c" : "#e8c36a"}" font-size="9" font-weight="600">${escapeHtml(st.cost)}</text>
        </g>`;
    })
    .join("");

  return `<svg class="viz-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Five-stage interactive System One architecture pipeline">
    ${nodes}
  </svg>`;
}

/** Fan-Out Pattern Interactive Beam SVG */
export function renderFanoutPatternSvg(scenario) {
  const branches = scenario.branches || [];
  const rowH = 34;
  const H = Math.max(190, branches.length * rowH + 26);
  const midY = H / 2;

  const branchRows = branches
    .map((b, i) => {
      const y = 26 + i * rowH;
      const color = b.consumed
        ? b.type === "Choice"
          ? "#e8c36a"
          : b.type === "Score"
            ? "#4de2ff"
            : b.type === "Box"
              ? "#9b8cff"
              : "#3dd68c"
        : "#44587c";
      const opacity = b.consumed ? "1" : "0.45";
      return `<g opacity="${opacity}">
        <path d="M168 ${midY} C220 ${midY} 220 ${y} 266 ${y}" fill="none" stroke="${color}" stroke-width="${b.consumed ? "2.1" : "1.2"}" ${b.consumed ? "" : 'stroke-dasharray="4 3"'}/>
        <rect x="266" y="${y - 13}" width="290" height="26" rx="7" fill="${b.consumed ? "#13203b" : "#0b1220"}" stroke="${color}" stroke-width="${b.consumed ? "1.4" : "1"}"/>
        <text x="276" y="${y + 3}" fill="${color}" font-size="9" font-weight="700">${escapeHtml(b.type.toUpperCase())}</text>
        <text x="328" y="${y + 3}" fill="#e9effc" font-size="9.5" font-weight="600">${escapeHtml(b.id)}</text>
        <text x="546" y="${y + 3}" text-anchor="end" fill="${b.consumed ? "#e9effc" : "#7e90b3"}" font-size="9">${escapeHtml(b.result)}</text>
        <text x="566" y="${y + 3}" fill="${b.consumed ? "#3dd68c" : "#6f83aa"}" font-size="9" font-weight="${b.consumed ? "700" : "500"}">${b.consumed ? "● READ BY CODE" : "○ ignored ($0.000003)"}</text>
      </g>`;
    })
    .join("");

  return `<svg class="viz-svg" viewBox="0 0 700 ${H}" role="img" aria-label="Speculative fan-out diagram showing consumed versus ignored branches">
    <rect x="10" y="${midY - 38}" width="158" height="76" rx="12" fill="#101b33" stroke="#4de2ff" stroke-width="1.6"/>
    <text x="89" y="${midY - 12}" text-anchor="middle" fill="#4de2ff" font-size="10" font-weight="700">1 JEV REQUEST</text>
    <text x="89" y="${midY + 6}" text-anchor="middle" fill="#e9effc" font-size="9.5" font-weight="600">${branches.length} parallel questions</text>
    <text x="89" y="${midY + 22}" text-anchor="middle" fill="#95a6c7" font-size="8.5">Active: ${escapeHtml(scenario.active_branch)}</text>
    ${branchRows}
  </svg>`;
}

/** Visual Taxonomy SVG for Attachment 2 clarity: Primitives vs Patterns vs Agent Skills */
export function renderTaxonomySvg(selectedSkill = "jev") {
  const skillMap = {
    jev: { prims: ["noul", "choice", "score", "box"], pats: ["fanout", "companion", "composite"] },
    "jev-fanout": { prims: ["noul", "choice", "score", "box"], pats: ["fanout"] },
    "jev-guardrail": { prims: ["noul", "score"], pats: ["screen", "prob"] },
    "jev-route": { prims: ["choice", "score", "noul"], pats: ["conf", "prob"] },
  };
  const active = skillMap[selectedSkill] || skillMap.jev;

  const primDefs = [
    { id: "noul", label: "Noul", sub: "0..1 Yes/No", x: 24, color: "#3dd68c" },
    { id: "choice", label: "Choice", sub: "1 of N (≤255)", x: 196, color: "#e8c36a" },
    { id: "score", label: "Score", sub: "Ordered rubric", x: 368, color: "#4de2ff" },
    { id: "box", label: "Box (v1.14)", sub: "Image coords", x: 540, color: "#9b8cff" },
  ];

  const patDefs = [
    { id: "fanout", label: "Fan-Out", x: 24 },
    { id: "screen", label: "Noul Screen", x: 142 },
    { id: "companion", label: "Companion Noul", x: 260 },
    { id: "conf", label: "Confidence Gate", x: 378 },
    { id: "prob", label: "Risk Prob Gate", x: 496 },
    { id: "composite", label: "Composite Score", x: 614 },
  ];

  const primNodes = primDefs
    .map((p) => {
      const lit = active.prims.includes(p.id);
      return `<g opacity="${lit ? "1" : "0.32"}">
        <rect x="${p.x}" y="30" width="152" height="52" rx="10" fill="${lit ? "#14213b" : "#0b1220"}" stroke="${p.color}" stroke-width="${lit ? "2" : "1"}"/>
        <text x="${p.x + 76}" y="52" text-anchor="middle" fill="${p.color}" font-size="11.5" font-weight="700">${p.label}</text>
        <text x="${p.x + 76}" y="69" text-anchor="middle" fill="#b4c4e2" font-size="9.5">${p.sub}</text>
      </g>`;
    })
    .join("");

  const patNodes = patDefs
    .map((p) => {
      const lit = active.pats.includes(p.id);
      return `<g opacity="${lit ? "1" : "0.32"}">
        <rect x="${p.x}" y="122" width="108" height="36" rx="8" fill="${lit ? "#18233a" : "#0b1220"}" stroke="${lit ? "#e8c36a" : "#25385c"}" stroke-width="${lit ? "1.6" : "1"}"/>
        <text x="${p.x + 54}" y="144" text-anchor="middle" fill="${lit ? "#fff3cf" : "#7e90b3"}" font-size="9.2" font-weight="600">${p.label}</text>
      </g>`;
    })
    .join("");

  return `<svg class="viz-svg" viewBox="0 0 740 172" role="img" aria-label="Three-layer Jev mental model: 4 Typed Primitives, 6 Composition Patterns, and 4 Agent Skills">
    <text x="24" y="18" fill="#e8c36a" font-size="10" font-weight="700">LAYER 1 · THE 4 TYPED PRIMITIVES (WHAT JEV OUTPUTS — GREW FROM 3 → 4 IN JEV 1.14)</text>
    ${primNodes}
    <line x1="24" y1="98" x2="716" y2="98" stroke="#1e2e4d" stroke-dasharray="4 4"/>
    <text x="24" y="113" fill="#4de2ff" font-size="10" font-weight="700">LAYER 2 · 6 COMPOSITION PATTERNS (HOW YOUR CODE WIRES THEM — FAN-OUT LIVES HERE!)</text>
    ${patNodes}
  </svg>`;
}

/** Companion Noul side-by-side comparison bar helper */
export function renderProbBarsHtml(entries, tone = "") {
  return entries
    .map(({ label, prob }) => {
      const w = Math.max(0, Math.min(100, prob * 100));
      return `<div class="bar-line">
        <span class="bar-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
        <span class="bar-track"><span class="bar-fill ${tone}" style="width:${w}%"></span></span>
        <span class="bar-val">${fmtPct(prob)}</span>
      </div>`;
    })
    .join("");
}
