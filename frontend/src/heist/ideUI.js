// Full-Screen Obsidian Monaco Python IDE Overlay
// Features: loading skeleton + timeout/errback textarea fallback (zero softlock),
// persisted { timerSec, attemptsLeft, draft } per challenge across close/reopen,
// structured CSV dataset table, requirements checklist, roving tablist ARIA,
// cancelled timers, visibilitychange pause, focus trap & AA line numbers.

import { API_BASE } from "./constants.js";
import { CHALLENGES } from "./challenges.js";
import { runPythonChallenge } from "./pythonValidator.js";
import { playAuthResult } from "./audio.js";

const FOCUSABLE_SEL = 'button:not([disabled]):not(.hidden), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CHECK_SVG = '<svg class="bv-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';
const FAIL_SVG = '<svg class="bv-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function parseCsvRow(line) {
  const cells = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

function extractBriefParts(rawBrief) {
  const lines = String(rawBrief || "").split(/\r?\n/);
  const prose = [];
  const reqs = [];
  for (const line of lines) {
    const t = line.trim();
    if (/^[•\-*]\s+/.test(t)) {
      reqs.push(t.replace(/^[•\-*]\s+/, ""));
    } else {
      prose.push(line);
    }
  }
  return { prose: prose.join("\n").trim(), reqs };
}

function formatRichInline(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}

