// Safe Client-Side Python Subset Interpreter (Zero eval / Zero new Function)
// Supports real Python code execution for ML/NumPy/Pandas/Evaluation authentication tasks,
// strict module whitelisting, stdout capture, step limits & structured test diffs.

const ALLOWED_MODULES = new Set([
  "math", "numpy", "np", "pandas", "pd", "sklearn", "sklearn.metrics", "statistics",
]);

const BLOCKED_IDENTIFIERS = new Set([
  "os", "sys", "subprocess", "socket", "urllib", "requests", "http", "shutil", "pathlib",
  "open", "eval", "exec", "compile", "__import__", "globals", "locals", "vars", "getattr",
  "setattr", "delattr", "input", "breakpoint", "ctypes", "pickle",
]);

const MAX_STEPS = 45000;
const MAX_STR_LEN = 100000;
const MAX_CALL_DEPTH = 64;
const BLOCKED_PROPS = new Set(["__proto__", "constructor", "prototype"]);
const KW_TAG = Symbol("pyKwargs");

function isKwBag(x) {
  return Boolean(x && typeof x === "object" && x[KW_TAG]);
}

function splitCallArgs(rawArgs) {
  const arr = Array.isArray(rawArgs) ? rawArgs : Array.from(rawArgs);
  if (arr.length && isKwBag(arr[arr.length - 1])) {
    return { pos: arr.slice(0, -1), kw: arr[arr.length - 1] };
  }
  return { pos: arr, kw: {} };
}

function pyRound(val, d = 0) {
  if (typeof val !== "number" || Number.isNaN(val)) return NaN;
  if (!Number.isFinite(val)) return val;
  const digits = Number.isFinite(d) ? Math.trunc(d) : 0;
  const f = 10 ** digits;
  // Scale with tiny IEEE-754 drift nudge so values like 1.005 round cleanly, then Python banker's (half-to-even)
  const scaled = val * f;
  const sign = scaled < 0 ? -1 : 1;
  const absScaled = Math.abs(scaled);
  const floor = Math.floor(absScaled);
  const frac = absScaled - floor;
  const eps = 1e-9 * Math.max(1, absScaled);
  let rounded;
  if (Math.abs(frac - 0.5) <= eps) {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  } else {
    rounded = Math.round(absScaled);
  }
  const res = (sign * rounded) / f;
  return Object.is(res, -0) ? 0 : res;
}

function deepClone(v) {
  if (v === null || typeof v !== "object") return v;
  if (v instanceof PyDataFrame) return v.copy();
  if (v instanceof PySeries) return new PySeries(v._data.map(deepClone), v.name);
  if (v instanceof PyArray) return new PyArray(v._data.map(deepClone));
  if (Array.isArray(v)) return v.map(deepClone);
  const out = {};
  for (const [k, val] of Object.entries(v)) out[k] = deepClone(val);
  return out;
}

class PyError extends Error {
  constructor(msg, type = "RuntimeError") {
    super(`${type}: ${msg}`);
    this.pyType = type;
  }
}

class ReturnSignal {
  constructor(val) { this.val = val; }
}
class BreakSignal {}
class ContinueSignal {}

// Minimal vectorized NumPy-like array wrapper for real NumPy expressions
class PyArray {
  constructor(data) {
    this._data = Array.isArray(data) ? data.map((v) => (Array.isArray(v) ? [...v] : v)) : [data];
    this.isArray = true;
    this.size = this._data.length;
    this.shape = [this._data.length];
    this.ndim = 1;
  }
  min() { return Math.min(...this._data.map(Number)); }
  max() { return Math.max(...this._data.map(Number)); }
  sum() { return this._data.reduce((a, b) => a + Number(b), 0); }
  mean() { return this._data.length ? this.sum() / this._data.length : NaN; }
  std() {
    if (!this._data.length) return NaN;
    const m = this.mean();
    return Math.sqrt(this._data.reduce((s, v) => s + (Number(v) - m) ** 2, 0) / this._data.length);
  }
  var() { return this.std() ** 2; }
  round() {
    const { pos, kw } = splitCallArgs(Array.from(arguments));
    const digits = kw.decimals ?? kw.ndigits ?? pos[0] ?? 0;
    return new PyArray(this._data.map((v) => pyRound(Number(v), digits)));
  }
  tolist() { return this._data.map((v) => (v instanceof PyArray ? v.tolist() : v)); }
  copy() { return new PyArray(this._data); }
}

// Minimal DataFrame-like wrapper for real Pandas-style filtering & column operations
class PyDataFrame {
  constructor(rows) {
    if (Array.isArray(rows)) {
      this._rows = rows.map((r) => ({ ...r }));
    } else if (rows && typeof rows === "object") {
      const cols = Object.keys(rows);
      const len = cols.length ? (rows[cols[0]]?.length || 0) : 0;
      this._rows = [];
      for (let i = 0; i < len; i++) {
        const obj = {};
        cols.forEach((c) => { obj[c] = rows[c][i]; });
        this._rows.push(obj);
      }
    } else {
      this._rows = [];
    }
    this.columns = this._rows.length ? Object.keys(this._rows[0]) : [];
    this.shape = [this._rows.length, this.columns.length];
    this.empty = this._rows.length === 0;
    this.isDataFrame = true;
  }
  get(key) {
    if (key instanceof PyArray) key = key._data;
    if (key instanceof PySeries) key = key._data;
    if (Array.isArray(key) && key.every((v) => typeof v === "boolean")) {
      return new PyDataFrame(this._rows.filter((_, i) => key[i]));
    }
    if (Array.isArray(key) && key.every((v) => typeof v === "string")) {
      return new PyDataFrame(this._rows.map((r) => {
        const o = {};
        key.forEach((k) => { o[k] = r[k]; });
        return o;
      }));
    }
    if (typeof key === "string") {
      return new PySeries(this._rows.map((r) => r[key]), key);
    }
    throw new PyError(`Unsupported DataFrame index: ${String(key)}`, "KeyError");
  }
  set(key, val) {
    const arr = val instanceof PySeries || val instanceof PyArray ? val._data : Array.isArray(val) ? val : null;
    this._rows.forEach((r, i) => { r[key] = arr ? arr[i] : val; });
    if (!this.columns.includes(key)) this.columns.push(key);
    this.shape = [this._rows.length, this.columns.length];
    this.empty = this._rows.length === 0;
  }
  dropna(subset = null) {
    const cols = subset ? (Array.isArray(subset) ? subset : [subset]) : this.columns;
    return new PyDataFrame(this._rows.filter((r) => cols.every((c) => r[c] !== null && r[c] !== undefined && !Number.isNaN(r[c]))));
  }
  fillna(val) {
    return new PyDataFrame(this._rows.map((r) => {
      const o = { ...r };
      Object.keys(o).forEach((k) => { if (o[k] === null || o[k] === undefined) o[k] = val; });
      return o;
    }));
  }
  copy() { return new PyDataFrame(this._rows); }
  to_dict() { return this._rows.map((r) => ({ ...r })); }
  sort_values(col, ascending = true) {
    const copy = [...this._rows].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (ascending ? 1 : -1));
    return new PyDataFrame(copy);
  }
  head(n = 5) { return new PyDataFrame(this._rows.slice(0, n)); }
}

class PySeries {
  constructor(data, name = "") {
    this._data = [...data];
    this.name = name;
    this.empty = this._data.length === 0;
    this.isSeries = true;
  }
  mean() {
    const nums = this._data.filter((v) => typeof v === "number" && !Number.isNaN(v));
    if (!nums.length) return NaN; // Matches real Pandas: empty Series mean() is NaN
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  }
  sum() { return this._data.reduce((a, b) => a + (Number(b) || 0), 0); }
  min() { return Math.min(...this._data.filter((v) => typeof v === "number")); }
  max() { return Math.max(...this._data.filter((v) => typeof v === "number")); }
  std() {
    const nums = this._data.filter((v) => typeof v === "number" && !Number.isNaN(v));
    if (!nums.length) return NaN;
    const m = nums.reduce((a, b) => a + b, 0) / nums.length;
    return Math.sqrt(nums.reduce((s, v) => s + (v - m) ** 2, 0) / nums.length);
  }
  round() {
    const { pos, kw } = splitCallArgs(Array.from(arguments));
    const digits = kw.decimals ?? kw.ndigits ?? pos[0] ?? 0;
    return new PySeries(this._data.map((v) => (typeof v === "number" ? pyRound(v, digits) : v)), this.name);
  }
  tolist() { return [...this._data]; }
  count() { return this._data.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)).length; }
  dropna() { return new PySeries(this._data.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)), this.name); }
  fillna(v) { return new PySeries(this._data.map((x) => (x === null || x === undefined ? v : x)), this.name); }
  mapOp(fn) { return this._data.map(fn); }
}

