// 5 Real Machine Learning Elevator Authentication Challenges (Top-Down Progression: F04 -> F01)
// Floor 4 (Entry Vault): Data Preprocessing (Easy)
// Floor 3 (AI Research): NumPy Numerical Operations (Intermediate)
// Floor 2 (R&D Labs): Pandas Dataset Filtering & Aggregation (Intermediate+)
// Floor 1 (Exec Gate 1): Machine Learning Classification (Advanced)
// Floor 1 (Final Lock Override): Model Evaluation & Confusion Matrix (Master)

export const CHALLENGES = {
  preprocessing: {
    id: "preprocessing",
    floorCode: "04",
    tabName: "floor04_preprocess.py",
    category: "DATA PREPROCESSING",
    title: "Sanitize Corrupted Personnel Ledger",
    difficulty: "FLOOR 04 · LEVEL 1 (EASY)",
    timeLimitSec: 150,
    maxAttempts: 3,
    fnName: "clean_records",
    brief: `The Floor 04 Security Vault elevator firewall checks your ability to sanitize a corrupted employee ledger before descending to Floor 03.

Implement \`clean_records(rows)\`:
• Trim whitespace on every record's \`"name"\` string.
• Replace missing (\`None\`), zero, or negative (\`<= 0\`) \`"salary"\` values with the **average of valid (> 0) salaries**, rounded to 2 decimal places.
• Return the cleaned list of dicts preserving order.`,
    datasetPreview: `name,salary
"  Ananya Sharma  ",92000
"Arjun Mehta",None
"  Rohan Verma",-4500
"Priya Nair ",108000`,
    expectedOutput: `[
  {'name': 'Ananya Sharma', 'salary': 92000},
  {'name': 'Arjun Mehta', 'salary': 100000.0},
  {'name': 'Rohan Verma', 'salary': 100000.0},
  {'name': 'Priya Nair', 'salary': 108000}
]`,
    hint: `ARJUN: Filter valid salaries first: valid = [r["salary"] for r in rows if r["salary"] is not None and r["salary"] > 0]. Then compute avg = round(sum(valid) / len(valid), 2).`,
    starterCode: `def clean_records(rows):
    # Step 1: Collect valid salaries (> 0 and not None)
    valid = [r["salary"] for r in rows if r["salary"] is not None and r["salary"] > 0]
    avg_salary = round(sum(valid) / len(valid), 2) if valid else 0.0

    # Step 2: Build cleaned list (strip names & impute invalid salaries)
    cleaned = []
    for r in rows:
        name = r["name"]  # TODO: strip whitespace
        salary = r["salary"]  # TODO: replace None or <= 0 with avg_salary
        cleaned.append({"name": name, "salary": salary})
    return cleaned


sample = [
    {"name": "  Ananya Sharma  ", "salary": 92000},
    {"name": "Arjun Mehta", "salary": None},
    {"name": "  Rohan Verma", "salary": -4500},
    {"name": "Priya Nair ", "salary": 108000},
]
print(clean_records(sample))
`,
    tests: [
      {
        name: "Public Ledger (whitespace + None + negative)",
        args: [[
          { name: "  Ananya Sharma  ", salary: 92000 },
          { name: "Arjun Mehta", salary: null },
          { name: "  Rohan Verma", salary: -4500 },
          { name: "Priya Nair ", salary: 108000 },
        ]],
        expected: [
          { name: "Ananya Sharma", salary: 92000 },
          { name: "Arjun Mehta", salary: 100000 },
          { name: "Rohan Verma", salary: 100000 },
          { name: "Priya Nair", salary: 108000 },
        ],
      },
      {
        name: "Hidden Security Audit Batch",
        hidden: true,
        args: [[
          { name: " Liam ", salary: 60000 },
          { name: "Nadia", salary: 0 },
          { name: "Owen  ", salary: 90000 },
          { name: "  Zoe", salary: null },
        ]],
        expected: [
          { name: "Liam", salary: 60000 },
          { name: "Nadia", salary: 75000 },
          { name: "Owen", salary: 90000 },
          { name: "Zoe", salary: 75000 },
        ],
      },
    ],
  },

  numpy_ops: {
    id: "numpy_ops",
    floorCode: "03",
    tabName: "floor03_numpy.py",
    category: "NUMPY OPERATIONS",
    title: "Normalize AI Telemetry Signal",
    difficulty: "FLOOR 03 · LEVEL 2 (INTERMEDIATE)",
    timeLimitSec: 150,
    maxAttempts: 3,
    fnName: "normalize_and_stats",
    brief: `Floor 03 AI Research biometric gates expect normalized sensor readings before opening the shaft to Floor 02.

Implement \`normalize_and_stats(values)\`:
• Use NumPy-style scaling: \`(x - min_v) / (max_v - min_v)\` rounded to **3 decimal places** for each element (if \`max_v == min_v\`, return all \`0.0\`).
• Return a dict: \`{"scaled": [...], "mean": round(mean, 3), "max": max_v}\`.`,
    datasetPreview: `sensor_id,reading_mw
OPT-01,10
OPT-02,20
OPT-03,30
OPT-04,50`,
    expectedOutput: `{'scaled': [0.0, 0.25, 0.5, 1.0], 'mean': 27.5, 'max': 50}`,
    hint: `ARJUN: lo = np.min(values), hi = np.max(values), span = hi - lo. Handle span == 0 cleanly. Round each scaled float with round((v - lo) / span, 3).`,
    starterCode: `import numpy as np

def normalize_and_stats(values):
    lo = np.min(values)
    hi = np.max(values)
    span = hi - lo

    # TODO: Compute min-max scaled array rounded to 3 decimals
    if span == 0:
        scaled = [0.0 for v in values]
    else:
        scaled = [v for v in values]  # FIX THIS FORMULA

    # TODO: Return {"scaled": scaled, "mean": ..., "max": hi}
    return {
        "scaled": scaled,
        "mean": 0.0,
        "max": hi,
    }


print(normalize_and_stats([10, 20, 30, 50]))
`,
    tests: [
      {
        name: "Public Optical Sensor Array",
        args: [[10, 20, 30, 50]],
        expected: { scaled: [0, 0.25, 0.5, 1], mean: 27.5, max: 50 },
      },
      {
        name: "Hidden Negative Voltage Sweep",
        hidden: true,
        args: [[-10, 0, 10, 30]],
        expected: { scaled: [0, 0.25, 0.5, 1], mean: 7.5, max: 30 },
      },
      {
        name: "Hidden Flatline Guard Case",
        hidden: true,
        args: [[7, 7, 7]],
        expected: { scaled: [0, 0, 0], mean: 7, max: 7 },
      },
    ],
  },

  pandas_filter: {
    id: "pandas_filter",
    floorCode: "02",
    tabName: "floor02_pandas.py",
    category: "PANDAS FILTERING",
    title: "Isolate High-Risk Access Logs",
    difficulty: "FLOOR 02 · LEVEL 3 (INTERMEDIATE+)",
    timeLimitSec: 150,
    maxAttempts: 3,
    fnName: "filter_high_risk",
    brief: `Floor 02 R&D Labs log incoming prototype queries as a \`pd.DataFrame\` with columns \`"user"\`, \`"dept"\`, and \`"risk"\`. Clear the gate to descend to Floor 01.

Implement \`filter_high_risk(df, min_risk)\`:
• Keep only rows where \`df["risk"] >= min_risk\`.
• Return a dict with:
  - \`"count"\`: number of matching rows
  - \`"avg_risk"\`: mean \`"risk"\` of matching rows rounded to 2 decimals (\`0.0\` if empty)
  - \`"users"\`: list of matching \`"user"\` names`,
    datasetPreview: `user,dept,risk
a_chen,OPS,0.83
m_cole,ENG,0.41
e_vance,SEC,0.91
d_brooks,LOG,0.65`,
    expectedOutput: `{'count': 2, 'avg_risk': 0.87, 'users': ['a_chen', 'e_vance']}`,
    hint: `ARJUN: Filter using masked = df[df["risk"] >= min_risk]. Check len(masked) == 0 (or masked.empty) before calling masked["risk"].mean(), and use .tolist() for users.`,
    starterCode: `import pandas as pd

def filter_high_risk(df, min_risk):
    # TODO: Filter DataFrame rows where risk >= min_risk
    masked = df

    if len(masked) == 0:
        return {"count": 0, "avg_risk": 0.0, "users": []}

    return {
        "count": len(masked),
        "avg_risk": round(masked["risk"].mean(), 2),
        "users": masked["user"].tolist(),
    }


demo = pd.DataFrame([
    {"user": "a_chen", "dept": "OPS", "risk": 0.83},
    {"user": "m_cole", "dept": "ENG", "risk": 0.41},
    {"user": "e_vance", "dept": "SEC", "risk": 0.91},
    {"user": "d_brooks", "dept": "LOG", "risk": 0.65},
])
print(filter_high_risk(demo, 0.70))
`,
    tests: [
      {
        name: "Public Security Log Filter (min=0.70)",
        makeArgs: ({ DataFrame }) => [
          DataFrame([
            { user: "a_chen", dept: "OPS", risk: 0.83 },
            { user: "m_cole", dept: "ENG", risk: 0.41 },
            { user: "e_vance", dept: "SEC", risk: 0.91 },
            { user: "d_brooks", dept: "LOG", risk: 0.65 },
          ]),
          0.70,
        ],
        expected: { count: 2, avg_risk: 0.87, users: ["a_chen", "e_vance"] },
      },
      {
        name: "Hidden Boundary Threshold (risk == min_risk)",
        hidden: true,
        makeArgs: ({ DataFrame }) => [
          DataFrame([
            { user: "k_patel", dept: "AI", risk: 0.75 },
            { user: "m_ray", dept: "ENG", risk: 0.50 },
            { user: "r_das", dept: "SEC", risk: 0.95 },
          ]),
          0.75,
        ],
        expected: { count: 2, avg_risk: 0.85, users: ["k_patel", "r_das"] },
      },
      {
        name: "Hidden Threshold Sweep (min=0.95 -> empty)",
        hidden: true,
        makeArgs: ({ DataFrame }) => [
          DataFrame([
            { user: "u1", dept: "AI", risk: 0.40 },
            { user: "u2", dept: "AI", risk: 0.88 },
          ]),
          0.95,
        ],
        expected: { count: 0, avg_risk: 0, users: [] },
      },
    ],
  },

  ml_classification: {
    id: "ml_classification",
    floorCode: "01",
    tabName: "floor01_classifier.py",
    category: "MACHINE LEARNING",
    title: "Sigmoid Threat Classifier Gate",
    difficulty: "FLOOR 01 · LEVEL 4 (ADVANCED)",
    timeLimitSec: 150,
    maxAttempts: 3,
    fnName: "classify_threat",
    brief: `Floor 01 Executive Suite's firewall passes raw logit scores through a logistic regression classifier before unlocking the final vault override.

Implement \`classify_threat(logits, threshold=0.5)\`:
• For each raw logit \`z\`, compute probability \`p = 1 / (1 + math.exp(-z))\`.
• Predict \`1\` if \`p >= threshold\` else \`0\`.
• Return \`{"probs": [rounded 3 dec], "preds": [0 or 1]}\`.`,
    datasetPreview: `event,raw_logit
login_ok,-2.2
usb_mount,0.0
exfil_burst,2.0
normal_ping,-1.1`,
    expectedOutput: `{'probs': [0.1, 0.5, 0.881, 0.25], 'preds': [0, 1, 1, 0]}`,
    hint: `ARJUN: Use math.exp(-z) inside 1.0 / (1.0 + math.exp(-z)). Round each probability to 3 decimals before comparing or compare raw p >= threshold.`,
    starterCode: `import math

def classify_threat(logits, threshold=0.5):
    probs = []
    preds = []
    for z in logits:
        # TODO: Apply logistic sigmoid: p = 1 / (1 + math.exp(-z))
        p = 0.0
        probs.append(round(p, 3))
        preds.append(1 if p >= threshold else 0)
    return {"probs": probs, "preds": preds}


print(classify_threat([-2.2, 0.0, 2.0, -1.1], 0.5))
`,
    tests: [
      {
        name: "Public Threat Logits (threshold=0.5)",
        args: [[-2.2, 0.0, 2.0, -1.1], 0.5],
        expected: { probs: [0.1, 0.5, 0.881, 0.25], preds: [0, 1, 1, 0] },
      },
      {
        name: "Hidden High-Sensitivity Sweep (threshold=0.75)",
        hidden: true,
        args: [[-1.5, 0.5, 1.5, 3.0], 0.75],
        expected: { probs: [0.182, 0.622, 0.818, 0.953], preds: [0, 0, 1, 1] },
      },
    ],
  },

  model_evaluation: {
    id: "model_evaluation",
    floorCode: "01-VAULT",
    tabName: "vault_eval_override.py",
    category: "MODEL EVALUATION",
    title: "Final Vault Override — Confusion Matrix",
    difficulty: "FINAL LOCK · MASTER",
    timeLimitSec: 120,
    maxAttempts: 3,
    fnName: "evaluate_model",
    brief: `**FINAL LOCKDOWN OVERRIDE** — Before the express elevator drops from Floor 01 to Ground Extraction, verify the intrusion detector's evaluation metrics!

Implement \`evaluate_model(y_true, y_pred)\`:
• Count \`tp\`, \`tn\`, \`fp\`, \`fn\` across matching indices (values are \`0\` or \`1\`).
• Compute \`accuracy = (tp + tn) / len(y_true)\` rounded to 3 decimals.
• Compute \`precision = tp / (tp + fp)\` rounded to 3 decimals (\`0.0\` if \`tp + fp == 0\`).
• Return \`{"tp": tp, "tn": tn, "fp": fp, "fn": fn, "accuracy": accuracy, "precision": precision}\`.`,
    datasetPreview: `idx,y_true,y_pred
0,1,1
1,0,0
2,1,0
3,0,1
4,1,1`,
    expectedOutput: `{'tp': 2, 'tn': 1, 'fp': 1, 'fn': 1, 'accuracy': 0.6, 'precision': 0.667}`,
    hint: `ARJUN: Zip y_true and y_pred: for t, p in zip(y_true, y_pred):. Update tp (1,1), tn (0,0), fp (0,1), fn (1,0). Watch divide-by-zero on precision!`,
    starterCode: `def evaluate_model(y_true, y_pred):
    tp = 0
    tn = 0
    fp = 0
    fn = 0

    for t, p in zip(y_true, y_pred):
        # TODO: Update tp, tn, fp, fn
        pass

    total = len(y_true)
    accuracy = round((tp + tn) / total, 3) if total else 0.0
    precision = round(tp / (tp + fp), 3) if (tp + fp) else 0.0
    return {
        "tp": tp,
        "tn": tn,
        "fp": fp,
        "fn": fn,
        "accuracy": accuracy,
        "precision": precision,
    }


print(evaluate_model([1, 0, 1, 0, 1], [1, 0, 0, 1, 1]))
`,
    tests: [
      {
        name: "Public Vault Intrusion Model",
        args: [[1, 0, 1, 0, 1], [1, 0, 0, 1, 1]],
        expected: { tp: 2, tn: 1, fp: 1, fn: 1, accuracy: 0.6, precision: 0.667 },
      },
      {
        name: "Hidden Zero-Positive Guard Case",
        hidden: true,
        args: [[0, 0, 1, 0], [0, 0, 0, 0]],
        expected: { tp: 0, tn: 3, fp: 0, fn: 1, accuracy: 0.75, precision: 0 },
      },
      {
        name: "Hidden Asymmetric FP vs FN Check",
        hidden: true,
        args: [[1, 0, 0, 0, 1, 1], [1, 1, 1, 0, 1, 0]],
        expected: { tp: 2, tn: 1, fp: 2, fn: 1, accuracy: 0.5, precision: 0.5 },
      },
      {
        name: "Hidden Perfect Classifier",
        hidden: true,
        args: [[1, 1, 0, 0], [1, 1, 0, 0]],
        expected: { tp: 2, tn: 2, fp: 0, fn: 0, accuracy: 1, precision: 1 },
      },
    ],
  },
};