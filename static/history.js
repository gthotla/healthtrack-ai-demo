(() => {
  "use strict";

  function displayName(symptom) {
    return symptom.replace(/_/g, " ");
  }
  function setText(node, text) {
    if (node) node.textContent = text;
  }
  async function requestJson(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: { Accept: "application/json", ...(options.headers || {}) },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.error?.message;
      const err = new Error(typeof message === "string" ? message : "The request could not be completed. Please try again.");
      err.status = response.status;
      err.payload = payload;
      throw err;
    }
    return payload;
  }

  const el = {
    historyCount: document.getElementById("history-count"),
    historyCountPage: document.getElementById("history-count-page"),
    historyListPage: document.getElementById("history-list-page"),
    historyEmpty: document.getElementById("history-empty"),
    clearHistoryPage: document.getElementById("clear-history-btn-page"),
    clearHistory: document.getElementById("clear-history-btn"),
  };

  let history = [];
  function loadHistory() {
    try {
      const stored = localStorage.getItem("healthtrack_query_history");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) history = parsed;
      }
    } catch (e) {}
  }
  function saveHistory() {
    try {
      localStorage.setItem("healthtrack_query_history", JSON.stringify(history));
    } catch (e) {}
  }

  function buildProbabilityRows(predictions) {
    const frag = document.createDocumentFragment();
    const list = document.createElement("div");
    list.className = "stitch-results-list";
    (predictions || []).slice(0, 3).forEach((pred, idx) => {
      const row = document.createElement("div");
      row.className = "stitch-result-row";
      const top = document.createElement("div");
      top.className = "stitch-result-top";
      const name = document.createElement("span");
      name.className = "stitch-result-name";
      name.textContent = pred.condition;
      const pct = document.createElement("span");
      pct.className = "stitch-result-pct";
      const score = Math.round(Number(pred.confidence) * 100);
      pct.textContent = (Number.isFinite(score) ? score : 0) + "%";
      top.append(name, pct);
      const track = document.createElement("div");
      track.className = "stitch-progress";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-valuenow", String(score));
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-label", pred.condition + " confidence " + score + "%");
      const fill = document.createElement("div");
      fill.className = "stitch-progress-fill" + (idx === 2 ? " low" : "");
      fill.style.width = score + "%";
      track.append(fill);
      row.append(top, track);
      list.append(row);
    });
    frag.append(list);
    return frag;
  }

  function renderHistory() {
    if (el.historyCount) setText(el.historyCount, String(history.length));
    if (el.historyCountPage) setText(el.historyCountPage, String(history.length));
    if (!el.historyListPage) return;
    el.historyListPage.replaceChildren();
    if (el.historyEmpty) el.historyEmpty.hidden = history.length !== 0;
    if (history.length === 0) return;
    history.forEach((entry, entryIdx) => {
      const card = document.createElement("div");
      card.className = "stitch-history-card";
      card.dataset.entryId = entry.id || String(entryIdx);
      const summary = document.createElement("button");
      summary.type = "button";
      summary.className = "stitch-history-summary";
      summary.setAttribute("aria-expanded", "false");
      summary.setAttribute("aria-controls", "history-details-" + entryIdx);
      const topRow = document.createElement("div");
      topRow.className = "stitch-history-summary-top";
      const metaWrap = document.createElement("div");
      metaWrap.className = "stitch-history-summary-meta";
      const chipsRow = document.createElement("div");
      chipsRow.className = "stitch-history-chips";
      (entry.symptoms || []).forEach((sym) => {
        const chip = document.createElement("span");
        chip.className = "stitch-history-chip";
        chip.textContent = displayName(sym);
        chipsRow.append(chip);
      });
      if (entry.saved) {
        const badge = document.createElement("span");
        badge.className = "stitch-history-saved";
        badge.textContent = "Saved";
        chipsRow.append(badge);
      }
      const meta = document.createElement("span");
      meta.className = "stitch-history-meta";
      const topCond = entry.topCondition || "";
      meta.textContent = (topCond ? topCond + " · " : "") + (entry.timestamp || "") + (entry.severity ? " · " + entry.severity : "");
      metaWrap.append(chipsRow, meta);
      const chev = document.createElement("span");
      chev.className = "stitch-history-chev";
      chev.setAttribute("aria-hidden", "true");
      chev.textContent = "∨";
      topRow.append(metaWrap, chev);
      summary.append(topRow);
      const details = document.createElement("div");
      details.id = "history-details-" + entryIdx;
      details.className = "stitch-history-details";
      details.hidden = true;
      const preds = Array.isArray(entry.predictions) && entry.predictions.length ? entry.predictions : null;
      if (preds) {
        details.append(buildProbabilityRows(preds));
      } else if (entry.saved && entry.id) {
        const loading = document.createElement("p");
        loading.className = "stitch-body-sm";
        loading.textContent = "Loading probabilities…";
        details.append(loading);
        requestJson("/api/results/" + encodeURIComponent(entry.id)).then((saved) => {
          entry.predictions = saved.predictions.slice(0, 3);
          saveHistory();
          details.replaceChildren();
          details.append(buildProbabilityRows(entry.predictions));
        }).catch(() => {
          loading.textContent = "Probabilities unavailable for this query.";
        });
      } else {
        const fallback = document.createElement("p");
        fallback.className = "stitch-body-sm";
        fallback.textContent = entry.topCondition ? entry.topCondition : "No probability data for this query.";
        details.append(fallback);
      }
      const actions = document.createElement("div");
      actions.className = "stitch-history-details-actions";
      const reloadBtn = document.createElement("a");
      reloadBtn.href = "/";
      reloadBtn.className = "stitch-btn-primary";
      reloadBtn.style.textDecoration = "none";
      reloadBtn.textContent = "Load in checker";
      reloadBtn.addEventListener("click", (e) => {
        e.preventDefault();
        try { localStorage.setItem("healthtrack_pending_query", JSON.stringify(entry)); } catch {}
        window.location.href = "/";
      });
      const toggleLabel = document.createElement("span");
      toggleLabel.className = "stitch-body-sm";
      toggleLabel.textContent = "Click header to collapse ▲";
      actions.append(toggleLabel, reloadBtn);
      details.append(actions);
      summary.addEventListener("click", () => {
        const isOpen = summary.getAttribute("aria-expanded") === "true";
        summary.setAttribute("aria-expanded", isOpen ? "false" : "true");
        card.classList.toggle("is-open", !isOpen);
        chev.textContent = !isOpen ? "∧" : "∨";
        details.hidden = isOpen;
        if (!isOpen) details.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      card.append(summary, details);
      el.historyListPage.append(card);
    });
  }

  if (el.clearHistoryPage) {
    el.clearHistoryPage.addEventListener("click", () => {
      history = [];
      saveHistory();
      renderHistory();
    });
  }
  if (el.clearHistory) {
    el.clearHistory.addEventListener("click", () => {
      history = [];
      saveHistory();
      renderHistory();
    });
  }

  loadHistory();
  renderHistory();
})();