// ── Built-in Safe Scientific Libraries ──────────────────────────────────────
const toArr = (x) => {
  if (x instanceof PySeries || x instanceof PyArray) return x._data;
  if (Array.isArray(x)) return x;
  return [x];
};

const isVec = (x) => x instanceof PySeries || x instanceof PyArray;

const SAFE_MATH = {
  pi: Math.PI,
  e: Math.E,
  exp: Math.exp,
  log: Math.log,
  sqrt: Math.sqrt,
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
};

const SAFE_NP = {
  array: (x) => new PyArray(toArr(x)),
  mean: (x) => { const a = toArr(x).map(Number); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN; },
  sum: (x) => toArr(x).reduce((s, v) => s + Number(v), 0),
  min: (x) => Math.min(...toArr(x).map(Number)),
  max: (x) => Math.max(...toArr(x).map(Number)),
  std: (x) => {
    const a = toArr(x).map(Number);
    if (!a.length) return NaN;
    const m = a.reduce((s, v) => s + v, 0) / a.length;
    return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
  },
  var: (x) => SAFE_NP.std(x) ** 2,
  median: (x) => {
    const a = [...toArr(x).map(Number)].sort((u, v) => u - v);
    if (!a.length) return NaN;
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  },
  round: (...raw) => {
    const { pos, kw } = splitCallArgs(raw);
    const x = pos[0];
    const d = kw.decimals ?? kw.ndigits ?? pos[1] ?? 0;
    if (x instanceof PyArray) return new PyArray(x._data.map((v) => pyRound(Number(v), d)));
    if (x instanceof PySeries) return new PySeries(x._data.map((v) => pyRound(Number(v), d)), x.name);
    if (Array.isArray(x)) return x.map((v) => pyRound(Number(v), d));
    return pyRound(Number(x), d);
  },
  exp: (x) => (x instanceof PyArray ? new PyArray(x._data.map(Math.exp)) : Array.isArray(x) ? x.map(Math.exp) : x instanceof PySeries ? new PySeries(x._data.map(Math.exp)) : Math.exp(x)),
  log: (x) => (x instanceof PyArray ? new PyArray(x._data.map(Math.log)) : Array.isArray(x) ? x.map(Math.log) : x instanceof PySeries ? new PySeries(x._data.map(Math.log)) : Math.log(x)),
  sqrt: (x) => (x instanceof PyArray ? new PyArray(x._data.map(Math.sqrt)) : Array.isArray(x) ? x.map(Math.sqrt) : x instanceof PySeries ? new PySeries(x._data.map(Math.sqrt)) : Math.sqrt(x)),
  abs: (x) => (x instanceof PyArray ? new PyArray(x._data.map(Math.abs)) : Array.isArray(x) ? x.map(Math.abs) : x instanceof PySeries ? new PySeries(x._data.map(Math.abs)) : Math.abs(x)),
  clip: (x, lo, hi) => (x instanceof PyArray ? new PyArray(x._data.map((v) => Math.max(lo, Math.min(hi, v)))) : Array.isArray(x) ? x.map((v) => Math.max(lo, Math.min(hi, v))) : Math.max(lo, Math.min(hi, x))),
  dot: (a, b) => toArr(a).reduce((s, v, i) => s + v * toArr(b)[i], 0),
  zeros: (n) => new PyArray(new Array(Number(n)).fill(0)),
  ones: (n) => new PyArray(new Array(Number(n)).fill(1)),
  arange: (a, b, step = 1) => {
    const start = b === undefined ? 0 : a;
    const end = b === undefined ? a : b;
    const out = [];
    for (let v = start; step > 0 ? v < end : v > end; v += step) out.push(v);
    return new PyArray(out);
  },
  argmax: (x) => { const a = toArr(x); let mi = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[mi]) mi = i; return mi; },
  argmin: (x) => { const a = toArr(x); let mi = 0; for (let i = 1; i < a.length; i++) if (a[i] < a[mi]) mi = i; return mi; },
  where: (cond, a, b) => {
    const aa = isVec(a) || Array.isArray(a) ? toArr(a) : null;
    const bb = isVec(b) || Array.isArray(b) ? toArr(b) : null;
    return new PyArray(toArr(cond).map((c, i) => (c ? (aa ? aa[i] : a) : (bb ? bb[i] : b))));
  },
};

const SAFE_STATISTICS = {
  mean: SAFE_NP.mean,
  median: SAFE_NP.median,
  stdev: (x) => {
    const a = toArr(x).map(Number);
    if (a.length < 2) return NaN;
    const m = a.reduce((s, v) => s + v, 0) / a.length;
    return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
  },
  variance: (x) => SAFE_STATISTICS.stdev(x) ** 2,
};

const SAFE_PD = {
  DataFrame: (rows) => new PyDataFrame(rows),
  Series: (arr, name = "") => new PySeries(toArr(arr), name),
};

function cmCounts(yt, yp) {
  const a = toArr(yt);
  const b = toArr(yp);
  let tn = 0, fp = 0, fn = 0, tp = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === 0 && b[i] === 0) tn++;
    else if (a[i] === 0 && b[i] === 1) fp++;
    else if (a[i] === 1 && b[i] === 0) fn++;
    else if (a[i] === 1 && b[i] === 1) tp++;
  }
  return { tn, fp, fn, tp };
}

const SAFE_SKLEARN_METRICS = {
  accuracy_score: (...raw) => {
    const { pos } = splitCallArgs(raw);
    const a = toArr(pos[0]); const b = toArr(pos[1]);
    if (!a.length) return 0;
    let ok = 0;
    for (let i = 0; i < a.length; i++) if (a[i] === b[i]) ok++;
    return ok / a.length;
  },
  confusion_matrix: (...raw) => {
    const { pos } = splitCallArgs(raw);
    const { tn, fp, fn, tp } = cmCounts(pos[0], pos[1]);
    return [[tn, fp], [fn, tp]];
  },
  precision_score: (...raw) => {
    const { pos, kw } = splitCallArgs(raw);
    const { tp, fp } = cmCounts(pos[0], pos[1]);
    if (tp + fp === 0) return kw.zero_division ?? 0;
    return tp / (tp + fp);
  },
  recall_score: (...raw) => {
    const { pos, kw } = splitCallArgs(raw);
    const { tp, fn } = cmCounts(pos[0], pos[1]);
    if (tp + fn === 0) return kw.zero_division ?? 0;
    return tp / (tp + fn);
  },
  f1_score: (...raw) => {
    const { pos, kw } = splitCallArgs(raw);
    const { tp, fp, fn } = cmCounts(pos[0], pos[1]);
    const denom = 2 * tp + fp + fn;
    if (denom === 0) return kw.zero_division ?? 0;
    return (2 * tp) / denom;
  },
};

const SAFE_SKLEARN = {
  metrics: SAFE_SKLEARN_METRICS,
};

function getModuleObj(mod) {
  if (mod === "math") return SAFE_MATH;
  if (mod === "numpy" || mod === "np") return SAFE_NP;
  if (mod === "pandas" || mod === "pd") return SAFE_PD;
  if (mod === "statistics") return SAFE_STATISTICS;
  if (mod === "sklearn") return SAFE_SKLEARN;
  if (mod === "sklearn.metrics") return SAFE_SKLEARN_METRICS;
  return null;
}

