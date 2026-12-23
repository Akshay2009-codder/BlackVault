// 5 Unique Python Coding Challenges — Real Monaco Code Editor Panel (5F → 1F)
// Exact BlackVault coding terminal experience for unlocking each floor's Lift Security Door.

let monacoReady = false;
let monacoEditor = null;
const drafts = {};

export const FLOOR_PUZZLES = [
  {
    floor: 5,
    code: "5F",
    tab: "master_control.py",
    dept: "Executive & Master Control",
    title: "Master Clearance Validator",
    brief: "Write validate_clearance(score, key) to return True only when score >= 90 and key == 'KD-91', otherwise False.",
    hint: "if score >= 90 and key == 'KD-91': return True\nreturn False",
    cols: ["score", "key", "expected"],
    rows: [[94, "KD-91", "True"], [82, "KD-91", "False"], [96, "KD-12", "False"]],
    starter: `# 5F · Executive & Master Control
def validate_clearance(score, key):
    # TODO: Return True when score >= 90 and key == "KD-91"
    pass
`,
    validate(src) {
      const c = stripComments(src);
      const issues = [];
      if (!/90/.test(c)) issues.push("Check threshold score >= 90.");
      if (!/KD-91/.test(c)) issues.push('Verify key == "KD-91".');
      if (!/return\s+/.test(c)) issues.push("Return True / False from the function.");
      return issues;
    },
  },
  {
    floor: 4,
    code: "4F",
    tab: "cyber_anomaly.py",
    dept: "Cybersecurity & Server Ops",
    title: "Overheating & Intrusion Spike Filter",
    brief: "Complete detect_spikes(temps, max_safe=80.0) to isolate readings strictly greater than max_safe.",
    hint: "Use boolean indexing: return temps[temps > max_safe]",
    cols: ["sensor", "temp_c", "status"],
    rows: [["S1", 42.0, "OK"], ["S3", 95.0, "SPIKE"], ["S5", 88.4, "SPIKE"]],
    starter: `# 4F · Cybersecurity & Server Ops
import numpy as np
temps = np.array([42.0, 45.5, 95.0, 43.2, 88.4, 41.0])

def detect_spikes(temps, max_safe=80.0):
    # TODO: Return temps[temps > max_safe]
    pass
`,
    validate(src) {
      const c = stripComments(src);
      const issues = [];
      if (!c.includes(">")) issues.push("Filter values using > max_safe.");
      if (!/return\s+/.test(c)) issues.push("Return the filtered spikes.");
      return issues;
    },
  },
  {
    floor: 3,
    code: "3F",
    tab: "ai_normalize.py",
    dept: "AI & Data Research",
    title: "Min-Max Feature Scaling",
    brief: "Complete normalize_features(data) to scale raw research values into the [0.0, 1.0] range.",
    hint: "return (data - np.min(data)) / (np.max(data) - np.min(data))",
    cols: ["id", "raw_val", "scaled"],
    rows: [[1, 10.0, 0.0], [2, 30.0, 0.22], [4, 100.0, 1.0]],
    starter: `# 3F · AI & Data Research
import numpy as np
raw = np.array([10.0, 30.0, 60.0, 100.0])

def normalize_features(data):
    # TODO: Return (data - np.min(data)) / (np.max(data) - np.min(data))
    pass
`,
    validate(src) {
      const c = stripComments(src);
      const issues = [];
      if (!(c.includes("min") && c.includes("max")) && !c.includes("MinMaxScaler")) {
        issues.push("Use np.min(data) and np.max(data) (or MinMaxScaler).");
      }
      if (!/return\s+/.test(c)) issues.push("Return the normalized array.");
      return issues;
    },
  },
  {
    floor: 2,
    code: "2F",
    tab: "dev_clean_data.py",
    dept: "Software Development",
    title: "Data Cleaning Pipeline",
    brief: "Complete clean_data(records): skip None rows, clamp negative salary to 0, and .strip() name whitespace.",
    hint: "if row is None: continue  ->  max(0, row['salary'])  ->  row['name'].strip()",
    cols: ["name", "salary", "dept"],
    rows: [["  Alice  ", 75000, "Eng"], ["None", "(skip)", "—"], ["Bob", -500, "Ops"]],
    starter: `# 2F · Software Development
def clean_data(records):
    cleaned = []
    # TODO: loop through records, skip None, clamp salary < 0 to 0, strip name
    return cleaned
`,
    validate(src) {
      const c = stripComments(src);
      const issues = [];
      if (!/None/.test(c)) issues.push("Filter out None records (if row is None: continue).");
      if (!c.includes("0") && !c.includes("max(")) issues.push("Clamp negative salaries to 0.");
      if (!c.includes(".strip(")) issues.push("Trim whitespace using .strip().");
      if (!/return\s+/.test(c)) issues.push("Return the cleaned list.");
      return issues;
    },
  },
  {
    floor: 1,
    code: "1F",
    tab: "access_accuracy.py",
    dept: "Reception & Corporate Ops",
    title: "Final Verification Accuracy",
    brief: "Complete calculate_accuracy(y_true, y_pred) to return the fraction of matching security labels.",
    hint: "return np.mean(y_true == y_pred)",
    cols: ["sample", "y_true", "y_pred"],
    rows: [[1, 1, 1], [4, 1, 0], [6, 1, 1]],
    starter: `# 1F · Reception & Corporate Ops
import numpy as np
y_true = np.array([1, 0, 1, 1, 0, 1])
y_pred = np.array([1, 0, 1, 0, 0, 1])

def calculate_accuracy(y_true, y_pred):
    # TODO: Return np.mean(y_true == y_pred)
    pass
`,
    validate(src) {
      const c = stripComments(src);
      const issues = [];
      if (!c.includes("==") && !c.includes("accuracy_score")) issues.push("Compare y_true == y_pred (or use accuracy_score).");
      if (!/return\s+/.test(c)) issues.push("Return the computed accuracy score.");
      return issues;
    },
  },
];

