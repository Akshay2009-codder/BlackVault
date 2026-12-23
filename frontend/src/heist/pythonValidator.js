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
    this.isDataFrame = true;
  }
  get(key) {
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
    const arr = val instanceof PySeries ? val._data : Array.isArray(val) ? val : null;
    this._rows.forEach((r, i) => { r[key] = arr ? arr[i] : val; });
    if (!this.columns.includes(key)) this.columns.push(key);
    this.shape = [this._rows.length, this.columns.length];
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
    this.isSeries = true;
  }
  mean() {
    const nums = this._data.filter((v) => typeof v === "number" && !Number.isNaN(v));
    if (!nums.length) return 0;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
  }
  sum() { return this._data.reduce((a, b) => a + (Number(b) || 0), 0); }
  min() { return Math.min(...this._data.filter((v) => typeof v === "number")); }
  max() { return Math.max(...this._data.filter((v) => typeof v === "number")); }
  tolist() { return [...this._data]; }
  count() { return this._data.filter((v) => v !== null && v !== undefined).length; }
  dropna() { return new PySeries(this._data.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)), this.name); }
  fillna(v) { return new PySeries(this._data.map((x) => (x === null || x === undefined ? v : x)), this.name); }
  mapOp(fn) { return this._data.map(fn); }
}

// ── Built-in Safe Scientific Libraries ──────────────────────────────────────
const toArr = (x) => (x instanceof PySeries ? x._data : Array.isArray(x) ? x : [x]);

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
  array: (x) => (Array.isArray(x) ? x.map((v) => (Array.isArray(v) ? [...v] : v)) : toArr(x)),
  mean: (x) => { const a = toArr(x).map(Number); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0; },
  sum: (x) => toArr(x).reduce((s, v) => s + Number(v), 0),
  min: (x) => Math.min(...toArr(x).map(Number)),
  max: (x) => Math.max(...toArr(x).map(Number)),
  std: (x) => {
    const a = toArr(x).map(Number);
    if (!a.length) return 0;
    const m = a.reduce((s, v) => s + v, 0) / a.length;
    return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
  },
  var: (x) => SAFE_NP.std(x) ** 2,
  median: (x) => {
    const a = [...toArr(x).map(Number)].sort((u, v) => u - v);
    if (!a.length) return 0;
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  },
  round: (x, d = 0) => {
    const f = 10 ** d;
    if (Array.isArray(x) || x instanceof PySeries) return toArr(x).map((v) => Math.round(v * f) / f);
    return Math.round(x * f) / f;
  },
  exp: (x) => (Array.isArray(x) ? x.map(Math.exp) : Math.exp(x)),
  log: (x) => (Array.isArray(x) ? x.map(Math.log) : Math.log(x)),
  sqrt: (x) => (Array.isArray(x) ? x.map(Math.sqrt) : Math.sqrt(x)),
  abs: (x) => (Array.isArray(x) ? x.map(Math.abs) : Math.abs(x)),
  clip: (x, lo, hi) => (Array.isArray(x) ? x.map((v) => Math.max(lo, Math.min(hi, v))) : Math.max(lo, Math.min(hi, x))),
  dot: (a, b) => toArr(a).reduce((s, v, i) => s + v * toArr(b)[i], 0),
  zeros: (n) => new Array(n).fill(0),
  ones: (n) => new Array(n).fill(1),
  arange: (a, b, step = 1) => {
    const start = b === undefined ? 0 : a;
    const end = b === undefined ? a : b;
    const out = [];
    for (let v = start; step > 0 ? v < end : v > end; v += step) out.push(v);
    return out;
  },
  argmax: (x) => { const a = toArr(x); let mi = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[mi]) mi = i; return mi; },
  argmin: (x) => { const a = toArr(x); let mi = 0; for (let i = 1; i < a.length; i++) if (a[i] < a[mi]) mi = i; return mi; },
  where: (cond, a, b) => toArr(cond).map((c, i) => (c ? (Array.isArray(a) ? a[i] : a) : (Array.isArray(b) ? b[i] : b))),
};