// ── Tokenizer (Python Indentation + Operators + Literals) ───────────────────
function tokenizeLine(raw) {
  const tokens = [];
  let i = 0;
  const n = raw.length;
  while (i < n) {
    const ch = raw[i];
    if (ch === " " || ch === "\t") { i++; continue; }
    if (ch === "#") break;

    // f-string / normal string
    if ((ch === "f" || ch === "F") && (raw[i + 1] === '"' || raw[i + 1] === "'")) {
      const q = raw[i + 1];
      let j = i + 2;
      let s = "";
      while (j < n && raw[j] !== q) {
        if (raw[j] === "\\" && j + 1 < n) { s += raw[j + 1]; j += 2; }
        else { s += raw[j++]; }
      }
      if (j >= n) throw new PyError("Unterminated string literal", "SyntaxError");
      tokens.push({ t: "FSTR", v: s });
      i = j + 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      let s = "";
      while (j < n && raw[j] !== q) {
        if (raw[j] === "\\" && j + 1 < n) {
          const esc = raw[j + 1];
          s += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
          j += 2;
        } else s += raw[j++];
      }
      if (j >= n) throw new PyError("Unterminated string literal", "SyntaxError");
      tokens.push({ t: "STR", v: s });
      i = j + 1;
      continue;
    }
    // Number (supports underscores and scientific notation e.g. 1e-5)
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(raw[i + 1] || ""))) {
      let j = i;
      while (j < n && /[0-9._]/.test(raw[j])) j++;
      if ((raw[j] === "e" || raw[j] === "E") && /[0-9+-]/.test(raw[j + 1] || "")) {
        j++;
        if (raw[j] === "+" || raw[j] === "-") j++;
        while (j < n && /[0-9_]/.test(raw[j])) j++;
      }
      const str = raw.slice(i, j).replace(/_/g, "");
      tokens.push({ t: "NUM", v: /[.eE]/.test(str) ? parseFloat(str) : parseInt(str, 10) });
      i = j;
      continue;
    }
    // Identifier / Keyword
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(raw[j])) j++;
      const id = raw.slice(i, j);
      if (BLOCKED_IDENTIFIERS.has(id)) {
        throw new PyError(`Security policy blocked restricted symbol '${id}'.`, "SecurityError");
      }
      tokens.push({ t: "ID", v: id });
      i = j;
      continue;
    }
    // Three- and two-character operators
    const three = raw.slice(i, i + 3);
    if (["//=", "**="].includes(three)) {
      tokens.push({ t: "OP", v: three });
      i += 3;
      continue;
    }
    const two = raw.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "//", "**", "+=", "-=", "*=", "/=", "%=", "->"].includes(two)) {
      tokens.push({ t: "OP", v: two });
      i += 2;
      continue;
    }
    // Single-character punctuation/operators
    if ("+-*/%()[]{},:.;=<>".includes(ch)) {
      tokens.push({ t: "OP", v: ch });
      i++;
      continue;
    }
    throw new PyError(`Unexpected character '${ch}'`, "SyntaxError");
  }
  return tokens;
}

function findBlockColon(toks) {
  let d = 0;
  for (let k = 0; k < toks.length; k++) {
    const tk = toks[k];
    if (tk.t === "OP" && "([{".includes(tk.v)) d++;
    else if (tk.t === "OP" && ")]}".includes(tk.v)) d = Math.max(0, d - 1);
    else if (d === 0 && tk.t === "OP" && tk.v === ":") return k;
  }
  return -1;
}

function splitTopLevelSemicolons(toks) {
  const parts = [];
  let cur = [];
  let d = 0;
  for (const tk of toks) {
    if (tk.t === "OP" && "([{".includes(tk.v)) d++;
    else if (tk.t === "OP" && ")]}".includes(tk.v)) d = Math.max(0, d - 1);
    if (d === 0 && tk.t === "OP" && tk.v === ";") {
      if (cur.length) parts.push(cur);
      cur = [];
    } else {
      cur.push(tk);
    }
  }
  if (cur.length) parts.push(cur);
  return parts;
}

// Strip standalone triple-quoted docstrings cleanly while respecting # comments and normal quotes
function stripStandaloneDocstrings(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let atLineStart = true;
  while (i < n) {
    const ch = src[i];
    if (ch === "\n") { out += "\n"; atLineStart = true; i++; continue; }
    if (ch === " " || ch === "\t") { out += ch; i++; continue; }
    if (ch === "#") {
      while (i < n && src[i] !== "\n") { out += src[i++]; }
      continue;
    }
    const tri = src.slice(i, i + 3);
    if (tri === '"""' || tri === "'''") {
      let j = i + 3;
      while (j < n && src.slice(j, j + 3) !== tri) {
        if (src[j] === "\\") j += 2;
        else j++;
      }
      const raw = src.slice(i, Math.min(n, j + 3));
      if (atLineStart) {
        // Standalone docstring statement -> preserve line numbers only
        out += "\n".repeat((raw.match(/\n/g) || []).length);
      } else {
        // Inside an expression (e.g. s = """hi"""): keep as single escaped string literal
        const inner = raw.slice(3, raw.endsWith(tri) ? -3 : undefined).replace(/\r?\n/g, "\\n").replace(/"/g, '\\"');
        out += `"${inner}"`;
      }
      i = Math.min(n, j + 3);
      atLineStart = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      out += ch; i++;
      while (i < n && src[i] !== q && src[i] !== "\n") {
        if (src[i] === "\\" && i + 1 < n) { out += src[i] + src[i + 1]; i += 2; }
        else { out += src[i++]; }
      }
      if (i < n && src[i] === q) { out += src[i++]; }
      atLineStart = false;
      continue;
    }
    out += ch; i++;
    atLineStart = false;
  }
  return out;
}

// Parse Python source into indentation-nested line blocks (joining multiline brackets)
function parseBlocks(src) {
  const cleaned = stripStandaloneDocstrings(src);
  const rawLines = cleaned.replace(/\r\n/g, "\n").split("\n");
  const logical = [];
  let buf = "";
  let bufIndent = 0;
  let bufLineNo = 1;
  let depth = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();
    if (!trimmed && depth === 0) continue;
    if (trimmed.startsWith("#") && depth === 0) continue;
    if (depth === 0) {
      bufIndent = line.search(/\S|$/);
      bufLineNo = i + 1;
      buf = trimmed;
    } else {
      buf += " " + trimmed;
    }
    let inQ = null;
    for (let k = 0; k < trimmed.length; k++) {
      const c = trimmed[k];
      if (inQ) { if (c === "\\") k++; else if (c === inQ) inQ = null; continue; }
      if (c === "#") break;
      if (c === '"' || c === "'") { inQ = c; continue; }
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth = Math.max(0, depth - 1);
    }
    if (depth === 0) {
      const toks = tokenizeLine(buf);
      if (toks.length) logical.push({ indent: bufIndent, lineNo: bufLineNo, tokens: toks });
      buf = "";
    }
  }
  if (depth !== 0) throw new PyError("Unclosed bracket or parenthesis", "SyntaxError");

  function buildSuite(idx, baseIndent) {
    const stmts = [];
    while (idx < logical.length && logical[idx].indent >= baseIndent) {
      const cur = logical[idx];
      if (cur.indent > baseIndent) throw new PyError(`Unexpected indent at line ${cur.lineNo}`, "IndentationError");
      const first = cur.tokens[0];
      const isBlockKw = first.t === "ID" && ["def", "if", "elif", "else", "for", "while"].includes(first.v);
      const colonIdx = isBlockKw ? findBlockColon(cur.tokens) : -1;
      idx++;
      if (colonIdx !== -1 && colonIdx === cur.tokens.length - 1) {
        if (idx >= logical.length || logical[idx].indent <= cur.indent) {
          throw new PyError(`Expected indented block after line ${cur.lineNo}`, "IndentationError");
        }
        const child = buildSuite(idx, logical[idx].indent);
        stmts.push({ kind: "block", header: cur.tokens.slice(0, colonIdx), body: child.stmts, lineNo: cur.lineNo });
        idx = child.idx;
      } else if (colonIdx !== -1 && colonIdx < cur.tokens.length - 1) {
        // Single-line compound statement: e.g. `if t == 1 and p == 1: tp += 1`
        const inlineStmts = splitTopLevelSemicolons(cur.tokens.slice(colonIdx + 1)).map((toks) => ({
          kind: "simple",
          tokens: toks,
          lineNo: cur.lineNo,
        }));
        stmts.push({ kind: "block", header: cur.tokens.slice(0, colonIdx), body: inlineStmts, lineNo: cur.lineNo });
      } else {
        const parts = splitTopLevelSemicolons(cur.tokens);
        for (const p of parts) stmts.push({ kind: "simple", tokens: p, lineNo: cur.lineNo });
      }
    }
    return { stmts, idx };
  }

  return logical.length ? buildSuite(0, logical[0].indent).stmts : [];
}

