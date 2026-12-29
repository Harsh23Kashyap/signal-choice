import {
  rational,
  add,
  divide,
  compare,
  text,
  number,
  policyStats,
  checkCertificate,
} from "./math.mjs";
const $ = (id) => document.getElementById(id);
const methodNames = {
  all: "Full mixture",
  two: "Best two actions",
  pure: "Best pure action",
  uniform: "Uniform mix",
};
const channelNames = {
  uninformative: "No class information",
  ordered: "Ordered noisy signal",
  reversed: "Reversed noisy signal",
  focused: "Class 1 focused signal",
  perfect_reveal: "Class revealed",
};
const batch = (i) => "Batch " + String.fromCharCode(65 + i);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const percent = (x) => (100 * number(x)).toFixed(1) + "%";
const key = "signal-choice-review-v1",
  cache = new Map();
let index,
  current,
  game,
  proof,
  stats,
  ticket = 0,
  page = 0,
  tablePage = 0,
  timer,
  stage = 1,
  motionOff = false,
  undo;
let verified = false, reviewNote = "", loadError = "", loadMessage = "Loading the fixed study…", indexTicket = 0, activeTab = "bench";
const reducedMotion = matchMedia("(prefers-reduced-motion:reduce)");
let state = { caseId: "0060", signal: 0, method: "all" },
  draft = null;