export function createIDEController({ onSuccess, onFail, onClose, onRadio, onUiClick, onUiHover }) {
  const overlay = document.getElementById("pycharm-ide");
  const topFileEl = document.getElementById("ide-top-file");
  const timerEl = document.getElementById("ide-timer");
  const timerRing = document.getElementById("ide-timer-ring");
  const attemptsEl = document.getElementById("ide-attempts");
  const statusEl = document.getElementById("ide-status-badge");
  const titleEl = document.getElementById("ide-challenge-title");
  const catEl = document.getElementById("ide-category-pill");
  const diffEl = document.getElementById("ide-diff-pill");
  const briefToggle = document.getElementById("ide-brief-toggle");
  const briefPane = document.getElementById("ide-brief-pane");
  const briefEl = document.getElementById("ide-brief");
  const reqWrap = document.getElementById("ide-req-wrap");
  const reqList = document.getElementById("ide-req-list");
  const hintBox = document.getElementById("ide-hint-box");
  const consoleEl = document.getElementById("ide-console");
  const tabPy = document.getElementById("ide-tab-py");
  const tabCsv = document.getElementById("ide-tab-csv");
  const tabExp = document.getElementById("ide-tab-exp");
  const treePy = document.getElementById("ide-tree-py");
  const treeCsv = document.getElementById("ide-tree-csv");
  const treeExp = document.getElementById("ide-tree-exp");
  const runBtn = document.getElementById("ide-run-btn");
  const submitBtn = document.getElementById("ide-submit-btn");
  const submitLabelEl = document.getElementById("ide-submit-label");
  const resetBtn = document.getElementById("ide-reset-btn");
  const hintBtn = document.getElementById("ide-hint-btn");
  const closeBtn = document.getElementById("ide-close-btn");
  const editorHost = document.getElementById("ide-editor-host");
  const editorLoading = document.getElementById("ide-editor-loading");
  const previewPanel = document.getElementById("ide-preview-panel");
  const csvWrap = document.getElementById("ide-csv-wrap");
  const csvStats = document.getElementById("ide-csv-stats");
  const csvTable = document.getElementById("ide-csv-table");
  const previewPre = document.getElementById("ide-preview-pre");

  let editor = null;
  let fallbackTextarea = null;
  let monacoReady = false;
  let editorReady = false;
  let editorLoadingStarted = false;
  let monacoTimeoutId = null;

  let activeChallenge = null;
  let timerSec = 150;
  let maxTimeSec = 150;
  let attemptsLeft = 3;
  let timerInterval = null;
  let locked = false;
  let currentFloorNum = 1;
  let currentDoorType = "classification";
  let returnFocusEl = null;

  const pendingTimers = new Set();
  const challengeProgress = {}; // { [id]: { timerSec, attemptsLeft, draft } }

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      fn();
    }, ms);
    pendingTimers.add(id);
    return id;
  }

  function cancelPending() {
    for (const id of pendingTimers) clearTimeout(id);
    pendingTimers.clear();
  }

  function isOpen() {
    return Boolean(overlay && !overlay.classList.contains("hidden"));
  }

  function setActionsEnabled(on) {
    const disabled = !on || locked;
    if (runBtn) runBtn.disabled = disabled;
    if (submitBtn) submitBtn.disabled = disabled;
  }

  function hideEditorLoading() {
    if (editorLoading) editorLoading.classList.add("hidden");
  }

  function getCode() {
    if (editor && monacoReady) return editor.getValue();
    return fallbackTextarea ? fallbackTextarea.value : "";
  }

  function setCode(code) {
    if (editor && monacoReady) editor.setValue(code);
    else if (fallbackTextarea) fallbackTextarea.value = code;
  }

  function saveCurrentProgress() {
    if (!activeChallenge) return;
    const prev = challengeProgress[activeChallenge.id] || {};
    challengeProgress[activeChallenge.id] = {
      timerSec,
      attemptsLeft,
      draft: editorReady ? getCode() : (prev.draft ?? activeChallenge.starterCode),
    };
  }

  function resetChallengeProgress(challengeId = null) {
    cancelPending();
    if (challengeId) {
      delete challengeProgress[challengeId];
    } else {
      Object.keys(challengeProgress).forEach((k) => delete challengeProgress[k]);
    }
  }

  function mountFallbackEditor(reasonMsg = "") {
    if (monacoTimeoutId) {
      clearTimeout(monacoTimeoutId);
      monacoTimeoutId = null;
    }
    if (editor && monacoReady) return;
    if (!fallbackTextarea) {
      fallbackTextarea = document.createElement("textarea");
      fallbackTextarea.className = "ide-fallback-editor";
      fallbackTextarea.spellcheck = false;
      fallbackTextarea.setAttribute("aria-label", "Python challenge editor");
      fallbackTextarea.addEventListener("keydown", (e) => {
        if (e.key === "Tab") {
          e.preventDefault();
          const s = fallbackTextarea.selectionStart;
          const end = fallbackTextarea.selectionEnd;
          fallbackTextarea.value = fallbackTextarea.value.slice(0, s) + "    " + fallbackTextarea.value.slice(end);
          fallbackTextarea.selectionStart = fallbackTextarea.selectionEnd = s + 4;
        } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          handleRun(Boolean(e.shiftKey));
        }
      });
      fallbackTextarea.addEventListener("input", () => saveCurrentProgress());
      editorHost?.appendChild(fallbackTextarea);
    }
    editorReady = true;
    hideEditorLoading();
    const draft = activeChallenge
      ? (challengeProgress[activeChallenge.id]?.draft ?? activeChallenge.starterCode)
      : "";
    fallbackTextarea.value = draft;
    setActionsEnabled(true);
    if (reasonMsg && consoleEl) {
      consoleEl.innerHTML += `<div class="con-muted">${escapeHtml(reasonMsg)}</div>`;
    }
  }

  function ensureEditor() {
    if (editorReady) {
      setActionsEnabled(true);
      return;
    }
    if (editorLoadingStarted) return;
    editorLoadingStarted = true;
    setActionsEnabled(false);
    editorLoading?.classList.remove("hidden");

    if (window.require) {
      // Timeout fallback guarantees player is NEVER softlocked if CDN stalls
      monacoTimeoutId = setTimeout(() => {
        if (!monacoReady) {
          mountFallbackEditor("Monaco CDN timed out — switched to built-in Python editor.");
        }
      }, 4500);

      try {
        window.require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs" } });
        window.require(
          ["vs/editor/editor.main"],
          () => {
            if (monacoTimeoutId) { clearTimeout(monacoTimeoutId); monacoTimeoutId = null; }
            if (editor || fallbackTextarea) return;
            monacoReady = true;
            editorReady = true;
            hideEditorLoading();
            try {
              window.monaco.editor.defineTheme("blackvault-obsidian", {
                base: "vs-dark",
                inherit: true,
                rules: [
                  { token: "comment", foreground: "8A857C", fontStyle: "italic" },
                  { token: "keyword", foreground: "FFD400", fontStyle: "bold" },
                  { token: "string", foreground: "86EFAC" },
                  { token: "number", foreground: "FDE047" },
                  { token: "type", foreground: "F2EDE4" },
                ],
                colors: {
                  "editor.background": "#080808",
                  "editor.foreground": "#F2EDE4",
                  "editorCursor.foreground": "#FFD400",
                  "editor.lineHighlightBackground": "#141414",
                  "editorLineNumber.foreground": "#8A857C", // AA 5.46:1 on #080808
                  "editorLineNumber.activeForeground": "#FFD400",
                  "editor.selectionBackground": "#FFD40030",
                },
              });
            } catch {}
            const initial = activeChallenge
              ? (challengeProgress[activeChallenge.id]?.draft ?? activeChallenge.starterCode)
              : "";
            editor = window.monaco.editor.create(editorHost, {
              value: initial,
              language: "python",
              theme: "blackvault-obsidian",
              automaticLayout: true,
              fontFamily: "'JetBrains Mono', ui-monospace, monospace",
              fontSize: 13.5,
              lineNumbers: "on",
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              tabSize: 4,
              insertSpaces: true,
              renderWhitespace: "selection",
              padding: { top: 12, bottom: 12 },
            });
            editor.onDidChangeModelContent(() => saveCurrentProgress());
            editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.Enter, () => handleRun(false));
            editor.addCommand(
              window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.Enter,
              () => handleRun(true)
            );
            setActionsEnabled(true);
            if (isOpen()) setTimeout(() => { editor?.layout(); editor?.focus(); }, 40);
          },
          () => {
            mountFallbackEditor("Offline mode — switched to built-in Python editor.");
          }
        );
        return;
      } catch {
        // fall through to fallback editor
      }
    }
    mountFallbackEditor("Built-in Python editor ready.");
  }

  function renderCsvTable(csvRaw) {
    if (!csvTable || !csvStats) return;
    const lines = String(csvRaw || "").split(/\r?\n/).filter((l) => l.trim().length > 0);
    const thead = csvTable.querySelector("thead");
    const tbody = csvTable.querySelector("tbody");
    if (!thead || !tbody) return;
    if (!lines.length) {
      csvStats.textContent = "Empty dataset";
      thead.innerHTML = "";
      tbody.innerHTML = "";
      return;
    }
    const headers = parseCsvRow(lines[0]);
    const rows = lines.slice(1).map(parseCsvRow);
    csvStats.innerHTML = `<span><strong>${rows.length}</strong> rows · <strong>${headers.length}</strong> columns</span><span>CSV PREVIEW</span>`;
    thead.innerHTML = `<tr>${headers.map((h) => `<th>${escapeHtml(h.trim())}</th>`).join("")}</tr>`;
    tbody.innerHTML = rows
      .map(
        (r) =>
          `<tr>${headers
            .map((_, idx) => {
              const val = (r[idx] ?? "").trim();
              const isNull = /^(none|null|nan|)$/i.test(val);
              return `<td${isNull ? ' class="is-null"' : ""}>${escapeHtml(val || "NULL")}</td>`;
            })
            .join("")}</tr>`
      )
      .join("");
  }

  function renderRequirements(reqs, state = "pending") {
    if (!reqWrap || !reqList) return;
    if (!reqs.length) {
      reqWrap.classList.add("hidden");
      return;
    }
    const icon = state === "pass" ? CHECK_SVG : state === "fail" ? FAIL_SVG : "";
    reqList.innerHTML = reqs
      .map(
        (txt) =>
          `<li class="ide-req-item ${state}"><span class="req-mark" aria-hidden="true">${icon}</span><span>${formatRichInline(txt)}</span></li>`
      )
      .join("");
    reqWrap.classList.remove("hidden");
  }

  function renderConsole(res, isSubmit) {
    const lines = [];
    if (res.stdout?.length) {
      lines.push(`<div class="con-head">STDOUT STREAM</div>`);
      res.stdout.forEach((l) => lines.push(`<div class="con-out">&gt; ${escapeHtml(l)}</div>`));
    }
    if (res.error) {
      const cls = res.blocked ? "con-sec" : "con-err";
      lines.push(`<div class="${cls}">${res.blocked ? "SECURITY BLOCK" : "EXCEPTION"}: ${escapeHtml(res.error)}</div>`);
    }
    if (res.testResults?.length) {
      lines.push(`<div class="con-head">${isSubmit ? "AUTHENTICATION SUITE" : "PUBLIC DRY-RUN CHECKS"}</div>`);
      res.testResults.forEach((t) => {
        const badge = t.passed ? `<span class="tc-pass">PASS</span>` : `<span class="tc-fail">FAIL</span>`;
        const tag = t.hidden ? " <span class='tc-hid'>[HIDDEN]</span>" : "";
        lines.push(`<div class="con-tc">${badge} <strong>${escapeHtml(t.name)}</strong>${tag}</div>`);
        if (!t.passed) {
          lines.push(`<div class="con-diff">expected: ${escapeHtml(t.expected)}<br/>received: ${escapeHtml(t.actual)}</div>`);
        }
      });
    }
    if (!lines.length) {
      lines.push(`<div class="con-muted">Code executed with no output.</div>`);
    }
    consoleEl.innerHTML = lines.join("");
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  function setStatus(text, kind = "pending") {
    statusEl.textContent = text;
    statusEl.className = `ide-status-badge status-${kind}`;
  }

  function updateTimerUI() {
    timerEl.textContent = formatTime(timerSec);
    const pct = Math.max(0, Math.min(1, timerSec / Math.max(1, maxTimeSec)));
    const dash = 113.1;
    if (timerRing) {
      timerRing.setAttribute("stroke-dashoffset", String((1 - pct) * dash));
      timerRing.setAttribute("stroke", timerSec <= 30 ? "#F43F5E" : timerSec <= 60 ? "#FFD400" : "#22C55E");
    }
    timerEl.style.color = timerSec <= 30 ? "#F43F5E" : timerSec <= 60 ? "#FFD400" : "#F2EDE4";
  }

  function switchTab(tab) {
    const map = { py: [tabPy, treePy], csv: [tabCsv, treeCsv], exp: [tabExp, treeExp] };
    Object.entries(map).forEach(([k, [tBtn, trBtn]]) => {
      const active = k === tab;
      tBtn?.classList.toggle("active", active);
      tBtn?.setAttribute("aria-selected", active ? "true" : "false");
      tBtn?.setAttribute("tabindex", active ? "0" : "-1");
      trBtn?.classList.toggle("active", active);
    });
    if (tab === "py") {
      editorHost?.classList.remove("hidden");
      previewPanel?.classList.add("hidden");
      if (editor && monacoReady) editor.layout();
    } else {
      editorHost?.classList.add("hidden");
      previewPanel?.classList.remove("hidden");
      previewPanel?.setAttribute("aria-labelledby", tab === "csv" ? "ide-tab-csv" : "ide-tab-exp");
      if (tab === "csv") {
        csvWrap?.classList.remove("hidden");
        previewPre?.classList.add("hidden");
        renderCsvTable(activeChallenge?.datasetPreview || "");
      } else {
        csvWrap?.classList.add("hidden");
        previewPre?.classList.remove("hidden");
        if (previewPre) previewPre.textContent = activeChallenge?.expectedOutput || "";
      }
    }
  }

  async function notifyBackend(endpoint, body = null) {
    if (!API_BASE) return null;
    try {
      const opts = body
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
        : { method: "GET" };
      const res = await fetch(`${API_BASE}${endpoint}`, opts);
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startTimer() {
    stopTimer();
    timerInterval = setInterval(() => {
      if (locked || !isOpen() || document.hidden) return;
      timerSec = Math.max(0, timerSec - 1);
      saveCurrentProgress();
      updateTimerUI();
      if (timerSec <= 0) {
        locked = true;
        stopTimer();
        setActionsEnabled(false);
        playAuthResult(false);
        setStatus("ACCESS DENIED · TIMEOUT", "denied");
        consoleEl.innerHTML += `<div class="con-err">ACCESS DENIED — AUTHENTICATION TIMER EXPIRED</div>`;
        const expiredId = activeChallenge?.id;
        schedule(() => {
          resetChallengeProgress(expiredId);
          close();
          onFail?.("ACCESS DENIED — Elevator authentication timer expired.");
        }, 1400);
      }
    }, 1000);
  }

  function handleRun(isSubmit) {
    if (locked || !editorReady || !activeChallenge) return;
    switchTab("py");
    const code = getCode();
    saveCurrentProgress();
    const res = runPythonChallenge(code, activeChallenge, isSubmit);
    renderConsole(res, isSubmit);
    const { reqs } = extractBriefParts(activeChallenge.brief);
    renderRequirements(reqs, res.ok ? "pass" : "fail");

    if (!isSubmit) {
      setStatus(res.ok ? "DRY RUN PASSED — SUBMIT TO UNLOCK" : "CHECK OUTPUT BELOW", res.ok ? "ok" : "warn");
      return;
    }

    if (res.ok) {
      locked = true;
      stopTimer();
      setActionsEnabled(false);
      playAuthResult(true);
      setStatus("ACCESS GRANTED · VERIFIED", "granted");
      consoleEl.innerHTML += `<div class="con-granted">ACCESS GRANTED — ELEVATOR AUTHENTICATION VERIFIED</div>`;
      const attemptsUsed = activeChallenge.maxAttempts - attemptsLeft + 1;
      const stars = attemptsUsed === 1 ? 3 : attemptsUsed === 2 ? 2 : 1;
      const solvedChallenge = activeChallenge;
      const timeRemaining = timerSec;
      notifyBackend(`/api/guard/line/attempt_passed_${stars}star`);
      schedule(() => {
        resetChallengeProgress(solvedChallenge.id);
        close();
        onSuccess?.({
          challengeId: solvedChallenge.id,
          attemptsUsed,
          timeRemaining,
          stars,
        });
      }, 1250);
    } else {
      attemptsLeft = Math.max(0, attemptsLeft - 1);
      saveCurrentProgress();
      playAuthResult(false);
      attemptsEl.textContent = `ATTEMPTS: ${attemptsLeft}`;
      notifyBackend("/api/guard/line/attempt_failed");
      if (attemptsLeft <= 0) {
        locked = true;
        stopTimer();
        setActionsEnabled(false);
        setStatus("ACCESS DENIED · LOCKOUT", "denied");
        consoleEl.innerHTML += `<div class="con-err">ACCESS DENIED — ALL AUTHENTICATION ATTEMPTS EXHAUSTED</div>`;
        const failedId = activeChallenge.id;
        schedule(() => {
          resetChallengeProgress(failedId);
          close();
          onFail?.("ACCESS DENIED — Authentication attempts exhausted.");
        }, 1450);
      } else {
        setStatus(`VERIFICATION FAILED · ${attemptsLeft} LEFT`, "denied");
        onRadio?.("marcus", `Check the terminal diff, Ananya. ${attemptsLeft} attempt${attemptsLeft > 1 ? "s" : ""} remaining!`);
      }
    }
  }

  function handleCloseRequest() {
    if (locked) return;
    saveCurrentProgress();
    close();
    onClose?.();
  }

  function open(challengeId, floorNum = 1, doorType = "classification", opts = {}) {
    const ch = CHALLENGES[challengeId];
    if (!ch) return;
    cancelPending();
    returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activeChallenge = ch;
    currentFloorNum = floorNum;
    currentDoorType = doorType;
    locked = false;
    maxTimeSec = ch.timeLimitSec;

    // Restore persisted timer, attempts, and draft across close/reopen (prevents infinite reset exploit!)
    const saved = challengeProgress[ch.id];
    timerSec = saved && typeof saved.timerSec === "number" ? Math.max(1, saved.timerSec) : ch.timeLimitSec;
    attemptsLeft = saved && typeof saved.attemptsLeft === "number" ? Math.max(1, saved.attemptsLeft) : ch.maxAttempts;
    const draftCode = saved?.draft ?? ch.starterCode;

    titleEl.textContent = ch.title;
    catEl.textContent = ch.category;
    diffEl.textContent = ch.difficulty;
    tabPy.textContent = ch.tabName;
    if (treePy) treePy.textContent = ch.tabName;
    if (topFileEl) topFileEl.textContent = ch.tabName;
    if (submitLabelEl) {
      submitLabelEl.textContent =
        opts?.submitLabel ||
        (ch.id === "ml_classification" ? "Submit & Next Lock" : "Submit & Unlock Elevator");
    }

    const { prose, reqs } = extractBriefParts(ch.brief);
    briefEl.innerHTML = formatRichInline(prose);
    renderRequirements(reqs, "pending");

    hintBox.textContent = ch.hint;
    hintBox.classList.add("hidden");
    if (hintBtn) {
      hintBtn.setAttribute("aria-expanded", "false");
      hintBtn.textContent = "Show Arjun Hint";
    }
    if (briefPane) briefPane.classList.remove("collapsed");
    if (briefToggle) briefToggle.setAttribute("aria-expanded", "true");

    attemptsEl.textContent = `ATTEMPTS: ${attemptsLeft}`;
    consoleEl.innerHTML = saved
      ? `<div class="con-muted">Session resumed — ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} &amp; ${formatTime(timerSec)} left.</div>`
      : `<div class="con-muted">Terminal ready. Edit <strong>${escapeHtml(ch.tabName)}</strong>, press <strong>Ctrl+Enter</strong> to dry-run, then <strong>Submit</strong> to authenticate.</div>`;
    setStatus("AUTHENTICATION PENDING", "pending");

    ensureEditor();
    if (editorReady) {
      setCode(draftCode);
      setActionsEnabled(true);
    } else {
      setActionsEnabled(false);
    }
    switchTab("py");
    updateTimerUI();
    overlay.classList.remove("hidden");
    if (editor && monacoReady) {
      setTimeout(() => { editor.layout(); editor.focus(); }, 60);
    } else if (fallbackTextarea) {
      setTimeout(() => fallbackTextarea.focus(), 40);
    } else {
      closeBtn?.focus?.();
    }

    notifyBackend("/api/door/open", { level: currentFloorNum, door_type: currentDoorType });
    onRadio?.("marcus", `Elevator terminal live — ${ch.category}. Beat the clock and submit clean Python.`);
    startTimer();
  }

  function close() {
    cancelPending();
    stopTimer();
    overlay.classList.add("hidden");
    returnFocusEl?.focus?.({ preventScroll: true });
    returnFocusEl = null;
  }

  function bindBtn(el, fn) {
    if (!el) return;
    el.addEventListener("pointerenter", () => onUiHover?.(), { passive: true });
    el.addEventListener("click", () => { onUiClick?.(); fn(); });
  }

  bindBtn(tabPy, () => switchTab("py"));
  bindBtn(tabCsv, () => switchTab("csv"));
  bindBtn(tabExp, () => switchTab("exp"));
  bindBtn(treePy, () => switchTab("py"));
  bindBtn(treeCsv, () => switchTab("csv"));
  bindBtn(treeExp, () => switchTab("exp"));
  bindBtn(runBtn, () => handleRun(false));
  bindBtn(submitBtn, () => handleRun(true));
  bindBtn(resetBtn, () => {
    if (!activeChallenge || locked || !editorReady) return;
    setCode(activeChallenge.starterCode);
    saveCurrentProgress();
    consoleEl.innerHTML = `<div class="con-muted">Starter template restored.</div>`;
  });
  bindBtn(hintBtn, () => {
    const willOpen = hintBox.classList.contains("hidden");
    hintBox.classList.toggle("hidden", !willOpen);
    if (hintBtn) {
      hintBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      hintBtn.textContent = willOpen ? "Hide Arjun Hint" : "Show Arjun Hint";
    }
  });
  bindBtn(briefToggle, () => {
    const collapsed = briefPane?.classList.toggle("collapsed");
    briefToggle?.setAttribute("aria-expanded", collapsed ? "false" : "true");
  });
  bindBtn(closeBtn, handleCloseRequest);

  // Arrow-key navigation across editor tablist
  const tabBtns = [tabPy, tabCsv, tabExp].filter(Boolean);
  const tabKeys = ["py", "csv", "exp"];
  tabBtns.forEach((btn, idx) => {
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        const nextIdx =
          e.key === "Home"
            ? 0
            : e.key === "End"
            ? tabBtns.length - 1
            : (idx + (e.key === "ArrowRight" ? 1 : -1) + tabBtns.length) % tabBtns.length;
        switchTab(tabKeys[nextIdx]);
        tabBtns[nextIdx].focus();
      }
    });
  });

  // Focus trap + Esc close + Ctrl+Enter outside editor
  window.addEventListener("keydown", (e) => {
    if (!isOpen()) return;
    if (e.key === "Tab") {
      const focusables = Array.from(overlay.querySelectorAll(FOCUSABLE_SEL)).filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (locked) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      handleCloseRequest();
    } else if (
      (e.ctrlKey || e.metaKey) &&
      e.key === "Enter" &&
      !editor?.hasTextFocus?.() &&
      document.activeElement !== fallbackTextarea
    ) {
      e.preventDefault();
      handleRun(Boolean(e.shiftKey));
    }
  });

  return {
    open,
    close,
    isOpen,
    pauseTimer: () => stopTimer(),
    cancelPending,
    resetChallengeProgress,
    resetChallenge: resetChallengeProgress,
  };
}