// ── Expression Evaluator (Recursive Descent) ────────────────────────────────
function createRuntime(stdout) {
  let steps = 0;
  const tick = () => {
    steps++;
    if (steps > MAX_STEPS) throw new PyError("Execution limit exceeded (possible infinite loop).", "TimeoutError");
  };

  function pyStr(v) {
    if (v === null || v === undefined) return "None";
    if (v === true) return "True";
    if (v === false) return "False";
    if (typeof v === "number" && Number.isNaN(v)) return "nan";
    if (v instanceof PySeries || v instanceof PyArray) return `[${v._data.map(pyStr).join(", ")}]`;
    if (v instanceof PyDataFrame) return `<DataFrame rows=${v._rows.length} cols=[${v.columns.join(", ")}]>`;
    if (Array.isArray(v)) return `[${v.map(pyStr).join(", ")}]`;
    if (typeof v === "object") {
      return `{${Object.entries(v).map(([k, val]) => `'${k}': ${pyStr(val)}`).join(", ")}}`;
    }
    return String(v);
  }

  function truthy(v) {
    if (v === null || v === undefined || v === false || v === 0 || v === "" || (typeof v === "number" && Number.isNaN(v))) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (v instanceof PySeries || v instanceof PyArray) return v._data.length > 0;
    if (v instanceof PyDataFrame) return v._rows.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  }

  function deepEq(a, b) {
    if (a instanceof PyArray && Array.isArray(b)) return deepEq(a._data, b);
    if (Array.isArray(a) && b instanceof PyArray) return deepEq(a, b._data);
    if (a instanceof PyArray && b instanceof PyArray) return deepEq(a._data, b._data);
    if (a === b) return true;
    if (typeof a === "number" && typeof b === "number") {
      if (Number.isNaN(a) || Number.isNaN(b)) return false;
      return Math.abs(a - b) < 1e-6;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((v, i) => deepEq(v, b[i]));
    }
    if (a && b && typeof a === "object" && typeof b === "object") {
      const ka = Object.keys(a); const kb = Object.keys(b);
      return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEq(a[k], b[k]));
    }
    return false;
  }

  const builtins = {
    len: (x) => {
      if (x instanceof PyDataFrame) return x._rows.length;
      if (x instanceof PySeries || x instanceof PyArray) return x._data.length;
      if (Array.isArray(x) || typeof x === "string") return x.length;
      if (x && typeof x === "object") return Object.keys(x).length;
      throw new PyError("Object has no len()", "TypeError");
    },
    sum: (...raw) => {
      const { pos, kw } = splitCallArgs(raw);
      return toArr(pos[0]).reduce((a, b) => a + b, kw.start ?? pos[1] ?? 0);
    },
    min: (...raw) => {
      const { pos } = splitCallArgs(raw);
      return Math.min(...(pos.length === 1 ? toArr(pos[0]) : pos));
    },
    max: (...raw) => {
      const { pos } = splitCallArgs(raw);
      return Math.max(...(pos.length === 1 ? toArr(pos[0]) : pos));
    },
    abs: (x) => Math.abs(x),
    round: (...raw) => {
      const { pos, kw } = splitCallArgs(raw);
      return pyRound(pos[0], kw.ndigits ?? pos[1] ?? 0);
    },
    sorted: (...raw) => {
      const { pos, kw } = splitCallArgs(raw);
      const arr = [...toArr(pos[0])];
      arr.sort((a, b) => {
        const ka = kw.key ? kw.key(a) : a;
        const kb = kw.key ? kw.key(b) : b;
        return (ka < kb ? -1 : ka > kb ? 1 : 0) * (kw.reverse ? -1 : 1);
      });
      return arr;
    },
    reversed: (x) => [...toArr(x)].reverse(),
    range: (...args) => {
      let s = 0, e = 0, st = 1;
      if (args.length === 1) e = args[0];
      else if (args.length === 2) [s, e] = args;
      else [s, e, st] = args;
      const out = [];
      for (let i = s; st > 0 ? i < e : i > e; i += st) out.push(i);
      return out;
    },
    enumerate: (...raw) => {
      const { pos, kw } = splitCallArgs(raw);
      const start = kw.start ?? pos[1] ?? 0;
      return toArr(pos[0]).map((v, i) => [start + i, v]);
    },
    zip: (...arrs) => {
      const lists = arrs.map(toArr);
      const len = Math.min(...lists.map((a) => a.length));
      const out = [];
      for (let i = 0; i < len; i++) out.push(lists.map((a) => a[i]));
      return out;
    },
    list: (x = []) => [...toArr(x)],
    tuple: (x = []) => [...toArr(x)],
    dict: (x = {}) => (Array.isArray(x) ? Object.fromEntries(x) : { ...x }),
    float: (x) => Number(x),
    int: (x) => Math.trunc(Number(x)),
    str: (x) => pyStr(x),
    bool: (x) => truthy(x),
    any: (x) => toArr(x).some(truthy),
    all: (x) => toArr(x).every(truthy),
    isinstance: (x, t) => {
      if (t === "int" || t === builtins.int) return typeof x === "number" && Number.isInteger(x);
      if (t === "float" || t === builtins.float) return typeof x === "number";
      if (t === "str" || t === builtins.str) return typeof x === "string";
      if (t === "list" || t === builtins.list) return Array.isArray(x);
      if (t === "dict" || t === builtins.dict) return Boolean(x && typeof x === "object" && !Array.isArray(x));
      return false;
    },
    print: (...args) => { stdout.push(args.map(pyStr).join(" ")); },
  };

  function getEnvVar(env, name) {
    if (Object.prototype.hasOwnProperty.call(env.vars, name)) return env.vars[name];
    if (env.parent) return getEnvVar(env.parent, name);
    if (Object.prototype.hasOwnProperty.call(builtins, name)) return builtins[name];
    throw new PyError(`name '${name}' is not defined`, "NameError");
  }

  function setEnvVar(env, name, val) {
    env.vars[name] = val;
  }

  let callDepth = 0;

  function callValue(fn, args, kwargs = {}) {
    if (typeof fn === "function") {
      if (Object.keys(kwargs).length) {
        const bag = { ...kwargs };
        bag[KW_TAG] = true;
        return fn(...args, bag);
      }
      return fn(...args);
    }
    if (fn && fn.__pyFunc) {
      if (callDepth >= MAX_CALL_DEPTH) throw new PyError("maximum recursion depth exceeded", "RecursionError");
      callDepth++;
      const child = { vars: {}, parent: fn.closure };
      try {
        fn.params.forEach((p, idx) => {
          if (Object.prototype.hasOwnProperty.call(kwargs, p.name)) child.vars[p.name] = kwargs[p.name];
          else if (idx < args.length) child.vars[p.name] = args[idx];
          else if (p.hasDefault) child.vars[p.name] = evalTokens(p.defaultTokens, fn.closure);
          else throw new PyError(`Missing required argument '${p.name}'`, "TypeError");
        });
        execSuite(fn.body, child);
      } catch (e) {
        if (e instanceof ReturnSignal) return e.val;
        throw e;
      } finally {
        callDepth--;
      }
      return null;
    }
    throw new PyError("Object is not callable", "TypeError");
  }

  function getAttr(obj, attr) {
    if (obj === null || obj === undefined) throw new PyError(`'NoneType' has no attribute '${attr}'`, "AttributeError");
    if (obj instanceof PyArray) {
      if (attr === "shape" || attr === "size" || attr === "ndim") return obj[attr];
      if (["min", "max", "sum", "mean", "std", "var", "round", "tolist", "copy"].includes(attr)) {
        return (...a) => obj[attr](...a);
      }
    }
    if (obj instanceof PyDataFrame) {
      if (attr === "columns" || attr === "shape" || attr === "empty") return obj[attr];
      if (["dropna", "fillna", "copy", "to_dict", "head"].includes(attr)) return (...a) => obj[attr](...a);
      if (attr === "sort_values") return (...raw) => {
        const { pos, kw } = splitCallArgs(raw);
        const col = kw.by ?? pos[0];
        const asc = kw.ascending ?? pos[1] ?? true;
        return obj.sort_values(col, asc);
      };
      if (obj.columns.includes(attr)) return obj.get(attr);
    }
    if (obj instanceof PySeries) {
      if (attr === "empty") return obj.empty;
      if (["mean", "sum", "min", "max", "std", "round", "tolist", "count", "dropna", "fillna"].includes(attr)) {
        return (...a) => obj[attr](...a);
      }
      if (attr === "values") return [...obj._data];
    }
    if (typeof obj === "string") {
      const makeStrip = (mode) => (chars) => {
        if (chars === undefined || chars === null) {
          return mode === "l" ? obj.trimStart() : mode === "r" ? obj.trimEnd() : obj.trim();
        }
        const set = new Set(String(chars));
        let lo = 0, hi = obj.length;
        if (mode !== "r") while (lo < hi && set.has(obj[lo])) lo++;
        if (mode !== "l") while (hi > lo && set.has(obj[hi - 1])) hi--;
        return obj.slice(lo, hi);
      };
      if (attr === "strip") return makeStrip("b");
      if (attr === "lstrip") return makeStrip("l");
      if (attr === "rstrip") return makeStrip("r");
      if (attr === "lower") return () => obj.toLowerCase();
      if (attr === "upper") return () => obj.toUpperCase();
      if (attr === "split") return (sep) => (sep === undefined ? obj.trim().split(/\s+/) : obj.split(sep));
      if (attr === "join") return (arr) => toArr(arr).join(obj);
      if (attr === "replace") return (a, b) => obj.split(a).join(b);
      if (attr === "startswith") return (p) => obj.startsWith(p);
      if (attr === "endswith") return (p) => obj.endsWith(p);
      if (attr === "title") return () => obj.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    if (Array.isArray(obj)) {
      if (attr === "append") return (v) => { obj.push(v); return null; };
      if (attr === "extend") return (v) => { obj.push(...toArr(v)); return null; };
      if (attr === "pop") return (i = -1) => obj.splice(i < 0 ? obj.length + i : i, 1)[0];
      if (attr === "copy") return () => [...obj];
      if (attr === "sort") return () => { obj.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return null; };
      if (attr === "count") return (v) => obj.filter((x) => x === v).length;
    }
    if (typeof obj === "object" && !Array.isArray(obj)) {
      if (attr === "get") return (k, def = null) => (Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : def);
      if (attr === "keys") return () => Object.keys(obj);
      if (attr === "values") return () => Object.values(obj);
      if (attr === "items") return () => Object.entries(obj);
      if (attr === "copy") return () => ({ ...obj });
      if (attr === "update") return (o) => { Object.assign(obj, o); return null; };
      if (Object.prototype.hasOwnProperty.call(obj, attr)) return obj[attr];
    }
    throw new PyError(`Object has no attribute '${attr}'`, "AttributeError");
  }

  function applyBinary(op, a, b) {
    // Vectorized Series / PyArray broadcasting for clean ML, NumPy & Pandas expressions
    if (isVec(a) || isVec(b)) {
      const aArr = isVec(a) ? a._data : null;
      const bArr = isVec(b) ? b._data : null;
      const len = aArr ? aArr.length : bArr.length;
      const out = [];
      for (let i = 0; i < len; i++) {
        out.push(applyBinary(op, aArr ? aArr[i] : a, bArr ? bArr[i] : b));
      }
      const isCmp = op === "==" || op === "!=" || op === "<" || op === "<=" || op === ">" || op === ">=";
      if (a instanceof PySeries || b instanceof PySeries) return isCmp ? out : new PySeries(out);
      return isCmp ? out : new PyArray(out);
    }
    switch (op) {
      case "+": return Array.isArray(a) && Array.isArray(b) ? [...a, ...b] : a + b;
      case "-": return a - b;
      case "*":
        if (typeof a === "string" && typeof b === "number") {
          const n = Math.max(0, Math.trunc(b));
          if (a.length * n > MAX_STR_LEN) throw new PyError(`String repetition exceeds limit (${MAX_STR_LEN} chars).`, "MemoryError");
          return a.repeat(n);
        }
        if (typeof a === "number" && typeof b === "string") {
          const n = Math.max(0, Math.trunc(a));
          if (b.length * n > MAX_STR_LEN) throw new PyError(`String repetition exceeds limit (${MAX_STR_LEN} chars).`, "MemoryError");
          return b.repeat(n);
        }
        return a * b;
      case "/": if (b === 0) throw new PyError("division by zero", "ZeroDivisionError"); return a / b;
      case "//": if (b === 0) throw new PyError("division by zero", "ZeroDivisionError"); return Math.floor(a / b);
      case "%": return a % b;
      case "**": return a ** b;
      case "==": return deepEq(a, b);
      case "!=": return !deepEq(a, b);
      case "<": return a < b;
      case "<=": return a <= b;
      case ">": return a > b;
      case ">=": return a >= b;
      case "in":
        if (Array.isArray(b)) return b.some((x) => deepEq(x, a));
        if (typeof b === "string") return b.includes(String(a));
        if (b && typeof b === "object") return Object.prototype.hasOwnProperty.call(b, a);
        return false;
      case "not in": return !applyBinary("in", a, b);
      case "is": return a === b;
      case "is not": return a !== b;
      default: throw new PyError(`Unsupported operator '${op}'`, "SyntaxError");
    }
  }

  function evalComprehension(sliceTokens, env) {
    let depth = 0;
    let forPos = -1;
    for (let k = 0; k < sliceTokens.length; k++) {
      const tk = sliceTokens[k];
      if (tk.t === "OP" && "([{".includes(tk.v)) depth++;
      else if (tk.t === "OP" && ")]}".includes(tk.v)) depth = Math.max(0, depth - 1);
      else if (depth === 0 && tk.t === "ID" && tk.v === "for") {
        forPos = k; break;
      }
    }
    if (forPos === -1) return null;

    const exprToks = sliceTokens.slice(0, forPos);
    let p = forPos + 1;
    const varNames = [];
    while (p < sliceTokens.length && !(sliceTokens[p].t === "ID" && sliceTokens[p].v === "in")) {
      if (sliceTokens[p].t === "ID") varNames.push(sliceTokens[p].v);
      p++;
    }
    if (p >= sliceTokens.length) throw new PyError("Expected 'in' in comprehension", "SyntaxError");
    const iterStart = p + 1;
    let ifPos = -1;
    depth = 0;
    for (let k = iterStart; k < sliceTokens.length; k++) {
      const tk = sliceTokens[k];
      if (tk.t === "OP" && "([{".includes(tk.v)) depth++;
      else if (tk.t === "OP" && ")]}".includes(tk.v)) depth = Math.max(0, depth - 1);
      else if (depth === 0 && tk.t === "ID" && tk.v === "if") {
        ifPos = k; break;
      }
    }
    const iterToks = sliceTokens.slice(iterStart, ifPos !== -1 ? ifPos : sliceTokens.length);
    const condToks = ifPos !== -1 ? sliceTokens.slice(ifPos + 1) : null;
    const iterVal = toArr(evalTokens(iterToks, env));
    const out = [];
    for (const item of iterVal) {
      tick();
      const cEnv = { vars: {}, parent: env };
      if (varNames.length === 1) cEnv.vars[varNames[0]] = item;
      else varNames.forEach((vn, idx) => { cEnv.vars[vn] = item[idx]; });
      if (!condToks || truthy(evalTokens(condToks, cEnv))) {
        out.push(evalTokens(exprToks, cEnv));
      }
    }
    return out;
  }

  function evalExprOrTuple(toks, env) {
    // Handles bare top-level comma tuples like `0, 0, 0, 0` in `a, b, c, d = 0, 0, 0, 0` or `return a, b`
    const parts = [];
    let cur = [];
    let d = 0;
    for (const tk of toks) {
      if (tk.t === "OP" && "([{".includes(tk.v)) d++;
      else if (tk.t === "OP" && ")]}".includes(tk.v)) d = Math.max(0, d - 1);
      if (d === 0 && tk.t === "OP" && tk.v === ",") {
        if (cur.length) parts.push(cur);
        cur = [];
      } else {
        cur.push(tk);
      }
    }
    if (cur.length) parts.push(cur);
    if (parts.length > 1) return parts.map((p) => evalTokens(p, env));
    return evalTokens(toks, env);
  }

  function evalTokens(tokens, env) {
    let pos = 0;
    const peek = (off = 0) => tokens[pos + off];
    const eat = () => tokens[pos++];
    const matchOp = (v) => peek()?.t === "OP" && peek().v === v;
    const matchId = (v) => peek()?.t === "ID" && peek().v === v;

    function parseExpr() { return parseTernary(); }

    function parseTernary() {
      const start = pos;
      let d = 0;
      let ifIdx = -1;
      let elseIdx = -1;
      for (let k = start; k < tokens.length; k++) {
        const tk = tokens[k];
        if (tk.t === "OP" && "([{".includes(tk.v)) d++;
        else if (tk.t === "OP" && ")]}".includes(tk.v)) {
          if (d === 0) break;
          d--;
        } else if (d === 0 && tk.t === "OP" && (tk.v === "," || tk.v === ":" || tk.v === "=")) {
          break;
        } else if (d === 0 && tk.t === "ID" && tk.v === "if" && ifIdx === -1) {
          ifIdx = k;
        } else if (d === 0 && tk.t === "ID" && tk.v === "else" && ifIdx !== -1) {
          elseIdx = k;
          break;
        }
      }
      if (ifIdx !== -1 && elseIdx !== -1) {
        const trueToks = tokens.slice(start, ifIdx);
        const condToks = tokens.slice(ifIdx + 1, elseIdx);
        let endIdx = elseIdx + 1;
        let dd = 0;
        while (endIdx < tokens.length) {
          const tk = tokens[endIdx];
          if (tk.t === "OP" && "([{".includes(tk.v)) dd++;
          else if (tk.t === "OP" && ")]}".includes(tk.v)) {
            if (dd === 0) break;
            dd--;
          } else if (dd === 0 && tk.t === "OP" && (tk.v === "," || tk.v === ":")) {
            break;
          }
          endIdx++;
        }
        const falseToks = tokens.slice(elseIdx + 1, endIdx);
        pos = endIdx;
        const cond = evalTokens(condToks, env);
        return truthy(cond) ? evalTokens(trueToks, env) : evalTokens(falseToks, env);
      }
      return parseOr();
    }

    function skipBoolOperand() {
      let d = 0;
      while (pos < tokens.length) {
        const tk = tokens[pos];
        if (tk.t === "OP" && "([{".includes(tk.v)) d++;
        else if (tk.t === "OP" && ")]}".includes(tk.v)) {
          if (d === 0) break;
          d--;
        } else if (d === 0) {
          if ((tk.t === "ID" && (tk.v === "and" || tk.v === "or" || tk.v === "if" || tk.v === "else")) || (tk.t === "OP" && (tk.v === "," || tk.v === ":"))) {
            break;
          }
        }
        pos++;
      }
    }

    function parseOr() {
      let left = parseAnd();
      while (matchId("or")) {
        eat();
        if (truthy(left)) {
          skipBoolOperand();
          while (matchId("and")) { eat(); skipBoolOperand(); }
        } else {
          left = parseAnd();
        }
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (matchId("and")) {
        eat();
        if (!truthy(left)) {
          skipBoolOperand();
        } else {
          left = parseNot();
        }
      }
      return left;
    }

    function parseNot() {
      if (matchId("not")) { eat(); return !truthy(parseNot()); }
      return parseCompare();
    }

    function parseCompare() {
      let left = parseAdd();
      const ops = [];
      const vals = [left];
      while (peek()) {
        const p = peek();
        if (p.t === "OP" && ["==", "!=", "<", "<=", ">", ">="].includes(p.v)) {
          ops.push(eat().v); vals.push(parseAdd());
        } else if (p.t === "ID" && p.v === "in") {
          ops.push(eat().v); vals.push(parseAdd());
        } else if (p.t === "ID" && p.v === "not" && peek(1)?.v === "in") {
          eat(); eat(); ops.push("not in"); vals.push(parseAdd());
        } else if (p.t === "ID" && p.v === "is") {
          eat();
          if (matchId("not")) { eat(); ops.push("is not"); }
          else ops.push("is");
          vals.push(parseAdd());
        } else break;
      }
      if (!ops.length) return left;
      if (isVec(vals[0]) && ops.length === 1) return applyBinary(ops[0], vals[0], vals[1]);
      for (let i = 0; i < ops.length; i++) {
        if (!applyBinary(ops[i], vals[i], vals[i + 1])) return false;
      }
      return true;
    }

    function parseAdd() {
      let left = parseMul();
      while (matchOp("+") || matchOp("-")) {
        const op = eat().v;
        left = applyBinary(op, left, parseMul());
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      while (matchOp("*") || matchOp("/") || matchOp("//") || matchOp("%")) {
        const op = eat().v;
        left = applyBinary(op, left, parseUnary());
      }
      return left;
    }

    function parseUnary() {
      if (matchOp("-")) {
        eat();
        const v = parseUnary();
        return isVec(v) ? applyBinary("*", -1, v) : -v;
      }
      if (matchOp("+")) { eat(); return parseUnary(); }
      return parsePow();
    }

    function parsePow() {
      const base = parsePostfix();
      if (matchOp("**")) { eat(); return applyBinary("**", base, parseUnary()); }
      return base;
    }

    function parsePostfix() {
      let obj = parsePrimary();
      while (peek()) {
        if (matchOp(".")) {
          eat();
          const attr = eat();
          if (!attr || attr.t !== "ID") throw new PyError("Expected attribute name", "SyntaxError");
          obj = getAttr(obj, attr.v);
        } else if (matchOp("(")) {
          eat();
          // Find matching ')' to support bare generator expressions like sum(1 for t, p in zip(...) if ...)
          let d = 0;
          let closeIdx = -1;
          let hasTopFor = false;
          let commaBeforeFor = false;
          for (let k = pos; k < tokens.length; k++) {
            const tk = tokens[k];
            if (tk.t === "OP" && "([{".includes(tk.v)) d++;
            else if (tk.t === "OP" && ")]}".includes(tk.v)) {
              if (d === 0 && tk.v === ")") { closeIdx = k; break; }
              d = Math.max(0, d - 1);
            } else if (d === 0) {
              if (tk.t === "ID" && tk.v === "for" && !hasTopFor) hasTopFor = true;
              else if (tk.t === "OP" && tk.v === "," && !hasTopFor) commaBeforeFor = true;
            }
          }
          if (closeIdx === -1) throw new PyError("Unclosed '('", "SyntaxError");
          if (hasTopFor && !commaBeforeFor) {
            const genVal = evalComprehension(tokens.slice(pos, closeIdx), env);
            pos = closeIdx + 1;
            obj = callValue(obj, [genVal], {});
            continue;
          }
          const args = [];
          const kwargs = {};
          while (!matchOp(")")) {
            if (!peek()) throw new PyError("Unclosed '('", "SyntaxError");
            if (peek().t === "ID" && peek(1)?.t === "OP" && peek(1).v === "=") {
              const k = eat().v; eat();
              kwargs[k] = parseExpr();
            } else {
              args.push(parseExpr());
            }
            if (matchOp(",")) eat();
          }
          eat(); // ')'
          obj = callValue(obj, args, kwargs);
        } else if (matchOp("[")) {
          eat();
          let start = null, end = null, step = null, isSlice = false;
          if (!matchOp(":")) start = parseExpr();
          if (matchOp(":")) {
            isSlice = true; eat();
            if (!matchOp(":") && !matchOp("]")) end = parseExpr();
            if (matchOp(":")) {
              eat();
              if (!matchOp("]")) step = parseExpr();
            }
          }
          if (!matchOp("]")) throw new PyError("Expected ']'", "SyntaxError");
          eat();
          if (isSlice) {
            const arr = isVec(obj) ? obj._data : obj;
            const len = arr.length;
            const st = step === null || step === undefined ? 1 : Math.trunc(Number(step));
            if (st === 0) throw new PyError("slice step cannot be zero", "ValueError");
            const out = [];
            if (st > 0) {
              let s = start === null ? 0 : Math.trunc(start);
              let e = end === null ? len : Math.trunc(end);
              if (s < 0) s = Math.max(0, len + s);
              if (e < 0) e = Math.max(0, len + e);
              s = Math.min(len, Math.max(0, s));
              e = Math.min(len, Math.max(0, e));
              for (let idx = s; idx < e; idx += st) out.push(arr[idx]);
            } else {
              let s = start === null ? len - 1 : Math.trunc(start);
              let e = end === null ? -1 : Math.trunc(end);
              if (s < 0 && start !== null) s = len + s;
              if (e < 0 && end !== null) e = len + e;
              s = Math.min(len - 1, s);
              for (let idx = s; idx > Math.max(-1, e); idx += st) out.push(arr[idx]);
            }
            obj = typeof obj === "string" ? out.join("") : obj instanceof PyArray ? new PyArray(out) : out;
          } else if (obj instanceof PyDataFrame) {
            obj = obj.get(start);
          } else if (isVec(obj)) {
            const idx = start < 0 ? obj._data.length + start : start;
            obj = obj._data[idx];
          } else if (Array.isArray(obj) || typeof obj === "string") {
            const idx = start < 0 ? obj.length + start : start;
            obj = obj[idx];
          } else if (obj && typeof obj === "object") {
            if (!Object.prototype.hasOwnProperty.call(obj, start)) throw new PyError(`KeyError: ${pyStr(start)}`, "KeyError");
            obj = obj[start];
          } else {
            throw new PyError("Object is not subscriptable", "TypeError");
          }
        } else break;
      }
      return obj;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new PyError("Unexpected end of expression", "SyntaxError");
      if (tok.t === "NUM") { eat(); return tok.v; }
      if (tok.t === "STR") { eat(); return tok.v; }
      if (tok.t === "FSTR") {
        eat();
        return tok.v.replace(/\{([^}]+)\}/g, (_, expr) => pyStr(evalTokens(tokenizeLine(expr), env)));
      }
      if (tok.t === "ID") {
        eat();
        if (tok.v === "True") return true;
        if (tok.v === "False") return false;
        if (tok.v === "None") return null;
        return getEnvVar(env, tok.v);
      }
      if (matchOp("(")) {
        eat();
        if (matchOp(")")) { eat(); return []; }
        let d = 0;
        let closeIdx = -1;
        let hasTopFor = false;
        let commaBeforeFor = false;
        for (let k = pos; k < tokens.length; k++) {
          const tk = tokens[k];
          if (tk.t === "OP" && "([{".includes(tk.v)) d++;
          else if (tk.t === "OP" && ")]}".includes(tk.v)) {
            if (d === 0 && tk.v === ")") { closeIdx = k; break; }
            d = Math.max(0, d - 1);
          } else if (d === 0) {
            if (tk.t === "ID" && tk.v === "for" && !hasTopFor) hasTopFor = true;
            else if (tk.t === "OP" && tk.v === "," && !hasTopFor) commaBeforeFor = true;
          }
        }
        if (closeIdx !== -1 && hasTopFor && !commaBeforeFor) {
          const genVal = evalComprehension(tokens.slice(pos, closeIdx), env);
          pos = closeIdx + 1;
          return genVal;
        }
        const first = parseExpr();
        if (matchOp(",")) {
          const arr = [first];
          while (matchOp(",")) {
            eat();
            if (matchOp(")")) break;
            arr.push(parseExpr());
          }
          if (!matchOp(")")) throw new PyError("Expected ')'", "SyntaxError");
          eat();
          return arr;
        }
        if (!matchOp(")")) throw new PyError("Expected ')'", "SyntaxError");
        eat();
        return first;
      }
      if (matchOp("[")) {
        eat();
        if (matchOp("]")) { eat(); return []; }
        let depth = 0;
        let endBracket = -1;
        for (let k = pos; k < tokens.length; k++) {
          const tk = tokens[k];
          if (tk.t === "OP" && "([{".includes(tk.v)) depth++;
          else if (tk.t === "OP" && ")]}".includes(tk.v)) {
            if (depth === 0 && tk.v === "]") { endBracket = k; break; }
            depth--;
          }
        }
        if (endBracket === -1) throw new PyError("Unclosed list literal", "SyntaxError");
        const compVal = evalComprehension(tokens.slice(pos, endBracket), env);
        if (compVal !== null) {
          pos = endBracket + 1;
          return compVal;
        }
        const arr = [];
        while (!matchOp("]")) {
          arr.push(parseExpr());
          if (matchOp(",")) eat();
        }
        eat();
        return arr;
      }
      if (matchOp("{")) {
        eat();
        const obj = {};
        while (!matchOp("}")) {
          const k = parseExpr();
          if (!matchOp(":")) throw new PyError("Expected ':' in dict literal", "SyntaxError");
          eat();
          const v = parseExpr();
          obj[k] = v;
          if (matchOp(",")) eat();
        }
        eat();
        return obj;
      }
      throw new PyError(`Unexpected token '${tok.v}'`, "SyntaxError");
    }

    return parseExpr();
  }

  function assignTarget(lhs, rhsVal, env) {
    if (lhs.length === 1 && lhs[0].t === "ID") {
      setEnvVar(env, lhs[0].v, rhsVal);
    } else if (lhs.length >= 4 && lhs[1].t === "OP" && lhs[1].v === "[" && lhs[lhs.length - 1].v === "]") {
      const container = evalTokens([lhs[0]], env);
      const key = evalTokens(lhs.slice(2, -1), env);
      if (container instanceof PyDataFrame) container.set(key, rhsVal);
      else if (typeof key === "string" && BLOCKED_PROPS.has(key)) {
        throw new PyError(`Security policy blocked unsafe key '${key}'.`, "SecurityError");
      } else container[key] = rhsVal;
    } else {
      const names = lhs.filter((t) => t.t === "ID").map((t) => t.v);
      const arr = isVec(rhsVal) ? rhsVal._data : rhsVal;
      names.forEach((n, idx) => setEnvVar(env, n, arr[idx]));
    }
  }

  function execSuite(stmts, env) {
    let i = 0;
    while (i < stmts.length) {
      tick();
      const s = stmts[i];
      if (s.kind === "block") {
        const kw = s.header[0].v;
        if (kw === "def") {
          const fnName = s.header[1].v;
          const openIdx = s.header.findIndex((t) => t.t === "OP" && t.v === "(");
          let closeIdx = -1;
          let d = 0;
          for (let k = openIdx; k < s.header.length; k++) {
            if (s.header[k].t === "OP" && s.header[k].v === "(") d++;
            else if (s.header[k].t === "OP" && s.header[k].v === ")") {
              d--;
              if (d === 0) { closeIdx = k; break; }
            }
          }
          const pTokens = s.header.slice(openIdx + 1, closeIdx);
          const params = [];
          let cur = [];
          d = 0;
          for (const tk of [...pTokens, { t: "OP", v: "," }]) {
            if (tk.t === "OP" && "([{".includes(tk.v)) d++;
            else if (tk.t === "OP" && ")]}".includes(tk.v)) d--;
            if (d === 0 && tk.t === "OP" && tk.v === ",") {
              if (cur.length) {
                const eqIdx = cur.findIndex((x) => x.t === "OP" && x.v === "=");
                const paramName = cur[0].v;
                if (eqIdx === -1) params.push({ name: paramName, hasDefault: false });
                else params.push({ name: paramName, hasDefault: true, defaultTokens: cur.slice(eqIdx + 1) });
              }
              cur = [];
            } else cur.push(tk);
          }
          setEnvVar(env, fnName, { __pyFunc: true, params, body: s.body, closure: env });
          i++;
        } else if (kw === "if") {
          let executed = false;
          const cond = evalTokens(s.header.slice(1), env);
          if (truthy(cond)) { execSuite(s.body, env); executed = true; }
          i++;
          while (i < stmts.length && stmts[i].kind === "block" && ["elif", "else"].includes(stmts[i].header[0].v)) {
            const br = stmts[i];
            if (!executed) {
              if (br.header[0].v === "else" || truthy(evalTokens(br.header.slice(1), env))) {
                execSuite(br.body, env); executed = true;
              }
            }
            i++;
          }
        } else if (kw === "for") {
          const inIdx = s.header.findIndex((tk) => tk.t === "ID" && tk.v === "in");
          const varNames = s.header.slice(1, inIdx).filter((t) => t.t === "ID").map((t) => t.v);
          const iter = toArr(evalTokens(s.header.slice(inIdx + 1), env));
          for (const item of iter) {
            tick();
            if (varNames.length === 1) setEnvVar(env, varNames[0], item);
            else varNames.forEach((vn, idx) => setEnvVar(env, vn, item[idx]));
            try { execSuite(s.body, env); }
            catch (e) {
              if (e instanceof ContinueSignal) continue;
              if (e instanceof BreakSignal) break;
              throw e;
            }
          }
          i++;
        } else if (kw === "while") {
          while (truthy(evalTokens(s.header.slice(1), env))) {
            tick();
            try { execSuite(s.body, env); }
            catch (e) {
              if (e instanceof ContinueSignal) continue;
              if (e instanceof BreakSignal) break;
              throw e;
            }
          }
          i++;
        } else {
          i++;
        }
      } else {
        const toks = s.tokens;
        const first = toks[0];
        if (first.t === "ID" && first.v === "pass") { i++; continue; }
        if (first.t === "ID" && first.v === "break") throw new BreakSignal();
        if (first.t === "ID" && first.v === "continue") throw new ContinueSignal();
        if (first.t === "ID" && first.v === "return") {
          const val = toks.length > 1 ? evalExprOrTuple(toks.slice(1), env) : null;
          throw new ReturnSignal(val);
        }
        // Safe whitelisted imports only (supports `import a, b as c` and `from mod import x as y`)
        if (first.t === "ID" && (first.v === "import" || first.v === "from")) {
          const lineStr = toks.map((t) => t.v).join(" ");
          if (first.v === "import") {
            const parts = [];
            let cur = [];
            for (let k = 1; k < toks.length; k++) {
              if (toks[k].t === "OP" && toks[k].v === ",") {
                if (cur.length) parts.push(cur);
                cur = [];
              } else cur.push(toks[k]);
            }
            if (cur.length) parts.push(cur);
            for (const item of parts) {
              const asIdx = item.findIndex((t) => t.t === "ID" && t.v === "as");
              const modToks = asIdx !== -1 ? item.slice(0, asIdx) : item;
              const mod = modToks.map((t) => t.v).join("");
              const alias = asIdx !== -1 ? item[asIdx + 1]?.v : modToks[0]?.v;
              if (!ALLOWED_MODULES.has(mod)) throw new PyError(`Import '${mod}' blocked by vault sandbox.`, "SecurityError");
              const lib = getModuleObj(mod);
              if (!lib) throw new PyError(`Module '${mod}' unavailable in vault sandbox.`, "ImportError");
              setEnvVar(env, alias, lib);
            }
          } else {
            const impIdx = toks.findIndex((t) => t.t === "ID" && t.v === "import");
            const mod = toks.slice(1, impIdx).map((t) => t.v).join("");
            if (!ALLOWED_MODULES.has(mod)) throw new PyError(`Import '${mod}' blocked by vault sandbox.`, "SecurityError");
            const lib = getModuleObj(mod);
            const parts = [];
            let cur = [];
            for (let k = impIdx + 1; k < toks.length; k++) {
              if (toks[k].t === "OP" && toks[k].v === ",") {
                if (cur.length) parts.push(cur);
                cur = [];
              } else cur.push(toks[k]);
            }
            if (cur.length) parts.push(cur);
            for (const item of parts) {
              const name = item[0]?.v;
              const alias = item[1]?.v === "as" ? item[2]?.v : name;
              if (lib && Object.prototype.hasOwnProperty.call(lib, name)) setEnvVar(env, alias, lib[name]);
              else throw new PyError(`Cannot import '${name}' from '${mod}' (${lineStr})`, "ImportError");
            }
          }
          i++; continue;
        }
        // Check top-level assignment / chained assignment / augmented assignment (depth 0)
        const eqPositions = [];
        let augPos = -1;
        let augOp = null;
        let d = 0;
        for (let k = 0; k < toks.length; k++) {
          const tk = toks[k];
          if (tk.t === "OP" && "([{".includes(tk.v)) d++;
          else if (tk.t === "OP" && ")]}".includes(tk.v)) d--;
          else if (d === 0 && tk.t === "OP") {
            if (tk.v === "=") eqPositions.push(k);
            else if (["+=", "-=", "*=", "/=", "%=", "//=", "**="].includes(tk.v) && augPos === -1) {
              augPos = k; augOp = tk.v;
            }
          }
        }
        if (augPos !== -1 && (!eqPositions.length || augPos < eqPositions[0])) {
          const lhs = toks.slice(0, augPos);
          const rhsVal = evalTokens(toks.slice(augPos + 1), env);
          const cur = evalTokens(lhs, env);
          const baseOp = augOp.slice(0, -1);
          const next = applyBinary(baseOp, cur, rhsVal);
          assignTarget(lhs, next, env);
        } else if (eqPositions.length > 0) {
          const rhsStart = eqPositions[eqPositions.length - 1] + 1;
          const rhsVal = evalExprOrTuple(toks.slice(rhsStart), env);
          let start = 0;
          for (const eqIdx of eqPositions) {
            assignTarget(toks.slice(start, eqIdx), rhsVal, env);
            start = eqIdx + 1;
          }
        } else {
          evalTokens(toks, env);
        }
        i++;
      }
    }
  }

  return { execSuite, callValue, getEnvVar, deepEq, pyStr };
}

export function runPythonChallenge(code, challenge, includeHidden = true) {
  const stdout = [];
  const runtime = createRuntime(stdout);
  const env = {
    vars: {
      np: SAFE_NP,
      pd: SAFE_PD,
      math: SAFE_MATH,
      statistics: SAFE_STATISTICS,
      accuracy_score: SAFE_SKLEARN_METRICS.accuracy_score,
      confusion_matrix: SAFE_SKLEARN_METRICS.confusion_matrix,
    },
    parent: null,
  };

  try {
    const stmts = parseBlocks(code);
    runtime.execSuite(stmts, env);
  } catch (err) {
    return {
      ok: false,
      stdout,
      testResults: [],
      error: err.message || String(err),
      blocked: err.pyType === "SecurityError",
    };
  }

  // Locate required target function
  let fn = null;
  try {
    fn = runtime.getEnvVar(env, challenge.fnName);
  } catch {
    return {
      ok: false,
      stdout,
      testResults: [],
      error: `Missing required function '${challenge.fnName}(...)'. Keep the function signature intact.`,
      blocked: false,
    };
  }

  const testResults = [];
  const cases = includeHidden ? challenge.tests : challenge.tests.filter((t) => !t.hidden);
  for (const tc of cases) {
    try {
      // Deep-clone args on every execution so in-place mutations never corrupt test fixtures across runs
      const preparedArgs = tc.makeArgs
        ? tc.makeArgs({ DataFrame: SAFE_PD.DataFrame, Series: SAFE_PD.Series })
        : deepClone(tc.args);
      const actual = runtime.callValue(fn, preparedArgs);
      const passed = tc.compare ? tc.compare(actual, tc.expected, runtime.deepEq) : runtime.deepEq(actual, tc.expected);
      testResults.push({
        name: tc.name,
        hidden: Boolean(tc.hidden),
        passed,
        expected: runtime.pyStr(tc.expected),
        actual: runtime.pyStr(actual),
      });
    } catch (err) {
      testResults.push({
        name: tc.name,
        hidden: Boolean(tc.hidden),
        passed: false,
        expected: runtime.pyStr(tc.expected),
        actual: err.message || String(err),
      });
    }
  }

  return {
    ok: testResults.length > 0 && testResults.every((t) => t.passed),
    stdout,
    testResults,
    error: null,
    blocked: false,
  };
}