const pointer = document.createElement("div");
pointer.className = "choice-pointer";
pointer.setAttribute("aria-hidden", "true");
document.body.append(pointer);
let pointerTimer;
document.addEventListener("pointermove", (e) => {
  if (!matchMedia("(pointer:fine)").matches || e.pointerType === "touch")
    return;
  pointer.style.left = e.clientX + "px";
  pointer.style.top = e.clientY + "px";
  document.body.classList.add("pointer-active");
  clearTimeout(pointerTimer);
  pointerTimer = setTimeout(
    () => document.body.classList.remove("pointer-active"),
    1200,
  );
});
document.addEventListener("pointerleave", () =>
  document.body.classList.remove("pointer-active"),
);
function stop() {
  clearInterval(timer);
  timer = null;
  document.documentElement.classList.remove('story-playing');
  if ($("stop")) $("stop").disabled = true;
}
function syncHeader() {
  $("theme").textContent = "Dark view";
  $("theme").setAttribute("aria-pressed", document.documentElement.classList.contains("dark"));
  $("motion").textContent = "Reduce motion";
  $("motion").setAttribute("aria-pressed", motionOff || reducedMotion.matches);
  document.documentElement.classList.toggle("motion-disabled", motionOff || reducedMotion.matches);
}
function showIo() {
  $("load-status").textContent = loadMessage;
  $("load-error").hidden = !loadError;
  $("error-text").textContent = loadError;
  $("case-loading").hidden = verified || Boolean(loadError);
  document.querySelectorAll('[data-example],#search,#channel-filter,#outcome-filter,#clear-search,#previous,#next,#table-filter,#table-prev,#table-next').forEach(el => { el.disabled = !index; });
  if (index) {
    $("previous").disabled = page === 0;
    $("next").disabled = (page + 1) * 6 >= filtered().length;
    const filter = $("table-filter").value, count = index.cases.filter(row => filter === "all" || (filter === "gain" ? compare(row.primary_delta, 0) > 0 : compare(row.primary_delta, 0) === 0)).length;
    $("table-prev").disabled = tablePage === 0;
    $("table-next").disabled = (tablePage + 1) * 20 >= count;
  }
}
function ready(value) {
  verified = value;
  $("case-data").hidden = !value;
  $("export").disabled = !value;
  showIo();
}
function fail(error) {
  loadError = `Saved case unavailable: ${error.message} Previous results are hidden and cannot be exported.`;
  loadMessage = "Case not verified";
  ready(false);
}
const notice = (message) => {
  $("review-status").textContent = message;
};
const minimum = (xs) => xs.reduce((a, b) => (compare(a, b) <= 0 ? a : b));
async function readCase(row) {
  if (cache.has(row.id)) return cache.get(row.id);
  const response = await fetch(row.file, { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.arrayBuffer(),
    hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
  if (hash !== row.sha256) throw new Error("The case checksum did not match");
  const record = JSON.parse(new TextDecoder().decode(body));
  if (record.id !== row.id || ![2, 3].includes(record.signals?.length))
    throw new Error("Case dimensions do not match");
  for (const saved of record.signals) {
    checkCertificate(saved);
    for (const method of Object.keys(methodNames)) {
      const calculated = policyStats(saved, saved[method].p);
      if (compare(calculated.minimum, saved[method].retention) !== 0)
        throw new Error("Policy arithmetic did not match");
    }
  }
  if (cache.size >= 12) cache.delete(cache.keys().next().value);
  cache.set(row.id, record);
  return record;
}
function filtered() {
  const search = $("search").value.trim().toLowerCase(),
    channel = $("channel-filter").value,
    outcome = $("outcome-filter").value;
  return index.cases.filter(
    (r) =>
      (!channel || r.channel === channel) &&
      (!outcome ||
        (outcome === "gain"
          ? compare(r.primary_delta, 0) > 0
          : compare(r.primary_delta, 0) === 0)) &&
      (!search ||
        `${r.id} ${r.channel} ${channelNames[r.channel]} ${r.prior_indices.join(" ")}`
          .toLowerCase()
          .includes(search)),
  );
}
function browserList() {
  if (!index) return;
  const rows = filtered();
  page = Math.max(0, Math.min(page, Math.ceil(rows.length / 6) - 1));
  $("case-list").innerHTML =
    rows
      .slice(page * 6, page * 6 + 6)
      .map(
        (r) =>
          `<button data-case="${r.id}" aria-pressed="${r.id === state.caseId}"><strong>Case ${r.id}</strong> · ${channelNames[r.channel]}<br>${r.safe_utility === null ? "Three actions" : "Safe action " + r.safe_utility} · full ${r.retention.all}, best two ${r.retention.two}</button>`,
      )
      .join("") ||
    "<p>No cases match these filters. Clear filters to return to the full cohort.</p>";
  $("case-count").textContent =
    `${rows.length} cases · page ${rows.length ? page + 1 : 0} of ${Math.ceil(rows.length / 6)}`;
  $("previous").disabled = page === 0;
  $("next").disabled = (page + 1) * 6 >= rows.length;
}
async function selectCase(id, configuration) {
  stop();
  const row = index.cases.find((x) => x.id === id);
  if (!row) {
    fail(new Error("Unknown case"));
    return;
  }
  const own = ++ticket;
  state.caseId = id;
  loadError = "";
  loadMessage = "Verifying the saved case and exact policy bounds…";
  ready(false);
  try {
    const record = await readCase(row);
    if (own !== ticket) return;
    current = record;
    state.caseId = id;
    state.signal = configuration?.signal ?? 0;
    state.method = configuration?.method ?? "all";
    draft = null;
    if (
      !Number.isInteger(state.signal) ||
      state.signal < 0 ||
      state.signal >= current.signals.length ||
      !methodNames[state.method]
    )
      throw new Error("Invalid review configuration");
    $("signal").innerHTML = current.signals
      .map((_, i) => `<option value="${i}">Signal ${i + 1}</option>`)
      .join("");
    $("signal").value = state.signal;
    if (configuration?.draft) {
      validateDraft(configuration.draft);
      draft = configuration.draft.slice();
    }
    ready(true);
    loadMessage = "Saved case verified. Fractions and certificate equality are checked exactly in the browser.";
    showIo();
    $("case-summary").textContent = `Browse 840 fixed cases · selected ${id}`;
    browserList();
    render();
    document
      .querySelectorAll("[data-example]")
      .forEach((x) =>
        x.classList.toggle(
          "selected",
          index.examples[x.dataset.example] === id,
        ),
      );
    const url = new URL(location.href);
    url.searchParams.set("case", id);
    history.replaceState(null, "", url);
    return true;
  } catch (error) {
    if (own === ticket) fail(error);
    return false;
  }
}
function actionName(a) {
  return a === 3 ? "Safe" : "Action " + (a + 1);
}
function diagram(p) {
  const values = p.map(number);
  let content;
  if (values.length === 3) {
    const vertices = [
        [210, 40],
        [45, 260],
        [375, 260],
      ],
      point = [0, 1].map((k) =>
        vertices.reduce((n, v, i) => n + v[k] * values[i], 0),
      );
    const grid = [];
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3,
          c = (a + 2) % 3;
        const v = vertices[a],
          w = vertices[b],
          z = vertices[c];
        grid.push(
          `<line x1="${v[0] * (1 - t) + w[0] * t}" y1="${v[1] * (1 - t) + w[1] * t}" x2="${v[0] * (1 - t) + z[0] * t}" y2="${v[1] * (1 - t) + z[1] * t}" class="grid" stroke-width=".6"/>`,
        );
      }
    }
    content =
      grid.join("") +
      '<path d="M210 40L45 260L375 260Z" class="edge" stroke-width="1.5"/>' +
      vertices
        .map(
          (v, i) =>
            `<circle cx="${v[0]}" cy="${v[1]}" r="5" fill="currentColor"/><text x="${v[0]}" y="${i === 0 ? 22 : 290}" text-anchor="middle" font-size="17">Action ${i + 1}</text>`,
        )
        .join("") +
      `<circle cx="${point[0]}" cy="${point[1]}" r="13" fill="none" class="point" stroke="currentColor" stroke-width="1"/><circle cx="${point[0]}" cy="${point[1]}" r="6" class="point"/>`;
    $("policy-caption").textContent =
      "All three probabilities locate the policy in this simplex. The exact fractions are below.";
  } else {
    content = values
      .map((v, a) => {
        const x = 45 + a * 90;
        return `<g><line x1="${x}" y1="60" x2="${x}" y2="260" class="grid"/><rect x="${x - 18}" y="${260 - v * 200}" width="36" height="${v * 200}" rx="3" class="point"/><text x="${x}" y="${Math.max(40, 245 - v * 200)}" text-anchor="middle" font-size="16">${percent(p[a])}</text><text x="${x}" y="295" text-anchor="middle" font-size="16">${a === 3 ? "Safe" : "Action " + (a + 1)}</text></g>`;
      })
      .join("");
    $("policy-caption").textContent =
      "Four-action menu: all four allocation weights are shown. A triangle would omit the safe action.";
  }
  $("simplex").innerHTML =
    `<title id="simplex-title">${methodNames[state.method]} action probabilities</title><desc id="simplex-desc">${p.map((x, a) => actionName(a) + " " + x).join(", ")}</desc>` +
    content;
}
function posterior() {
  $("posterior-bars").innerHTML = game.posteriors
    .map(
      (row, g) =>
        `<div class="posterior-group"><strong>${batch(g)}</strong><div class="stack" role="img" aria-label="${batch(g)} class probabilities ${row.join(", ")}">${row.map((x) => `<span style="width:${100 * number(x)}%"></span>`).join("")}</div><div class="posterior-values">${row.map((x, c) => `<span>Class ${c + 1}: ${x}</span>`).join("")}</div></div>`,
    )
    .join("");
  $("bayes-table").innerHTML =
    "<table><caption>Exact Bayes inputs for signal " +
    (state.signal + 1) +
    " · shared signal likelihoods by class: " + index.channels.find(c=>c.id===current.channel).class_rows.map(row=>row[state.signal]).join(', ') +
    "</caption><thead><tr><th>Batch</th><th>Prior</th><th>Signal mass</th><th>Posterior</th></tr></thead><tbody>" +
    game.posteriors
      .map(
        (r, g) =>
          `<tr><td>${batch(g)}</td><td>${current.priors[g].join(", ")}</td><td>${game.signal_masses[g]}</td><td>${r.join(", ")}</td></tr>`,
      )
      .join("") +
    "</tbody></table>";
}
function render() {
  if (!current || !verified) return;
  $("signal").innerHTML = current.signals.map((_, i) => `<option value="${i}">Signal ${i + 1}</option>`).join("");
  $("signal").value = state.signal;
  $("case-summary").textContent = `Browse 840 fixed cases · selected ${state.caseId}`;
  document.querySelectorAll("[data-example]").forEach(button => button.classList.toggle("selected", index.examples[button.dataset.example] === state.caseId));
  game = current.signals[state.signal];
  proof = checkCertificate(game);
  stats = policyStats(game, game[state.method].p);
  $("policy-buttons").innerHTML = Object.entries(methodNames)
    .map(
      ([method, name]) =>
        `<button data-method="${method}" aria-pressed="${state.method === method}">${name}</button>`,
    )
    .join("");
  $("case-label").textContent = `Case ${current.id} · authored finite context`;
  $("case-title").textContent = channelNames[current.channel];
  $("case-description").textContent =
    `${current.safe_utility === null ? "Three identity actions." : "Three identity actions plus a safe action worth " + current.safe_utility + "."} Across all signals: full mixture ${current.retention.all}, best two ${current.retention.two}.`;
  posterior();
  diagram(stats.p);
  $("policy-probabilities").innerHTML =
    '<div class="policy-vector">' +
    stats.p
      .map((x, a) => `<span>${actionName(a)}: <strong>${x}</strong></span>`)
      .join("") +
    "</div>";
  $("retention-value").textContent = percent(stats.minimum);
  $("retention-fraction").textContent =
    `Exact retained share: ${stats.minimum} · selected signal`;
  $("retention-bars").innerHTML = stats.by_group
    .map(
      (x, g) =>
        `<div class="utility-row ${stats.limiting_groups.includes(g) ? "limiting" : ""}"><div><span>${batch(g)}${stats.limiting_groups.includes(g) ? " · limiting" : ""}</span><strong>${x}</strong></div><div class="utility-track"><span style="width:${100 * number(x)}%"></span></div></div>`,
    )
    .join("");
  $("deviation").textContent =
    compare(stats.minimum, 0) === 0
      ? "Zero retention: the multiplicative deviation factor is unbounded."
      : `Worst deviation factor: ${text(divide(1, stats.minimum))}. Group-aware best-response upper control: 1.`;
  $("comparison-note").textContent =
    compare(current.retention.all, current.retention.uniform) === 0
      ? "Uniform mixing also attains the full-mixture case value. Keep that simpler control in view."
      : `Across all signals, uniform mixing retains ${current.retention.uniform}; the best pure policy retains ${current.retention.pure}.`;
  $("certificate-equality").textContent = `${proof.attained} = ${proof.upper}`;
  $("proof-values").textContent =
    `Full-mixture probabilities p: ${game.all.p.join(", ")}\nDual group weights λ: ${proof.weights.join(", ")}\nWeighted action utilities λᵀR: ${proof.weighted_actions.join(", ")}\nEvery weighted action ≤ ${proof.upper}\nFull mixture’s worst-group retention = ${proof.attained}\n\nExact two-action subset upper bounds:\n` +
    game.certificate.two_action_duals
      .map(
        (p) =>
          `${p.subset.map(actionName).join(" + ")}: ${p.upper}; group weights (${p.weights.join(", ")})`,
      )
      .join("\n");
  draftControls();
  draftResult();
  highlight(stage);
}
function validateDraft(weights) {
  if (
    !Array.isArray(weights) ||
    weights.length !== current.utility[0].length ||
    weights.some((x) => !Number.isInteger(x) || x < 0 || x > 1000000)
  )
    throw new Error("Draft weights must be integers from 0 to 1,000,000.");
}
function copyWeights() {
  const fractions = game[state.method].p.map(rational),
    gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let common = 1n;
  for (const [, d] of fractions) common = (common / gcd(common, d)) * d;
  let weights = fractions.map(([n, d]) => n * (common / d));
  let factor = weights.reduce((a, b) => gcd(a, b), 0n);
  weights = weights.map((x) => Number(x / (factor || 1n)));
  validateDraft(weights);
  return weights;
}
function draftControls() {
  const values = draft || copyWeights(),
    max = Math.max(100, ...values);
  $("draft-controls").innerHTML = values
    .map(
      (value, a) =>
        `<div class="draft-action"><label for="weight-${a}">${actionName(a)} weight</label><input id="weight-${a}" data-weight="${a}" type="number" min="0" max="1000000" step="1" value="${value}"><input data-slider="${a}" type="range" min="0" max="${max}" step="1" value="${value}" aria-label="${actionName(a)} draft weight"></div>`,
    )
    .join("");
}
function draftResult() {
  $("export").disabled = false;
  if (!draft) {
    $("draft-result").textContent =
      "No draft applied. Export includes the selected saved policy and its original certificate.";
    return;
  }
  try {
    validateDraft(draft);
    const total = draft.reduce((a, b) => a + b, 0);
    if (total === 0)
      throw new Error("At least one action weight must be positive.");
    const p = draft.map((x) => text(divide(x, total))),
      calculated = policyStats(game, p),
      caseValue = minimum(
        current.signals.map((g, i) =>
          i === state.signal ? calculated.minimum : g[state.method].retention,
        ),
      );
    $("draft-result").textContent =
      `Derived draft probabilities (${p.join(", ")}). Selected-signal retention ${calculated.minimum}; whole-case retention ${caseValue} with other signals unchanged. No new optimizer run; the original full-mixture dual bound remains ${proof.upper}.`;
  } catch (error) {
    $("draft-result").textContent =
      error.message +
      " Export is blocked until the draft is valid or discarded.";
    $("export").disabled = true;
  }
}
function highlight(next) {
  stage = next;
  document
    .querySelectorAll("[data-stage]")
    .forEach((el) =>
      el.classList.toggle("active", Number(el.dataset.stage) === stage),
    );
  for (const [i, selector] of [
    ".posterior",
    ".policy",
    ".utility",
    ".certificate",
  ].entries())
    document
      .querySelector(selector)
      ?.classList.toggle("spotlight", i + 1 === stage);
  $("story-status").textContent = [
    "Compare each batch’s posterior after the shared conditional signal rule.",
    "One action distribution is shared across batches. Compare all four saved policy controls.",
    "The smallest retained utility limits the guarantee; population averages are not the objective.",
    "The full-mixture primal value meets the exact dual upper bound for this signal and menu.",
  ][stage - 1];
}
function tab(name) {
  activeTab = name;
  stop();
  document
    .querySelectorAll(".workspace")
    .forEach((el) => (el.hidden = el.id !== name));
  document.querySelectorAll("[data-tab]").forEach((el) => {
    if (el.dataset.tab === name) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}
function table() {
  if (!index) return;
  const filter = $("table-filter").value,
    rows = index.cases.filter(
      (c) =>
        filter === "all" ||
        (filter === "gain"
          ? compare(c.primary_delta, 0) > 0
          : compare(c.primary_delta, 0) === 0),
    );
  tablePage = Math.max(0, Math.min(tablePage, Math.ceil(rows.length / 20) - 1));
  $("result-rows").innerHTML = rows
    .slice(tablePage * 20, tablePage * 20 + 20)
    .map(
      (c) =>
        `<tr><td>${c.id}</td><td>${channelNames[c.channel]}</td><td>${c.safe_utility ?? "None"}</td><td>${c.retention.all}</td><td>${c.retention.two}</td><td>${c.retention.uniform}</td><td><button data-case="${c.id}" aria-label="Open case ${c.id}">Inspect</button></td></tr>`,
    )
    .join("");
  $("table-count").textContent =
    `${rows.length} cases · page ${tablePage + 1} of ${Math.ceil(rows.length / 20)}`;
  $("table-prev").disabled = tablePage === 0;
  $("table-next").disabled = (tablePage + 1) * 20 >= rows.length;
}
function scatter() {
  if (!index) return;
  const phone = matchMedia("(max-width:650px)").matches,
    w = phone ? 450 : 800,
    span = w - 110;
  const dots = index.cases
    .map(
      (c) =>
        `<circle cx="${65 + number(c.retention.two) * span}" cy="${310 - number(c.retention.all) * 260}" r="${compare(c.primary_delta, 0) > 0 ? 4 : 2.4}" fill="${compare(c.primary_delta, 0) > 0 ? "#8b4050" : "#4c657b"}" opacity=".32"/>`,
    )
    .join("");
  $("scatter").setAttribute("viewBox", `0 0 ${w} 390`);
  $("scatter").innerHTML =
    "<title>All 840 finite cases, full versus exact best-two policy</title>" +
    [0, 0.25, 0.5, 0.75, 1]
      .map(
        (x) =>
          `<g><line x1="65" y1="${310 - x * 260}" x2="${65 + span}" y2="${310 - x * 260}" class="grid"/><text x="50" y="${315 - x * 260}" text-anchor="end" font-size="16">${x}</text><text x="${65 + x * span}" y="337" text-anchor="middle" font-size="16">${x}</text></g>`,
      )
      .join("") +
    `<line x1="65" y1="310" x2="${65 + span}" y2="50" class="edge" stroke-dasharray="5 5"/>${dots}<text x="${w / 2}" y="375" text-anchor="middle" font-size="17">Best two-action retention</text><text x="65" y="26" font-size="17">Full-mixture retention</text>`;
}
function configuration() {
  return { ...state, draft: draft?.slice() || null, note: reviewNote };
}
async function applyConfiguration(saved) {
  if (
    !saved ||
    !index.cases.some((r) => r.id === saved.caseId) ||
    !methodNames[saved.method] ||
    !Number.isInteger(saved.signal) ||
    typeof saved.note !== "string"
  )
    throw new Error("Saved review format is invalid.");
  reviewNote = saved.note.slice(0, 4000);
  $("note").value = reviewNote;
  tab("bench");
  if (!(await selectCase(saved.caseId, saved)))
    throw new Error("Saved case could not be restored; see the data error.");
}
function exportReview() {
  if (!verified || $("case-data").hidden || $("export").disabled) return;
  let derived = null;
  if (draft) {
    const total = draft.reduce((a, b) => a + b, 0);
    if (total <= 0) return;
    derived = policyStats(
      game,
      draft.map((x) => text(divide(x, total))),
    );
  }
  const row = index.cases.find((x) => x.id === current.id),
    record = {
      configuration: configuration(),
      case: current,
      selected_signal: state.signal,
      selected_saved_policy: stats,
      original_full_mixture_certificate: proof,
      draft_calculation: derived,
      scope: index.scope,
      source: "https://arxiv.org/abs/1711.11066v2",
      case_sha256: row.sha256,
    };
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(record, null, 2) + "\n"], {
        type: "application/json",
      }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = "signal-choice-review.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notice(
    "Exported the exact case, original certificate, selected policy and separately labelled draft.",
  );
}
document.addEventListener("click", (event) => {
  const b = event.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    tab(b.dataset.tab);
    return;
  }
  if (b.dataset.example) {
    tab("bench");
    if (index) selectCase(index.examples[b.dataset.example]);
    return;
  }
  if (b.dataset.case) {
    tab("bench");
    selectCase(b.dataset.case);
    return;
  }
  if (b.dataset.method) {
    state.method = b.dataset.method;
    draft = null;
    stop();
    render();
    return;
  }
  switch (b.id) {
    case "retry":
      index ? selectCase(state.caseId) : boot();
      break;
    case "previous":
      page--;
      browserList();
      break;
    case "next":
      page++;
      browserList();
      break;
    case "clear-search":
      $("search").value = "";
      $("channel-filter").value = "";
      $("outcome-filter").value = "";
      page = 0;
      browserList();
      break;
    case "table-prev":
      tablePage--;
      table();
      break;
    case "table-next":
      tablePage++;
      table();
      break;
    case "theme": {
      document.documentElement.classList.toggle("dark");
      syncHeader();
      break;
    }
    case "motion":
      motionOff = !motionOff;
      syncHeader();
      if (motionOff || reducedMotion.matches) stop();
      break;
    case "step":
      stop();
      highlight((stage % 4) + 1);
      break;
    case "play":
      stop();
      const instrumentBox=document.querySelector('.instrument').getBoundingClientRect();
      if (motionOff || reducedMotion.matches || instrumentBox.bottom<=0 || instrumentBox.top>=innerHeight) {
        highlight((stage % 4) + 1);
        break;
      }
      highlight(1);
      document.documentElement.classList.add('story-playing');
      $("stop").disabled = false;
      timer = setInterval(() => {
        if (stage >= 4) {
          stop();
          return;
        }
        highlight(stage + 1);
        if (stage === 4) stop();
      }, 1100);
      break;
    case "stop":
      stop();
      break;
    case "show-proof":
      $("proof-details").open = !$("proof-details").open;
      break;
    case "copy-policy":
      draft = copyWeights();
      draftControls();
      draftResult();
      break;
    case "discard-draft":
      draft = null;
      draftControls();
      draftResult();
      break;
    case "save":
      if ($("export").disabled) {
        notice("Fix or discard the draft before saving.");
        break;
      }
      try {
        localStorage.setItem(key, JSON.stringify(configuration()));
        notice("Review saved in this browser.");
      } catch {
        notice("Local storage is unavailable; use export.");
      }
      break;
    case "restore":
      try {
        const raw = localStorage.getItem(key);
        if (!raw) {
          notice("No saved review in this browser.");
          break;
        }
        undo = configuration();
        applyConfiguration(JSON.parse(raw))
          .then(() => notice("Saved review restored."))
          .catch((e) => notice(e.message));
      } catch (e) {
        notice(e.message);
      }
      break;
    case "undo":
      if (undo) {
        const saved = undo;
        undo = configuration();
        applyConfiguration(saved)
          .then(() => notice("Previous review restored."))
          .catch((e) => notice(e.message));
      } else notice("Nothing to undo.");
      break;
    case "clear-saved":
      try {
        localStorage.removeItem(key);
        notice("Saved review cleared; the current case is unchanged.");
      } catch {
        notice("Local storage is unavailable.");
      }
      break;
    case "export":
      exportReview();
      break;
  }
});
document.addEventListener("change", (event) => {
  const id = event.target.id;
  if (id === "signal") {
    stop();
    state.signal = Number(event.target.value);
    draft = null;
    render();
  }
  if (["channel-filter", "outcome-filter"].includes(id)) {
    page = 0;
    browserList();
  }
  if (id === "table-filter") {
    tablePage = 0;
    table();
  }
});
document.addEventListener("input", (event) => {
  const el = event.target;
  if (el.id === "note") reviewNote = el.value;
  if (el.id === "search") {
    page = 0;
    browserList();
    return;
  }
  const a = el.dataset.weight ?? el.dataset.slider;
  if (a === undefined) return;
  const values = draft || copyWeights(),
    value = Number(el.value);
  draft = values.slice();
  draft[Number(a)] = el.value === "" ? NaN : value;
  const other = el.hasAttribute("data-weight")
    ? document.querySelector(`[data-slider="${a}"]`)
    : $(`weight-${a}`);
  if (other) other.value = el.value;
  draftResult();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
const instrumentObserver = new IntersectionObserver((entries) => {
  if (!entries[0].isIntersecting) stop();
});
function observeInstrument() {
  instrumentObserver.disconnect();
  instrumentObserver.observe(document.querySelector('.instrument'));
}
observeInstrument();
window.addEventListener("resize", () => {
  if (current) diagram(stats.p);
  if (index) scatter();
});
new MutationObserver(() => {
  stop();
  ready(verified);
  syncHeader();
  tab(activeTab);
  $("note").value = reviewNote;
  if (index) {
    browserList();
    table();
    scatter();
  }
  if (current && verified) render();
  observeInstrument();
}).observe($("ui-content"), { childList: true });
async function boot() {
  const own = ++indexTicket;
  loadError = "";
  loadMessage = "Loading the fixed study…";
  ready(false);
  try {
    const response = await fetch("index.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const record = await response.json();
    if (own !== indexTicket) return;
    if (record.cases?.length !== 840 || !record.examples || !record.cases.every(row => typeof row.id === "string" && typeof row.file === "string" && typeof row.sha256 === "string")) throw new Error("Incomplete fixed cohort");
    index = record;
    showIo();
    browserList();
    table();
    scatter();
    const id = new URL(location.href).searchParams.get("case");
    await selectCase(index.cases.some((x) => x.id === id) ? id : "0060");
  } catch (error) {
    if (own === indexTicket) fail(error);
  }
}
reducedMotion.addEventListener("change", () => { syncHeader(); if (reducedMotion.matches) stop(); });
document.addEventListener("focusin", stop);
$("edit-btn").addEventListener("click", stop);
syncHeader();
boot();
