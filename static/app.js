(() => {
  "use strict";

  // ——— State ———
  const state = {
    knownSymptoms: [],
    knownSet: new Set(),
    selected: new Set(),
    severity: "Moderate",
    predictions: null,
    currentQueryId: null,
    history: [],
  };

  // ——— Suggestions state ———
  let suggestionMatches = [];
  let activeIndex = -1;

  // ——— Elements ———
  const el = {
    form: document.getElementById("symptom-form"),
    input: document.getElementById("symptom-input"),
    addBtn: document.getElementById("add-symptom-btn"),
    suggestions: document.getElementById("symptom-suggestions"),
    validationError: document.getElementById("validation-error"),
    symptomError: document.getElementById("symptom-error"),
    selectedWrap: document.getElementById("selected-symptoms"),
    count: document.getElementById("symptom-count"),
    clearAll: document.getElementById("clear-all-btn"),
    quickWrap: document.getElementById("quick-symptoms"),
    severityGroup: document.getElementById("severity-group"),
    analyzeBtn: document.getElementById("analyze-btn"),
    // results
    resultsSection: document.getElementById("live-results-section"),
    resultsList: document.getElementById("live-results-list"),
    resultsSeverity: document.getElementById("live-results-severity"),
    saveBanner: document.getElementById("live-save-banner"),
    saveBtn: document.getElementById("live-save-btn"),
    checkAgainBtn: document.getElementById("live-check-again-btn"),
    // error
    errorSection: document.getElementById("live-error-section"),
    errorEditBtn: document.getElementById("error-edit-btn"),
    errorRetryBtn: document.getElementById("error-retry-btn"),
    // history (index legacy + dedicated page)
    historyToggle: document.getElementById("history-toggle-btn"),
    historyPanel: document.getElementById("history-panel"),
    historyList: document.getElementById("history-list"),
    historyCount: document.getElementById("history-count"),
    clearHistory: document.getElementById("clear-history-btn"),
    closeHistory: document.getElementById("close-history-btn"),
    // dedicated history page
    historyCountPage: document.getElementById("history-count-page"),
    historyListPage: document.getElementById("history-list-page"),
    historyEmpty: document.getElementById("history-empty"),
    clearHistoryPage: document.getElementById("clear-history-btn-page"),
    isHistoryPage: !!document.getElementById("history-page"),
    catalogLoading: document.getElementById("catalog-loading"),
    // legacy hidden (for compatibility safe access)
    legacySelectedCount: document.getElementById("selected-count"),
    legacySymptomGroups: document.getElementById("symptom-groups"),
  };

  // ——— Helpers ———
  function setText(node, text) {
    if (node) node.textContent = text;
  }
  function displayName(symptom) {
    // snake_case -> Title Case for display if needed, but spec chips are lower case
    return symptom.replace(/_/g, " ");
  }
  function toFeatureId(raw) {
    return raw.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
  }
  function showAlert(node, msg) {
    if (!node) return;
    setText(node, msg);
    node.hidden = false;
    if (node.classList.contains("stitch-alert-error-inline")) {
      node.style.display = "flex";
    }
  }
  function hideAlert(node) {
    if (!node) return;
    node.hidden = true;
    if (node.classList.contains("stitch-alert-error-inline")) {
      node.style.display = "none";
    }
    setText(node, "");
  }
  function showSection(node) {
    if (!node) return;
    node.hidden = false;
    node.style.display = "flex";
  }
  function hideSection(node) {
    if (!node) return;
    node.hidden = true;
    node.style.display = "none";
  }

  function hideSuggestions() {
    if (!el.suggestions) return;
    el.suggestions.hidden = true;
    el.suggestions.style.display = "none";
    if (el.input) el.input.setAttribute("aria-expanded", "false");
    suggestionMatches = [];
    activeIndex = -1;
  }
  function showSuggestions() {
    if (!el.suggestions) return;
    el.suggestions.hidden = false;
    el.suggestions.style.display = "flex";
    if (el.input) el.input.setAttribute("aria-expanded", "true");
  }
  function renderSuggestions() {
    if (!el.suggestions) return;
    el.suggestions.replaceChildren();
    if (suggestionMatches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "stitch-suggestions-empty";
      empty.textContent = "No matching symptoms.";
      el.suggestions.append(empty);
      showSuggestions();
      return;
    }
    suggestionMatches.forEach((sym, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stitch-suggestion-item" + (idx === activeIndex ? " is-active" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", idx === activeIndex ? "true" : "false");
      const left = document.createElement("span");
      left.textContent = displayName(sym);
      const hint = document.createElement("span");
      hint.className = "stitch-suggest-hint";
      hint.textContent = state.selected.has(sym) ? "added" : "tap to add";
      btn.append(left, hint);
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        activeIndex = idx;
        commitSuggestion(idx);
      });
      el.suggestions.append(btn);
    });
    showSuggestions();
  }
  function updateSuggestions() {
    if (!el.input || !el.suggestions) return;
    const raw = el.input.value.trim();
    if (!raw) { hideSuggestions(); return; }
    const term = raw.toLowerCase();
    const termFeature = toFeatureId(term);
    const matches = state.knownSymptoms.filter((s) => {
      if (state.selected.has(s)) return false;
      const feat = s.toLowerCase();
      const disp = displayName(s).toLowerCase();
      return feat.includes(termFeature) || disp.includes(term);
    }).slice(0, 8);
    suggestionMatches = matches;
    activeIndex = matches.length ? 0 : -1;
    if (raw.length < 1) { hideSuggestions(); return; }
    renderSuggestions();
  }
  function moveActive(delta) {
    if (suggestionMatches.length === 0) return;
    activeIndex = (activeIndex + delta + suggestionMatches.length) % suggestionMatches.length;
    renderSuggestions();
    const active = el.suggestions.children[activeIndex];
    if (active) active.scrollIntoView({ block: "nearest" });
  }
  function commitSuggestion(idx) {
    if (idx < 0 || idx >= suggestionMatches.length) return false;
    const sym = suggestionMatches[idx];
    state.selected.add(sym);
    hideAlert(el.validationError);
    hideAlert(el.symptomError);
    if (el.input) {
      el.input.value = "";
      el.input.removeAttribute("aria-invalid");
      el.input.focus();
    }
    hideSuggestions();
    renderSelected();
    renderQuickChips();
    resetResults(false);
    return true;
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

  function saveHistory() {
    try {
      localStorage.setItem("healthtrack_query_history", JSON.stringify(state.history));
    } catch (e) {}
  }
  function loadHistory() {
    try {
      const stored = localStorage.getItem("healthtrack_query_history");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) state.history = parsed;
      }
    } catch (e) {}
    if (state.history.length === 0) {
      // Seed with empty — stitch had defaults, but keep empty to avoid confusion with real data
      state.history = [];
    }
  }

  // ——— Render selected chips ———
  function renderSelected() {
    const count = state.selected.size;
    setText(el.count, String(count));
    if (el.legacySelectedCount) setText(el.legacySelectedCount, count + " selected");

    el.selectedWrap.replaceChildren();
    if (count === 0) {
      const empty = document.createElement("span");
      empty.className = "stitch-empty-hint";
      empty.textContent = "No symptoms selected yet.";
      el.selectedWrap.append(empty);
    } else {
      state.selected.forEach((sym) => {
        const chip = document.createElement("span");
        chip.className = "stitch-chip-input";
        const text = document.createElement("span");
        text.textContent = displayName(sym);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "stitch-chip-remove";
        btn.setAttribute("aria-label", "Remove " + displayName(sym));
        btn.textContent = "×";
        btn.addEventListener("click", () => {
          state.selected.delete(sym);
          hideAlert(el.validationError);
          if (el.input) el.input.removeAttribute("aria-invalid");
          renderSelected();
          renderQuickChips();
          updateSuggestions();
          resetResults(false);
        });
        chip.append(text, btn);
        el.selectedWrap.append(chip);
      });
    }
    // refresh suggestions to remove already-selected from list
    if (el.input && document.activeElement === el.input && el.input.value.trim()) {
      updateSuggestions();
    }
  }

  // ——— Render quick-add chips from real catalog ———
  function renderQuickChips() {
    if (!el.quickWrap) return;
    el.quickWrap.replaceChildren();
    // Pick 5 common symptoms that actually exist in catalog, fallback to first 5 sorted
    const preferred = ["fatigue", "sore_throat", "cough", "headache", "nausea", "fever", "body_aches"];
    let pool = preferred.filter((s) => state.knownSet.has(s));
    if (pool.length < 5) {
      const remaining = state.knownSymptoms.filter((s) => !pool.includes(s));
      pool = pool.concat(remaining.slice(0, 5 - pool.length));
    }
    pool.slice(0, 5).forEach((sym) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stitch-chip-action";
      if (state.selected.has(sym)) btn.classList.add("is-selected");
      btn.dataset.quick = sym;
      const label = document.createElement("span");
      label.textContent = "+ " + displayName(sym);
      btn.append(label);
      btn.addEventListener("click", () => {
        if (state.selected.has(sym)) {
          state.selected.delete(sym);
        } else {
          state.selected.add(sym);
        }
        hideAlert(el.validationError);
        if (el.input) el.input.removeAttribute("aria-invalid");
        renderSelected();
        renderQuickChips();
        resetResults(false);
      });
      el.quickWrap.append(btn);
    });
  }

  // ——— Severity ———
  function initSeverity() {
    if (!el.severityGroup) return;
    el.severityGroup.querySelectorAll(".stitch-chip-filter").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.severity = btn.dataset.severity || "Moderate";
        el.severityGroup.querySelectorAll(".stitch-chip-filter").forEach((other) => {
          const active = other === btn;
          other.setAttribute("aria-pressed", active ? "true" : "false");
          other.classList.toggle("is-selected", active);
        });
      });
    });
  }

  // ——— Results rendering ———
  function validatedPredictions(predictions) {
    if (!Array.isArray(predictions) || predictions.length < 3) {
      throw new Error("Unable to predict conditions at this time");
    }
    return predictions.map((p) => {
      const conf = Number(p?.confidence);
      if (typeof p?.condition !== "string" || !p.condition.trim() || typeof conf !== "number" || !Number.isFinite(conf) || conf < 0 || conf > 1) {
        throw new Error("The model returned an invalid result.");
      }
      return { condition: p.condition, confidence: conf };
    });
  }

  function renderPredictions(predictions, symptoms, savedId) {
    const valid = validatedPredictions(predictions).slice(0, 3);
    el.resultsList.replaceChildren();
    setText(el.resultsSeverity, "Severity: " + state.severity);
    valid.forEach((pred, idx) => {
      const row = document.createElement("div");
      row.className = "stitch-result-row";
      const top = document.createElement("div");
      top.className = "stitch-result-top";
      const name = document.createElement("span");
      name.className = "stitch-result-name";
      name.textContent = pred.condition;
      const pct = document.createElement("span");
      pct.className = "stitch-result-pct";
      const score = Math.round(pred.confidence * 100);
      pct.textContent = score + "%";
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
      el.resultsList.append(row);
    });
    state.predictions = valid;
    showSection(el.resultsSection);
    hideSection(el.errorSection);
    // save banner handling
    if (savedId) {
      showSection(el.saveBanner);
      el.saveBtn.querySelector("span") && (el.saveBtn.textContent = "Results saved");
      el.saveBtn.disabled = true;
    } else {
      hideSection(el.saveBanner);
      el.saveBtn.textContent = "Save results";
      el.saveBtn.disabled = false;
    }
    // legacy
    const legacyList = document.getElementById("prediction-list");
    if (legacyList) {
      legacyList.replaceChildren();
      valid.forEach((p) => {
        const li = document.createElement("li");
        li.textContent = p.condition + " " + p.confidence;
        legacyList.append(li);
      });
    }
  }

  function resetResults(clearSelection) {
    state.predictions = null;
    hideSection(el.resultsSection);
    hideSection(el.errorSection);
    hideSection(el.saveBanner);
    if (el.saveBtn) {
      el.saveBtn.textContent = "Save results";
      el.saveBtn.disabled = false;
    }
    if (clearSelection) {
      const url = new URL(window.location.href);
      if (url.searchParams.has("result")) {
        url.searchParams.delete("result");
        window.history.replaceState(null, "", url);
      }
    }
  }

  function showErrorState(message) {
    hideSection(el.resultsSection);
    showSection(el.errorSection);
    // Update error title if message is the required one, else show message in title
    const title = el.errorSection.querySelector(".stitch-alert-title");
    if (title) {
      if (message === "Unable to predict conditions at this time") {
        title.textContent = "Unable to predict conditions at this time";
      } else {
        title.textContent = message;
      }
    }
  }

  // ——— History ———
  function buildProbabilityRows(predictions) {
    // returns fragment with bars; predictions is array {condition, confidence} — only top 3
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
    // update all count badges
    if (el.historyCount) setText(el.historyCount, String(state.history.length));
    if (el.historyCountPage) setText(el.historyCountPage, String(state.history.length));

    // legacy inline panel (index page no longer has it, but keep for compat if present)
    if (el.historyList && el.historyList.id === "history-list" && !el.isHistoryPage) {
      el.historyList.replaceChildren();
      if (state.history.length === 0) {
        const empty = document.createElement("p");
        empty.className = "stitch-body-sm";
        empty.textContent = "No past symptom queries yet.";
        el.historyList.append(empty);
      } else {
        // old Load query rendering removed — now separate page does dropdown
        state.history.forEach((entry) => {
          const row = document.createElement("div");
          row.className = "stitch-history-row";
          const left = document.createElement("div");
          left.style.display = "flex";
          left.style.flexDirection = "column";
          left.style.gap = "6px";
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
          meta.textContent = (topCond ? topCond + " · " : "") + (entry.timestamp || "");
          left.append(chipsRow, meta);
          const note = document.createElement("span");
          note.className = "stitch-body-sm";
          note.textContent = "View on History page →";
          row.append(left, note);
          el.historyList.append(row);
        });
      }
    }

    // dedicated history page with dropdown + up/down arrow showing probabilities
    if (el.historyListPage) {
      el.historyListPage.replaceChildren();
      if (el.historyEmpty) el.historyEmpty.hidden = state.history.length !== 0;
      if (state.history.length === 0) return;

      state.history.forEach((entry, entryIdx) => {
        const card = document.createElement("div");
        card.className = "stitch-history-card";
        card.dataset.entryId = entry.id || String(entryIdx);

        // summary button (dropdown)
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

        // details (hidden until expanded) — probability bars
        const details = document.createElement("div");
        details.id = "history-details-" + entryIdx;
        details.className = "stitch-history-details";
        details.hidden = true;

        // build probability view
        const preds = Array.isArray(entry.predictions) && entry.predictions.length ? entry.predictions : null;
        if (preds) {
          details.append(buildProbabilityRows(preds));
        } else if (entry.saved && entry.id) {
          const loading = document.createElement("p");
          loading.className = "stitch-body-sm";
          loading.textContent = "Loading probabilities…";
          details.append(loading);
          // lazy fetch saved result for legacy entries without predictions
          requestJson("/api/results/" + encodeURIComponent(entry.id)).then((saved) => {
            const savedPreds = saved.predictions;
            entry.predictions = savedPreds;
            saveHistory();
            details.replaceChildren();
            details.append(buildProbabilityRows(savedPreds));
          }).catch(() => {
            loading.textContent = "Probabilities unavailable for this query.";
          });
        } else {
          const fallback = document.createElement("p");
          fallback.className = "stitch-body-sm";
          fallback.textContent = entry.topCondition ? entry.topCondition : "No probability data for this query.";
          details.append(fallback);
        }

        // actions inside details: reload in checker, expand arrow already handled
        const actions = document.createElement("div");
        actions.className = "stitch-history-details-actions";
        const reloadBtn = document.createElement("a");
        reloadBtn.href = "/";
        reloadBtn.className = "stitch-btn-primary";
        reloadBtn.style.textDecoration = "none";
        reloadBtn.textContent = "Load in checker";
        reloadBtn.addEventListener("click", (e) => {
          e.preventDefault();
          // persist selection and navigate to index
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
  }

  function setHistoryOpen(open) {
    if (!el.historyPanel || !el.historyToggle) return;
    // only relevant when panel exists (no longer on index)
    if (el.historyPanel.hidden === undefined && !el.historyPanel) return;
    if (open) {
      showSection(el.historyPanel);
      if (el.historyToggle.setAttribute) el.historyToggle.setAttribute("aria-expanded", "true");
    } else {
      hideSection(el.historyPanel);
      if (el.historyToggle.setAttribute) el.historyToggle.setAttribute("aria-expanded", "false");
    }
  }

  // ——— Add symptom logic ———
  function addSymptom(raw) {
    const feature = toFeatureId(raw);
    if (!feature) return { ok: false, reason: "empty" };
    if (!state.knownSet.has(feature)) {
      // Allow adding only if known; otherwise report unknown but still show inline hint
      return { ok: false, reason: "unknown", feature };
    }
    state.selected.add(feature);
    hideAlert(el.validationError);
    hideAlert(el.symptomError);
    if (el.input) {
      el.input.value = "";
      el.input.removeAttribute("aria-invalid");
    }
    renderSelected();
    renderQuickChips();
    resetResults(false);
    return { ok: true };
  }

  // ——— Load catalog ———
  async function loadSymptoms() {
    if (el.catalogLoading) el.catalogLoading.hidden = false;
    try {
      const payload = await requestJson("/api/symptoms");
      if (!Array.isArray(payload?.symptoms) || payload.symptoms.length === 0) throw new Error("bad catalog");
      state.knownSymptoms = [...new Set(payload.symptoms)].sort();
      state.knownSet = new Set(state.knownSymptoms);
      renderQuickChips();
      renderSelected();
      if (el.catalogLoading) el.catalogLoading.hidden = true;
      if (el.legacySymptomGroups) el.legacySymptomGroups.setAttribute("aria-busy", "false");
      return true;
    } catch (e) {
      if (el.catalogLoading) {
        setText(el.catalogLoading, "We couldn't load the symptom list. Please refresh.");
        el.catalogLoading.hidden = false;
      }
      showErrorState("Unable to predict conditions at this time");
      return false;
    }
  }

  // ——— Event wiring ———
  if (el.addBtn && el.input) {
    el.addBtn.addEventListener("click", () => {
      // if suggestion is active, commit it first
      if (!el.suggestions.hidden && activeIndex >= 0 && suggestionMatches[activeIndex]) {
        commitSuggestion(activeIndex);
        return;
      }
      const raw = el.input.value;
      const res = addSymptom(raw);
      if (!res.ok && res.reason === "unknown") {
        showAlert(el.validationError, "One or more symptoms are not supported");
        if (el.input) el.input.setAttribute("aria-invalid", "true");
        updateSuggestions();
      } else if (!res.ok && res.reason === "empty") {
        // ignore
      } else {
        hideSuggestions();
      }
    });
    // live typeahead
    el.input.addEventListener("input", () => {
      hideAlert(el.validationError);
      if (el.input) el.input.removeAttribute("aria-invalid");
      updateSuggestions();
    });
    el.input.addEventListener("focus", () => {
      if (el.input.value.trim()) updateSuggestions();
    });
    el.input.addEventListener("blur", () => {
      // delay to allow mousedown on suggestion to fire
      setTimeout(hideSuggestions, 150);
    });
    el.input.addEventListener("keydown", (e) => {
      if (!el.suggestions.hidden && suggestionMatches.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); moveActive(1); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-1); return; }
        if (e.key === "Escape") { e.preventDefault(); hideSuggestions(); return; }
        if (e.key === "Enter" && activeIndex >= 0) {
          e.preventDefault();
          commitSuggestion(activeIndex);
          return;
        }
      }
      if (e.key === "Enter") {
        e.preventDefault();
        // try exact suggestion match first
        if (suggestionMatches.length === 1) {
          commitSuggestion(0);
          return;
        }
        const raw = el.input.value;
        const res = addSymptom(raw);
        if (!res.ok && res.reason === "unknown") {
          showAlert(el.validationError, "One or more symptoms are not supported");
          el.input.setAttribute("aria-invalid", "true");
          updateSuggestions();
        } else if (res.ok) {
          hideSuggestions();
        }
      }
    });
  }

  if (el.clearAll) {
    el.clearAll.addEventListener("click", () => {
      if (state.selected.size === 0) {
        hideAlert(el.validationError);
        return;
      }
      state.selected.clear();
      hideAlert(el.validationError);
      if (el.input) el.input.removeAttribute("aria-invalid");
      renderSelected();
      renderQuickChips();
      resetResults(true);
    });
  }

  // Keep legacy clear button in sync
  const legacyClear = document.getElementById("clear-selection");
  if (legacyClear) legacyClear.addEventListener("click", () => el.clearAll && el.clearAll.click());

  if (el.form) {
    el.form.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideSection(el.saveBanner);
      if (el.saveBtn) el.saveBtn.textContent = "Save results";

      const symptoms = [...state.selected].sort();
      if (symptoms.length === 0) {
        showAlert(el.validationError, "Please enter at least one symptom");
        showAlert(el.symptomError, "Please enter at least one symptom");
        hideSection(el.resultsSection);
        hideSection(el.errorSection);
        if (el.input) {
          el.input.setAttribute("aria-invalid", "true");
          el.input.focus();
        }
        return;
      }
      hideAlert(el.validationError);
      hideAlert(el.symptomError);
      if (el.input) el.input.removeAttribute("aria-invalid");

      el.analyzeBtn.disabled = true;
      const originalLabel = el.analyzeBtn.textContent;
      el.analyzeBtn.textContent = "Analyzing…";
      hideSection(el.errorSection);

      try {
        const payload = await requestJson("/api/predictions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symptoms }),
        });
        renderPredictions(payload?.predictions, symptoms, null);
        // Add to history with full probabilities for dropdown on history page
        state.currentQueryId = "q" + Date.now();
        const preds = validatedPredictions(payload.predictions);
        state.history.unshift({
          id: state.currentQueryId,
          symptoms: symptoms.slice(),
          predictions: preds.slice(0, 3),
          topCondition: preds[0].condition + " (" + Math.round(preds[0].confidence * 100) + "%)",
          timestamp: "Just now",
          severity: state.severity,
          saved: false,
        });
        if (state.history.length > 10) state.history.pop();
        saveHistory();
        renderHistory();
        // Scroll to results on mobile
        if (el.resultsSection) el.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (err) {
        const msg = err && err.message ? err.message : "Unable to predict conditions at this time";
        const payload = err && err.payload;
        // Handle unknown symptoms detail
        if (payload && payload.error && payload.error.code === "unknown_symptoms") {
          const details = payload.error.details && payload.error.details.unknownSymptoms;
          const detailText = Array.isArray(details) && details.length ? ": " + details.join(", ") : "";
          showErrorState("One or more symptoms are not supported" + detailText);
        } else if (msg === "Please enter at least one symptom") {
          showAlert(el.validationError, msg);
        } else {
          showErrorState(msg);
        }
      } finally {
        el.analyzeBtn.disabled = false;
        el.analyzeBtn.textContent = originalLabel;
      }
    });
  }

  if (el.saveBtn) {
    el.saveBtn.addEventListener("click", async () => {
      const symptoms = [...state.selected].sort();
      if (!state.predictions || symptoms.length === 0) return;
      el.saveBtn.disabled = true;
      hideSection(el.saveBanner);
      try {
        const saved = await requestJson("/api/results", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symptoms }),
        });
        if (typeof saved?.id !== "string") throw new Error("save failed");
        renderPredictions(saved.predictions, saved.symptoms, saved.id);
        showSection(el.saveBanner);
        // Update history entry to saved
        if (state.currentQueryId) {
          state.history.forEach((item) => {
            if (item.id === state.currentQueryId) {
              item.saved = true;
              item.id = saved.id;
              item.symptoms = saved.symptoms.slice();
              item.predictions = validatedPredictions(saved.predictions).slice(0, 3);
              const pct = Math.round(saved.predictions[0].confidence * 100);
              item.topCondition = saved.predictions[0].condition + " (" + pct + "%)";
            }
          });
        } else {
          state.history.unshift({
            id: saved.id,
            symptoms: saved.symptoms.slice(),
            predictions: validatedPredictions(saved.predictions).slice(0, 3),
            topCondition: saved.predictions[0].condition + " (" + Math.round(saved.predictions[0].confidence * 100) + "%)",
            timestamp: "Just now",
            severity: state.severity,
            saved: true,
          });
        }
        saveHistory();
        renderHistory();
        const url = new URL(window.location.href);
        url.searchParams.set("result", saved.id);
        window.history.replaceState(null, "", url);
        // legacy saved id
        const legacyIdInput = document.getElementById("saved-result-id");
        if (legacyIdInput) legacyIdInput.value = saved.id;
        const legacyRef = document.getElementById("saved-reference");
        if (legacyRef) legacyRef.hidden = false;
      } catch (err) {
        // Show save error in banner area but as error
        showSection(el.saveBanner);
        el.saveBanner.className = "stitch-alert-error";
        const textNode = el.saveBanner.querySelector("span:last-child");
        if (textNode) textNode.textContent = err.message || "Your result could not be saved. Please try again.";
        setTimeout(() => {
          el.saveBanner.className = "stitch-alert-success";
          if (textNode) textNode.textContent = "Results saved to your local summary.";
          hideSection(el.saveBanner);
        }, 4000);
        el.saveBtn.disabled = false;
        el.saveBtn.textContent = "Save results";
      }
    });
  }

  if (el.checkAgainBtn) {
    el.checkAgainBtn.addEventListener("click", () => {
      hideSection(el.resultsSection);
      hideSection(el.saveBanner);
      el.input && el.input.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }
  if (el.errorEditBtn) el.errorEditBtn.addEventListener("click", () => { hideSection(el.errorSection); el.input && el.input.focus(); });
  if (el.errorRetryBtn) el.errorRetryBtn.addEventListener("click", () => { hideSection(el.errorSection); el.form && el.form.requestSubmit(); });

  // History toggle (legacy panel no longer on index; keep guard)
  if (el.historyToggle && el.historyPanel && el.historyPanel.id === "history-panel" && el.historyToggle.tagName === "BUTTON") {
    el.historyToggle.addEventListener("click", () => {
      const isOpen = el.historyToggle.getAttribute("aria-expanded") === "true";
      setHistoryOpen(!isOpen);
    });
  }
  if (el.closeHistory) el.closeHistory.addEventListener("click", () => setHistoryOpen(false));
  if (el.clearHistory) {
    el.clearHistory.addEventListener("click", () => {
      state.history = [];
      saveHistory();
      renderHistory();
    });
  }
  if (el.clearHistoryPage) {
    el.clearHistoryPage.addEventListener("click", () => {
      state.history = [];
      saveHistory();
      renderHistory();
    });
  }

  // Legacy retrieve form support
  const legacyRetrieveForm = document.getElementById("retrieve-form");
  const legacyRetrieveInput = document.getElementById("retrieve-id");
  if (legacyRetrieveForm && legacyRetrieveInput) {
    legacyRetrieveForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = legacyRetrieveInput.value.trim();
      if (!id) return;
      try {
        const saved = await requestJson("/api/results/" + encodeURIComponent(id));
        state.selected = new Set(saved.symptoms || []);
        renderSelected();
        renderQuickChips();
        renderPredictions(saved.predictions, saved.symptoms, saved.id);
      } catch (err) {
        showErrorState(err.message || "Saved result was not found");
      }
    });
  }

  // Check for pending query from history page -> load in checker
  function consumePendingQuery() {
    try {
      const raw = localStorage.getItem("healthtrack_pending_query");
      if (raw) {
        localStorage.removeItem("healthtrack_pending_query");
        const entry = JSON.parse(raw);
        if (entry && Array.isArray(entry.symptoms)) {
          state.selected = new Set(entry.symptoms);
          if (Array.isArray(entry.predictions) && entry.predictions.length >= 3) {
            // Render directly if we have predictions
            renderSelected();
            renderQuickChips();
            renderPredictions(entry.predictions, entry.symptoms, entry.saved ? entry.id : null);
            state.currentQueryId = entry.id || null;
            return true;
          }
        }
      }
    } catch {}
    return false;
  }

  // Init
  async function initialize() {
    loadHistory();
    renderHistory();
    initSeverity();
    // history dedicated page: no need to load symptoms catalog
    if (el.isHistoryPage) {
      // still update counts, no catalog needed
      return;
    }
    const loaded = await loadSymptoms();
    if (!loaded) return;
    if (consumePendingQuery()) return;
    // Handle ?result= param for deep link
    const resultId = new URLSearchParams(window.location.search).get("result");
    if (resultId) {
      try {
        const saved = await requestJson("/api/results/" + encodeURIComponent(resultId));
        state.selected = new Set(saved.symptoms || []);
        renderSelected();
        renderQuickChips();
        renderPredictions(saved.predictions, saved.symptoms, saved.id);
        state.currentQueryId = saved.id;
      } catch (e) {
        if (el.errorSection) showErrorState(e.message || "Saved result was not found");
      }
    }
  }

  initialize();
})();
