// Full-Screen PyCharm-Inspired Monaco Python IDE Overlay
// Supports syntax highlighting, multi-file tabs, Run Code (public tests),
// Submit (all hidden + public tests), countdown timer, attempts counter,
// terminal diffs, Marcus hints & optional backend telemetry/dialogue sync.

import { API_BASE } from "./constants.js";
import { CHALLENGES } from "./challenges.js";
import { runPythonChallenge } from "./pythonValidator.js";
import { playAuthResult } from "./audio.js";

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function createIDEController({ onSuccess, onFail, onClose, onRadio }) {
  const overlay = document.getElementById("pycharm-ide");
  const timerEl = document.getElementById("ide-timer");
  const timerRing = document.getElementById("ide-timer-ring");
  const attemptsEl = document.getElementById("ide-attempts");
  const statusEl = document.getElementById("ide-status-badge");
  const titleEl = document.getElementById("ide-challenge-title");
  const catEl = document.getElementById("ide-category-pill");
  const diffEl = document.getElementById("ide-diff-pill");
  const briefEl = document.getElementById("ide-brief");
  const hintBox = document.getElementById("ide-hint-box");
  const consoleEl = document.getElementById("ide-console");
  const tabPy = document.getElementById("ide-tab-py");
  const tabCsv = document.getElementById("ide-tab-csv");
  const tabExp = document.getElementById("ide-tab-exp");
  const runBtn = document.getElementById("ide-run-btn");
  const submitBtn = document.getElementById("ide-submit-btn");
  const resetBtn = document.getElementById("ide-reset-btn");
  const hintBtn = document.getElementById("ide-hint-btn");
  const closeBtn = document.getElementById("ide-close-btn");
  const editorHost = document.getElementById("ide-editor-host");
  const previewPre = document.getElementById("ide-preview-pre");
  const treePyLabel = document.getElementById("ide-tree-py");

  let editor = null;
  let fallbackTextarea = null;
  let monacoReady = false;
  let activeChallenge = null;
  let activeTab = "py";
  let timerSec = 150;
  let maxTimeSec = 150;
  let attemptsLeft = 3;
  let timerInterval = null;
  let locked = false;
  let currentFloorNum = 1;
  let currentDoorType = "classification";

  const savedDrafts = {};

  function getCode() {
    if (editor && monacoReady) return editor.getValue();
    return fallbackTextarea ? fallbackTextarea.value : "";
  }

  function setCode(code) {
    if (editor && monacoReady) editor.setValue(code);
    else if (fallbackTextarea) fallbackTextarea.value = code;
  }

  function ensureEditor() {
    if (editor || fallbackTextarea) return;
    if (window.require) {
      try {
        window.require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs" } });
        window.require(["vs/editor/editor.main"], () => {
          if (editor) return;
          monacoReady = true;
          try {
            window.monaco.editor.defineTheme("blackvault-obsidian", {
              base: "vs-dark",
              inherit: true,
              rules: [
                { token: "comment", foreground: "6B6B6B", fontStyle: "italic" },
                { token: "keyword", foreground: "FFD400", fontStyle: "bold" },
                { token: "string", foreground: "86EFAC" },
                { token: "number", foreground: "FDE047" },
                { token: "type", foreground: "E5E5E5" },
              ],
              colors: {
                "editor.background": "#080808",
                "editor.foreground": "#F2EDE4",
                "editorCursor.foreground": "#FFD400",
                "editor.lineHighlightBackground": "#141414",
                "editorLineNumber.foreground": "#6B6B6B",
                "editor.selectionBackground": "#FFD40030",
              },
            });
          } catch {}
          editor = window.monaco.editor.create(editorHost, {
            value: activeChallenge ? (savedDrafts[activeChallenge.id] ?? activeChallenge.starterCode) : "",
            language: "python",
            theme: "blackvault-obsidian",
            automaticLayout: true,
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 13.5,
            lineNumbers: "on",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            tabSize: 4,
            insertSpaces: true,
            renderWhitespace: "selection",
            padding: { top: 12, bottom: 12 },
          });
          editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.Enter, () => handleRun(false));
        });
        return;
      } catch {
        // fall through to textarea fallback
      }
    }
    fallbackTextarea = document.createElement("textarea");
    fallbackTextarea.className = "ide-fallback-editor";
    fallbackTextarea.spellcheck = false;
    fallbackTextarea.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const s = fallbackTextarea.selectionStart;
        const end = fallbackTextarea.selectionEnd;
        fallbackTextarea.value = fallbackTextarea.value.slice(0, s) + "    " + fallbackTextarea.value.slice(end);
        fallbackTextarea.selectionStart = fallbackTextarea.selectionEnd = s + 4;
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleRun(false);
      }
    });
    editorHost.appendChild(fallbackTextarea);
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

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function setStatus(text, kind = "pending") {
    statusEl.textContent = text;
    statusEl.className = `ide-status-badge status-${kind}`;
  }

  function updateTimerUI() {
    timerEl.textContent = formatTime(timerSec);
    const pct = Math.max(0, Math.min(1, timerSec / maxTimeSec));
    const dash = 113.1;
    if (timerRing) {
      timerRing.setAttribute("stroke-dashoffset", String((1 - pct) * dash));
      timerRing.setAttribute("stroke", timerSec <= 30 ? "#EF4444" : timerSec <= 60 ? "#F59E0B" : "#10B981");
    }
    timerEl.style.color = timerSec <= 30 ? "#FCA5A5" : "#F8FAFC";
  }

  function switchTab(tab) {
    activeTab = tab;
    [tabPy, tabCsv, tabExp].forEach((b) => b.classList.remove("active"));
    if (tab === "py") {
      tabPy.classList.add("active");
      editorHost.classList.remove("hidden");
      previewPre.classList.add("hidden");
      if (editor && monacoReady) editor.layout();
    } else {
      editorHost.classList.add("hidden");
      previewPre.classList.remove("hidden");
      if (tab === "csv") {
        tabCsv.classList.add("active");
        previewPre.textContent = activeChallenge?.datasetPreview || "";
      } else {
        tabExp.classList.add("active");
        previewPre.textContent = activeChallenge?.expectedOutput || "";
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

  function handleRun(isSubmit) {
    if (locked || !activeChallenge) return;
    switchTab("py");
    const code = getCode();
    savedDrafts[activeChallenge.id] = code;
    const res = runPythonChallenge(code, activeChallenge, isSubmit);
    renderConsole(res, isSubmit);

    if (!isSubmit) {
      setStatus(res.ok ? "DRY RUN PASSED — CLICK SUBMIT" : "CHECK OUTPUT BELOW", res.ok ? "ok" : "warn");
      return;
    }

    // Full Authentication Submit
    if (res.ok) {
      locked = true;
      stopTimer();
      playAuthResult(true);
      setStatus("ACCESS GRANTED · ELEVATOR UNLOCKED", "granted");
      consoleEl.innerHTML += `<div class="con-granted">✔ ACCESS GRANTED — ELEVATOR AUTHENTICATION VERIFIED</div>`;
      const attemptsUsed = activeChallenge.maxAttempts - attemptsLeft + 1;
      const stars = attemptsUsed === 1 ? 3 : attemptsUsed === 2 ? 2 : 1;
      notifyBackend(`/api/guard/line/attempt_passed_${stars}star`);
      setTimeout(() => {
        close();
        onSuccess?.({
          challengeId: activeChallenge.id,
          attemptsUsed,
          timeRemaining: timerSec,
          stars,
        });
      }, 1300);
    } else {
      attemptsLeft--;
      playAuthResult(false);
      attemptsEl.textContent = `ATTEMPTS REMAINING: ${attemptsLeft}`;
      notifyBackend("/api/guard/line/attempt_failed");
      if (attemptsLeft <= 0) {
        locked = true;
        stopTimer();
        setStatus("ACCESS DENIED · MISSION FAILED", "denied");
        consoleEl.innerHTML += `<div class="con-err">✖ ACCESS DENIED — ALL AUTHENTICATION ATTEMPTS EXHAUSTED</div>`;
        setTimeout(() => {
          close();
          onFail?.("ACCESS DENIED — Authentication attempts exhausted.");
        }, 1450);
      } else {
        setStatus(`VERIFICATION FAILED · ${attemptsLeft} LEFT`, "denied");
        onRadio?.("marcus", `Check the terminal diff, Ananya. ${attemptsLeft} attempt${attemptsLeft > 1 ? "s" : ""} remaining!`);
      }
    }
  }

  function open(challengeId, floorNum = 1, doorType = "classification") {
    const ch = CHALLENGES[challengeId];
    if (!ch) return;
    activeChallenge = ch;
    currentFloorNum = floorNum;
    currentDoorType = doorType;
    locked = false;
    maxTimeSec = ch.timeLimitSec;
    timerSec = ch.timeLimitSec;
    attemptsLeft = ch.maxAttempts;

    ensureEditor();
    titleEl.textContent = ch.title;
    catEl.textContent = ch.category;
    diffEl.textContent = ch.difficulty;
    tabPy.textContent = ch.tabName;
    if (treePyLabel) treePyLabel.textContent = ch.tabName;
    briefEl.innerHTML = escapeHtml(ch.brief)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br/>");
    hintBox.textContent = ch.hint;
    hintBox.classList.add("hidden");
    attemptsEl.textContent = `ATTEMPTS REMAINING: ${attemptsLeft}`;
    consoleEl.innerHTML = `<div class="con-muted">Terminal ready. Edit <strong>${escapeHtml(ch.tabName)}</strong>, click <strong>Run Code</strong> to test public inputs, then <strong>Submit</strong> to authenticate.</div>`;
    setStatus("STATUS: AUTHENTICATION PENDING", "pending");

    setCode(savedDrafts[ch.id] ?? ch.starterCode);
    switchTab("py");
    updateTimerUI();
    overlay.classList.remove("hidden");
    if (editor && monacoReady) setTimeout(() => editor.layout(), 60);

    // Optional graceful sync with existing FastAPI DB/dialogue endpoint
    notifyBackend("/api/door/open", { level: currentFloorNum, door_type: currentDoorType });
    onRadio?.("marcus", `Elevator terminal live — ${ch.category}. Beat the clock and submit clean Python.`);

    stopTimer();
    timerInterval = setInterval(() => {
      if (locked) return;
      timerSec -= 1;
      updateTimerUI();
      if (timerSec <= 0) {
        locked = true;
        stopTimer();
        playAuthResult(false);
        setStatus("ACCESS DENIED · TIMEOUT", "denied");
        consoleEl.innerHTML += `<div class="con-err">✖ ACCESS DENIED — AUTHENTICATION TIMER EXPIRED</div>`;
        setTimeout(() => {
          close();
          onFail?.("ACCESS DENIED — Elevator authentication timer expired.");
        }, 1400);
      }
    }, 1000);
  }

  function close() {
    stopTimer();
    overlay.classList.add("hidden");
  }

  // Bind controls once
  tabPy.addEventListener("click", () => switchTab("py"));
  tabCsv.addEventListener("click", () => switchTab("csv"));
  tabExp.addEventListener("click", () => switchTab("exp"));
  runBtn.addEventListener("click", () => handleRun(false));
  submitBtn.addEventListener("click", () => handleRun(true));
  resetBtn.addEventListener("click", () => {
    if (!activeChallenge || locked) return;
    delete savedDrafts[activeChallenge.id];
    setCode(activeChallenge.starterCode);
    consoleEl.innerHTML = `<div class="con-muted">Starter template restored.</div>`;
  });
  hintBtn.addEventListener("click", () => hintBox.classList.toggle("hidden"));
  closeBtn.addEventListener("click", () => {
    if (locked) return;
    close();
    onClose?.();
  });

  return {
    open,
    close,
    isOpen: () => !overlay.classList.contains("hidden"),
    pauseTimer: () => stopTimer(),
  };
}