function stripComments(src) {
  const noC = String(src || "").replace(/#.*$/gm, "");
  const idx = noC.indexOf("def ");
  return idx >= 0 ? noC.slice(idx) : noC;
}

function initMonaco() {
  if (monacoReady) return Promise.resolve();
  return new Promise((resolve) => {
    if (typeof window.require === "undefined") { resolve(); return; }
    window.require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs" } });
    window.require(["vs/editor/editor.main"], () => {
      window.monaco.editor.defineTheme("blackvault-obsidian", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "comment", foreground: "7C7C7C", fontStyle: "italic" },
          { token: "keyword", foreground: "FFD400", fontStyle: "bold" },
          { token: "string", foreground: "A3E635" },
          { token: "number", foreground: "FFBA42" },
          { token: "identifier", foreground: "F2EDE4" },
        ],
        colors: {
          "editor.background": "#0E0E0E",
          "editor.foreground": "#F2EDE4",
          "editor.lineHighlightBackground": "#161616",
          "editorCursor.foreground": "#FFD400",
          "editor.selectionBackground": "#FFD40038",
        },
      });
      monacoReady = true;
      resolve();
    });
  });
}

export async function renderPuzzleModal(floorNum, container, onSolved, onClose) {
  const puzzle = FLOOR_PUZZLES.find((p) => p.floor === floorNum);
  if (!puzzle) return;
  let attemptsLeft = 3;

  // Dispose any old editor instance safely when reopening
  if (monacoEditor) {
    try { monacoEditor.dispose(); } catch {}
    monacoEditor = null;
  }

  container.innerHTML = `
    <div class="ide-window">
      <div class="ide-titlebar">
        <div class="ide-titlebar-left">
          <div class="ide-dots" aria-hidden="true">
            <span class="dot red"></span><span class="dot yellow"></span><span class="dot green"></span>
          </div>
          <div class="ide-brand"><span>BLACK<span class="bv-yellow">VAULT</span></span></div>
          <div class="ide-tab">${puzzle.tab}</div>
        </div>
        <div class="ide-meta">
          <span id="hq-ide-attempts">Trials: ${attemptsLeft} / 3</span>
          <button type="button" id="hq-pz-close" title="Close (Esc)">&times;</button>
        </div>
      </div>

      <div class="ide-body">
        <div class="ide-left">
          <div class="tiered-steps-bar">
            <div class="step-chip active"><span class="chip-num">${puzzle.code}</span><span class="chip-label">${puzzle.dept}</span></div>
            <button type="button" class="ide-ghost-btn" id="hq-pz-hint">Hint</button>
          </div>
          <div class="panel-section-label">Challenge Brief</div>
          <div class="problem-statement">
            <div class="ps-heading">${puzzle.title}</div>
            <p class="ps-summary">${puzzle.brief}</p>
          </div>
          <div class="terminal-hint hidden" id="hq-pz-hint-text">Hint: ${puzzle.hint}</div>

          <div class="dataset-panel">
            <div class="dataset-panel-header"><span class="dataset-panel-title">Dataset Preview</span><span class="dataset-chip">Python 3</span></div>
            <div class="table-scroll-container">
              <table id="dataset-table">
                <thead><tr>${puzzle.cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
                <tbody>${puzzle.rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="ide-right">
          <div class="editor-toolbar">
            <span class="editor-lang-pill"><span class="lang-dot"></span>Python 3</span>
            <button type="button" class="ide-ghost-btn" id="hq-reset-code">Reset Code</button>
            <span class="editor-shortcut-hint"><kbd>Ctrl</kbd>+<kbd>↵</kbd> Run · <kbd>Esc</kbd> Close</span>
          </div>
          <div id="hq-code-mount" style="flex:1;min-height:220px;"></div>
          <div class="ide-console">
            <div class="ide-console-header"><span class="ide-console-title">Console Output</span><span class="console-live-tag">Security Gate</span></div>
            <div id="hq-ide-out"><div class="console-line info"><span class="console-tag hint">READY</span>Write your Python solution and click Run &amp; Unlock Door.</div></div>
          </div>
          <div class="ide-action-bar">
            <button type="button" class="primary-btn" id="hq-ide-run">▶ Run &amp; Unlock Security Door (Ctrl+Enter)</button>
          </div>
        </div>
      </div>
    </div>
  `;

  await initMonaco();
  const mount = container.querySelector("#hq-code-mount");
  const initialCode = drafts[floorNum] ?? puzzle.starter;

  const getCode = () => (monacoEditor ? monacoEditor.getValue() : (container.querySelector("#hq-fallback-ta")?.value || ""));
  const setCode = (val) => {
    if (monacoEditor) monacoEditor.setValue(val);
    else { const ta = container.querySelector("#hq-fallback-ta"); if (ta) ta.value = val; }
  };

  const runCheck = () => {
    const code = getCode();
    drafts[floorNum] = code;
    const issues = puzzle.validate(code);
    const out = container.querySelector("#hq-ide-out");
    if (issues.length === 0) {
      const stars = Math.max(1, attemptsLeft);
      if (out) out.innerHTML += `<div class="console-line success"><span class="console-tag ok">PASS</span>Verified (${stars}/3 stars). Unlocking ${puzzle.code} Lift Security Door…</div>`;
      setTimeout(() => {
        if (monacoEditor) { try { monacoEditor.dispose(); } catch {} monacoEditor = null; }
        onSolved(floorNum, stars);
      }, 550);
    } else {
      attemptsLeft = Math.max(0, attemptsLeft - 1);
      const att = container.querySelector("#hq-ide-attempts");
      if (att) att.textContent = `Trials: ${attemptsLeft} / 3`;
      if (out) out.innerHTML += `<div class="console-line error"><span class="console-tag fail">FIX</span>${issues.join(" ")}</div>`;
      if (attemptsLeft <= 1) container.querySelector("#hq-pz-hint-text")?.classList.remove("hidden");
    }
  };

  if (monacoReady && window.monaco && mount) {
    monacoEditor = window.monaco.editor.create(mount, {
      value: initialCode,
      language: "python",
      theme: "blackvault-obsidian",
      fontSize: 14,
      lineHeight: 22,
      fontFamily: "'JetBrains Mono', monospace",
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      padding: { top: 14 },
    });
    monacoEditor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.Enter, runCheck);
    requestAnimationFrame(() => { monacoEditor?.layout(); monacoEditor?.focus(); });
  } else if (mount) {
    mount.innerHTML = `<textarea id="hq-fallback-ta" class="fallback-editor">${initialCode}</textarea>`;
  }

  container.querySelector("#hq-ide-run")?.addEventListener("click", runCheck);
  container.querySelector("#hq-reset-code")?.addEventListener("click", () => { drafts[floorNum] = puzzle.starter; setCode(puzzle.starter); });
  container.querySelector("#hq-pz-hint")?.addEventListener("click", () => container.querySelector("#hq-pz-hint-text")?.classList.remove("hidden"));
  container.querySelector("#hq-pz-close")?.addEventListener("click", () => {
    drafts[floorNum] = getCode();
    if (monacoEditor) { try { monacoEditor.dispose(); } catch {} monacoEditor = null; }
    onClose();
  });
}