const SAFE_PD = {
  DataFrame: (rows) => new PyDataFrame(rows),
  Series: (arr, name = "") => new PySeries(arr, name),
};

const SAFE_SKLEARN_METRICS = {
  accuracy_score: (yt, yp) => {
    const a = toArr(yt); const b = toArr(yp);
    if (!a.length) return 0;
    let ok = 0;
    for (let i = 0; i < a.length; i++) if (a[i] === b[i]) ok++;
    return ok / a.length;
  },
  confusion_matrix: (yt, yp) => {
    const a = toArr(yt); const b = toArr(yp);
    let tn = 0, fp = 0, fn = 0, tp = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === 0 && b[i] === 0) tn++;
      else if (a[i] === 0 && b[i] === 1) fp++;
      else if (a[i] === 1 && b[i] === 0) fn++;
      else if (a[i] === 1 && b[i] === 1) tp++;
    }
    return [[tn, fp], [fn, tp]];
  },
};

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
    // Number
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(raw[i + 1] || ""))) {
      let j = i;
      while (j < n && /[0-9._]/.test(raw[j])) j++;
      const str = raw.slice(i, j).replace(/_/g, "");
      tokens.push({ t: "NUM", v: str.includes(".") ? parseFloat(str) : parseInt(str, 10) });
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
    // Two-character operators
    const two = raw.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "//", "**", "+=", "-=", "*=", "/="].includes(two)) {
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

// Parse Python source into indentation-nested line blocks (joining multiline brackets)
function parseBlocks(src) {
  // Strip triple-quoted docstrings safely
  const cleaned = src.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, (m) => "\n".repeat((m.match(/\n/g) || []).length));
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
    // Track bracket depth ignoring strings/comments
    let inQ = null;
    for (let k = 0; k < trimmed.length; k++) {
      const c = trimmed[k];
      if (inQ) { if (c === "\\" ) k++; else if (c === inQ) inQ = null; continue; }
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
      const last = cur.tokens[cur.tokens.length - 1];
      const isHeader = last.t === "OP" && last.v === ":" && ["def", "if", "elif", "else", "for", "while"].includes(first.v);
      idx++;
      if (isHeader) {
        if (idx >= logical.length || logical[idx].indent <= cur.indent) {
          throw new PyError(`Expected indented block after line ${cur.lineNo}`, "IndentationError");
        }
        const child = buildSuite(idx, logical[idx].indent);
        stmts.push({ kind: "block", header: cur.tokens.slice(0, -1), body: child.stmts, lineNo: cur.lineNo });
        idx = child.idx;
      } else {
        stmts.push({ kind: "simple", tokens: cur.tokens, lineNo: cur.lineNo });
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
    if (v instanceof PySeries) return `[${v._data.map(pyStr).join(", ")}]`;
    if (v instanceof PyDataFrame) return `<DataFrame rows=${v._rows.length} cols=[${v.columns.join(", ")}]>`;
    if (Array.isArray(v)) return `[${v.map(pyStr).join(", ")}]`;
    if (typeof v === "object") {
      return `{${Object.entries(v).map(([k, val]) => `'${k}': ${pyStr(val)}`).join(", ")}}`;
    }
    return String(v);
  }

  function truthy(v) {
    if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
    if (Array.isArray(v)) return v.length > 0;
    if (v instanceof PySeries) return v._data.length > 0;
    if (v instanceof PyDataFrame) return v._rows.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  }

  function deepEq(a, b) {
    if (a === b) return true;
    if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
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
      if (x instanceof PySeries) return x._data.length;
      if (Array.isArray(x) || typeof x === "string") return x.length;
      if (x && typeof x === "object") return Object.keys(x).length;
      throw new PyError("Object has no len()", "TypeError");
    },
    sum: (x, start = 0) => toArr(x).reduce((a, b) => a + b, start),
    min: (...args) => Math.min(...(args.length === 1 ? toArr(args[0]) : args)),
    max: (...args) => Math.max(...(args.length === 1 ? toArr(args[0]) : args)),
    abs: (x) => Math.abs(x),
    round: (x, d = 0) => { const f = 10 ** d; return Math.round(x * f) / f; },
    sorted: (x, kw = {}) => {
      const arr = [...toArr(x)];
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
    enumerate: (x, start = 0) => toArr(x).map((v, i) => [start + i, v]),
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
      if (t === "dict" || t === builtins.dict) return x && typeof x === "object" && !Array.isArray(x);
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

  function callValue(fn, args, kwargs = {}) {
    if (typeof fn === "function") return fn(...args, ...(Object.keys(kwargs).length ? [kwargs] : []));
    if (fn && fn.__pyFunc) {
      const child = { vars: {}, parent: fn.closure };
      fn.params.forEach((p, idx) => {
        if (Object.prototype.hasOwnProperty.call(kwargs, p.name)) child.vars[p.name] = kwargs[p.name];
        else if (idx < args.length) child.vars[p.name] = args[idx];
        else if (p.hasDefault) child.vars[p.name] = evalTokens(p.defaultTokens, fn.closure);
        else throw new PyError(`Missing required argument '${p.name}'`, "TypeError");
      });
      try {
        execSuite(fn.body, child);
      } catch (e) {
        if (e instanceof ReturnSignal) return e.val;
        throw e;
      }
      return null;
    }
    throw new PyError("Object is not callable", "TypeError");
  }

  function getAttr(obj, attr) {
    if (obj === null || obj === undefined) throw new PyError(`'NoneType' has no attribute '${attr}'`, "AttributeError");
    if (obj instanceof PyDataFrame) {
      if (attr === "columns" || attr === "shape") return obj[attr];
      if (["dropna", "fillna", "copy", "to_dict", "head"].includes(attr)) return (...a) => obj[attr](...a);
      if (attr === "sort_values") return (col, kw) => obj.sort_values(col, kw?.ascending ?? true);
      if (obj.columns.includes(attr)) return obj.get(attr);
    }
    if (obj instanceof PySeries) {
      if (["mean", "sum", "min", "max", "tolist", "count", "dropna", "fillna"].includes(attr)) {
        return (...a) => obj[attr](...a);
      }
      if (attr === "values") return [...obj._data];
    }
    if (typeof obj === "string") {
      if (attr === "strip") return () => obj.trim();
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
    // Series / vector broadcasting support for clean ML & Pandas expressions!
    if (a instanceof PySeries || b instanceof PySeries) {
      const aa = a instanceof PySeries ? a._data : null;
      const bb = b instanceof PySeries ? b._data : null;
      const len = aa ? aa.length : bb.length;
      const out = [];
      for (let i = 0; i < len; i++) {
        out.push(applyBinary(op, aa ? aa[i] : a, bb ? bb[i] : b));
      }
      return op === "==" || op === "!=" || op === "<" || op === "<=" || op === ">" || op === ">=" ? out : new PySeries(out);
    }
    switch (op) {
      case "+": return Array.isArray(a) && Array.isArray(b) ? [...a, ...b] : a + b;
      case "-": return a - b;
      case "*":
        if (typeof a === "string" && typeof b === "number") return a.repeat(Math.max(0, b));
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

  function evalTokens(tokens, env) {
    let pos = 0;
    const peek = (off = 0) => tokens[pos + off];
    const eat = () => tokens[pos++];
    const matchOp = (v) => peek()?.t === "OP" && peek().v === v;
    const matchId = (v) => peek()?.t === "ID" && peek().v === v;

    function parseExpr() { return parseTernary(); }

    function findTopLevel(startPos, kw, stopOps = null) {
      let d = 0;
      for (let k = startPos; k < tokens.length; k++) {
        const tk = tokens[k];
        if (tk.t === "OP" && "([{".includes(tk.v)) d++;
        else if (tk.t === "OP" && ")]}".includes(tk.v)) {
          if (d === 0 && stopOps && stopOps.includes(tk.v)) return -1;
          d = Math.max(0, d - 1);
        } else if (d === 0 && tk.t === "ID" && tk.v === kw) {
          return k;
        }
      }
      return -1;
    }

    function parseTernary() {
      // Lazy Python ternary: `<trueExpr> if <cond> else <falseExpr>` (unchosen branch never runs!)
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
      if (vals[0] instanceof PySeries && ops.length === 1) return applyBinary(ops[0], vals[0], vals[1]);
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
      if (matchOp("-")) { eat(); return -parseUnary(); }
      if (matchOp("+")) { eat(); return +parseUnary(); }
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
          // Support slice a:b
          let start = null, end = null, isSlice = false;
          if (!matchOp(":")) start = parseExpr();
          if (matchOp(":")) {
            isSlice = true; eat();
            if (!matchOp("]")) end = parseExpr();
          }
          if (!matchOp("]")) throw new PyError("Expected ']'", "SyntaxError");
          eat();
          if (isSlice) {
            const arr = obj instanceof PySeries ? obj._data : obj;
            const s = start ?? 0;
            const e = end ?? arr.length;
            obj = arr.slice(s, e);
          } else if (obj instanceof PyDataFrame) {
            obj = obj.get(start);
          } else if (obj instanceof PySeries) {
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
        // Check for list comprehension: [ <expr> for <var> in <iter> (if <cond>)? ]
        let depth = 0;
        let forPos = -1;
        for (let k = pos; k < tokens.length; k++) {
          const tk = tokens[k];
          if (tk.t === "OP" && "([{".includes(tk.v)) depth++;
          else if (tk.t === "OP" && ")]}".includes(tk.v)) {
            if (depth === 0 && tk.v === "]") break;
            depth--;
          } else if (depth === 0 && tk.t === "ID" && tk.v === "for") {
            forPos = k; break;
          }
        }
        if (forPos !== -1) {
          const exprToks = tokens.slice(pos, forPos);
          pos = forPos + 1;
          const varNames = [];
          while (peek() && !(peek().t === "ID" && peek().v === "in")) {
            const vt = eat();
            if (vt.t === "ID") varNames.push(vt.v);
          }
          if (!matchId("in")) throw new PyError("Expected 'in' in comprehension", "SyntaxError");
          eat();
          const iterStart = pos;
          let ifPos = -1;
          depth = 0;
          let endBracket = -1;
          for (let k = pos; k < tokens.length; k++) {
            const tk = tokens[k];
            if (tk.t === "OP" && "([{".includes(tk.v)) depth++;
            else if (tk.t === "OP" && ")]}".includes(tk.v)) {
              if (depth === 0 && tk.v === "]") { endBracket = k; break; }
              depth--;
            } else if (depth === 0 && tk.t === "ID" && tk.v === "if") {
              ifPos = k;
            }
          }
          if (endBracket === -1) throw new PyError("Unclosed list comprehension", "SyntaxError");
          const iterToks = tokens.slice(iterStart, ifPos !== -1 ? ifPos : endBracket);
          const condToks = ifPos !== -1 ? tokens.slice(ifPos + 1, endBracket) : null;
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
          pos = endBracket + 1;
          return out;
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

  function execSuite(stmts, env) {
    let i = 0;
    while (i < stmts.length) {
      tick();
      const s = stmts[i];
      if (s.kind === "block") {
        const kw = s.header[0].v;
        if (kw === "def") {
          const fnName = s.header[1].v;
          const pTokens = s.header.slice(3, -1); // inside (...)
          const params = [];
          let cur = [];
          let d = 0;
          for (const tk of [...pTokens, { t: "OP", v: "," }]) {
            if (tk.t === "OP" && "([{".includes(tk.v)) d++;
            else if (tk.t === "OP" && ")]}".includes(tk.v)) d--;
            if (d === 0 && tk.t === "OP" && tk.v === ",") {
              if (cur.length) {
                const eqIdx = cur.findIndex((x) => x.t === "OP" && x.v === "=");
                if (eqIdx === -1) params.push({ name: cur[0].v, hasDefault: false });
                else params.push({ name: cur[0].v, hasDefault: true, defaultTokens: cur.slice(eqIdx + 1) });
              }
              cur = [];
            } else cur.push(tk);
          }
          setEnvVar(env, fnName, { __pyFunc: true, params, body: s.body, closure: env });
          i++;
        } else if (kw === "if") {
          let executed = false;
          let cond = evalTokens(s.header.slice(1), env);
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
          const val = toks.length > 1 ? evalTokens(toks.slice(1), env) : null;
          throw new ReturnSignal(val);
        }
        // Safe whitelisted imports only
        if (first.t === "ID" && (first.v === "import" || first.v === "from")) {
          const lineStr = toks.map((t) => t.v).join(" ");
          if (first.v === "import") {
            const mod = toks[1]?.v;
            const alias = toks[2]?.v === "as" ? toks[3]?.v : mod;
            if (!ALLOWED_MODULES.has(mod)) throw new PyError(`Import '${mod}' blocked by vault sandbox.`, "SecurityError");
            if (mod === "numpy") setEnvVar(env, alias, SAFE_NP);
            else if (mod === "pandas") setEnvVar(env, alias, SAFE_PD);
            else if (mod === "math") setEnvVar(env, alias, SAFE_MATH);
          } else {
            const modParts = [];
            let p = 1;
            while (p < toks.length && toks[p].v !== "import") { modParts.push(toks[p].v); p++; }
            const mod = modParts.join("");
            if (!ALLOWED_MODULES.has(mod)) throw new PyError(`Import '${mod}' blocked by vault sandbox.`, "SecurityError");
            const targets = toks.slice(p + 1).filter((t) => t.t === "ID").map((t) => t.v);
            const lib = mod === "math" ? SAFE_MATH : mod === "numpy" ? SAFE_NP : mod === "pandas" ? SAFE_PD : SAFE_SKLEARN_METRICS;
            targets.forEach((name) => {
              if (lib && Object.prototype.hasOwnProperty.call(lib, name)) setEnvVar(env, name, lib[name]);
              else throw new PyError(`Cannot import '${name}' from '${mod}' (${lineStr})`, "ImportError");
            });
          }
          i++; continue;
        }
        // Check top-level assignment / augmented assignment (depth 0)
        let assignIdx = -1;
        let assignOp = null;
        let d = 0;
        for (let k = 0; k < toks.length; k++) {
          const tk = toks[k];
          if (tk.t === "OP" && "([{".includes(tk.v)) d++;
          else if (tk.t === "OP" && ")]}".includes(tk.v)) d--;
          else if (d === 0 && tk.t === "OP" && ["=", "+=", "-=", "*=", "/="].includes(tk.v)) {
            assignIdx = k; assignOp = tk.v; break;
          }
        }
        if (assignIdx !== -1) {
          const lhs = toks.slice(0, assignIdx);
          const rhsVal = evalTokens(toks.slice(assignIdx + 1), env);
          if (assignOp !== "=") {
            const cur = evalTokens(lhs, env);
            const next = applyBinary(assignOp[0], cur, rhsVal);
            setEnvVar(env, lhs[0].v, next);
          } else if (lhs.length === 1 && lhs[0].t === "ID") {
            setEnvVar(env, lhs[0].v, rhsVal);
          } else if (lhs.length >= 4 && lhs[1].v === "[" && lhs[lhs.length - 1].v === "]") {
            const container = evalTokens([lhs[0]], env);
            const key = evalTokens(lhs.slice(2, -1), env);
            if (container instanceof PyDataFrame) container.set(key, rhsVal);
            else container[key] = rhsVal;
          } else {
            const names = lhs.filter((t) => t.t === "ID").map((t) => t.v);
            names.forEach((n, idx) => setEnvVar(env, n, rhsVal[idx]));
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
      const preparedArgs = tc.makeArgs ? tc.makeArgs({ DataFrame: SAFE_PD.DataFrame, Series: SAFE_PD.Series }) : tc.args;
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