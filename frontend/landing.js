// BlackVault Landing Experience
// Pure vanilla ES module-free script — 60fps transforms, zero dependencies.

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── Data: Five Tower Sectors (matches backend/app/levels.py & puzzleTerminal.js) ──
const ROOM_DATA = {
  classification: {
    num: "01",
    code: "SECTOR 01 · BULKHEAD ALPHA",
    title: "Room 1 — Classification Lab",
    color: "#FFD400",
    figcap: "DECISION BOUNDARY",
    cta: "Launch Floor 01",
    desc: "Filter out missing records, clamp invalid negative salaries to zero, and trim stray whitespace inside the Monaco terminal to unlock the first security bulkhead.",
    entry: "clean_data(records)",
    metric: "Weighted F1 Score",
    features: "signal_freq, packet_size, latency_ms, jitter, error_rate, entropy",
    sig: "predict(train_df, test_df, target_col)",
    ladder: [
      ["01", "200", "10%", "F1 ≥ 0.65", "480s", "7"],
      ["02", "400", "20%", "F1 ≥ 0.73", "360s", "5"],
      ["03+", "600", "30%", "F1 ≥ 0.85", "200s", "3"],
    ],
    svg: `
      <rect width="220" height="148" fill="#080808"/>
      <g stroke="rgba(242,237,228,0.06)" stroke-width="1">
        <path d="M0 37h220M0 74h220M0 111h220M55 0v148M110 0v148M165 0v148"/>
      </g>
      <path class="draw-line" d="M36 126L184 22" stroke="#FFD400" stroke-width="2" stroke-dasharray="5 5"/>
      <g fill="#F2EDE4" opacity="0.88">
        <circle cx="52" cy="48" r="4.5"/><circle cx="72" cy="30" r="3.5"/><circle cx="96" cy="54" r="4"/>
        <circle cx="42" cy="84" r="3.5"/><circle cx="74" cy="70" r="4.5"/>
      </g>
      <g fill="#FFD400">
        <rect x="132" y="96" width="8" height="8" rx="1.5"/><rect x="164" y="68" width="8" height="8" rx="1.5"/>
        <rect x="148" y="114" width="7" height="7" rx="1.5"/><rect x="180" y="98" width="8" height="8" rx="1.5"/>
        <rect x="116" y="108" width="7" height="7" rx="1.5"/>
      </g>
    `,
  },
  regression: {
    num: "02",
    code: "SECTOR 02 · BULKHEAD BETA",
    title: "Room 2 — Regression Lab",
    color: "#F59E0B",
    figcap: "MIN-MAX FIT CURVE",
    cta: "Launch Floor 02",
    desc: "Normalize raw sensor throughput readings into the [0.0, 1.0] interval using Min-Max feature scaling so the facility’s regression pipeline stays calibrated.",
    entry: "normalize_features(data)",
    metric: "R² Score (backend target ≥ 0.70)",
    features: "voltage_in, core_temp, coolant_flow, flux_rate, pressure_kpa",
    sig: "predict(train_df, test_df, target_col)",
    ladder: [
      ["01", "200", "10%", "R² ≥ 0.70", "480s", "7"],
      ["02", "400", "20%", "R² ≥ 0.70", "360s", "5"],
      ["03+", "600", "30%", "R² ≥ 0.70", "200s", "3"],
    ],
    svg: `
      <rect width="220" height="148" fill="#080808"/>
      <g stroke="rgba(242,237,228,0.06)" stroke-width="1">
        <path d="M0 37h220M0 74h220M0 111h220M55 0v148M110 0v148M165 0v148"/>
      </g>
      <path d="M24 126H198M24 126V22" stroke="rgba(242,237,228,0.28)" stroke-width="1.2"/>
      <path class="draw-line" d="M28 118C68 106 102 74 140 54C162 42 182 34 196 28" stroke="#F59E0B" stroke-width="2.4" stroke-linecap="round"/>
      <g fill="#F2EDE4" opacity="0.85">
        <circle cx="42" cy="108" r="3.5"/><circle cx="64" cy="96" r="3.5"/><circle cx="88" cy="92" r="3.5"/>
        <circle cx="114" cy="64" r="3.5"/><circle cx="138" cy="60" r="3.5"/><circle cx="164" cy="40" r="3.5"/>
        <circle cx="186" cy="36" r="3.5"/>
      </g>
      <circle cx="140" cy="54" r="5" fill="#F59E0B"/>
    `,
  },
  clustering: {
    num: "03",
    code: "SECTOR 03 · HUB GAMMA",
    title: "Room 3 — Clustering Hub",
    color: "#38BDF8",
    figcap: "CENTROID SEPARATION",
    cta: "Launch Floor 03",
    desc: "Apply binary decision thresholding to separate hostile network signal spikes from safe ambient traffic across the facility’s central hub arrays.",
    entry: "classify_threats(signals, threshold=50)",
    metric: "Silhouette Score",
    features: "energy_draw, rf_signature, spectral_flux, phase_offset",
    sig: "cluster(feature_df)",
    ladder: [
      ["01", "200", "10%", "Sil ≥ 0.40", "480s", "7"],
      ["02", "400", "20%", "Sil ≥ 0.48", "360s", "5"],
      ["03+", "600", "30%", "Sil ≥ 0.60", "200s", "3"],
    ],
    svg: `
      <rect width="220" height="148" fill="#080808"/>
      <g stroke="rgba(242,237,228,0.06)" stroke-width="1">
        <path d="M0 37h220M0 74h220M0 111h220M55 0v148M110 0v148M165 0v148"/>
      </g>
      <circle cx="62" cy="56" r="28" stroke="#38BDF8" stroke-width="1.2" stroke-dasharray="4 4" fill="rgba(56,189,248,0.08)"/>
      <circle cx="158" cy="54" r="24" stroke="#FFD400" stroke-width="1.2" stroke-dasharray="4 4" fill="rgba(255,212,0,0.07)"/>
      <circle cx="116" cy="108" r="26" stroke="#F2EDE4" stroke-width="1.2" stroke-dasharray="4 4" fill="rgba(242,237,228,0.05)"/>
      <g fill="#38BDF8"><circle cx="54" cy="48" r="3"/><circle cx="72" cy="54" r="3"/><circle cx="58" cy="68" r="3"/></g>
      <g fill="#FFD400"><circle cx="150" cy="48" r="3"/><circle cx="166" cy="58" r="3"/><circle cx="156" cy="66" r="3"/></g>
      <g fill="#F2EDE4"><circle cx="106" cy="102" r="3"/><circle cx="126" cy="112" r="3"/><circle cx="116" cy="96" r="3"/></g>
      <path d="M62 52v8M58 56h8" stroke="#38BDF8" stroke-width="1.6"/>
      <path d="M158 50v8M154 54h8" stroke="#FFD400" stroke-width="1.6"/>
      <path d="M116 104v8M112 108h8" stroke="#F2EDE4" stroke-width="1.6"/>
    `,
  },
  anomaly: {
    num: "04",
    code: "SECTOR 04 · WING DELTA",
    title: "Room 4 — Anomaly Wing",
    color: "#F43F5E",
    figcap: "THERMAL SPIKE THRESHOLD",
    cta: "Launch Floor 04",
    desc: "Isolate overheating server readings that exceed safe thermal thresholds before intrusion protocols seal the upper tower corridor.",
    entry: "detect_temperature_spikes(temps, max_safe=80.0)",
    metric: "Recall Score",
    features: "packet_ratio, auth_fails, port_scans, payload_entropy",
    sig: "detect(feature_df)",
    ladder: [
      ["01", "200", "10%", "Rec ≥ 0.60", "480s", "7"],
      ["02", "400", "20%", "Rec ≥ 0.68", "360s", "5"],
      ["03+", "600", "30%", "Rec ≥ 0.80", "200s", "3"],
    ],
    svg: `
      <rect width="220" height="148" fill="#080808"/>
      <g stroke="rgba(242,237,228,0.06)" stroke-width="1">
        <path d="M0 37h220M0 74h220M0 111h220M55 0v148M110 0v148M165 0v148"/>
      </g>
      <path d="M16 58H204" stroke="#F43F5E" stroke-width="1.3" stroke-dasharray="5 5"/>
      <text x="160" y="51" fill="#F43F5E" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="700">80°C</text>
      <path class="draw-line" d="M18 106L46 100L66 108L88 94L108 104L126 30L142 102L166 96L182 40L202 104" stroke="#F2EDE4" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="126" cy="30" r="6" fill="rgba(244,63,94,0.28)" stroke="#F43F5E" stroke-width="1.8"/>
      <circle cx="182" cy="40" r="5" fill="rgba(244,63,94,0.28)" stroke="#F43F5E" stroke-width="1.8"/>
    `,
  },
  mystery: {
    num: "05",
    code: "SECTOR 05 · CORE VAULT",
    title: "Room 5 — The Vault",
    color: "#A855F7",
    figcap: "CORE LOCK MECHANISM",
    cta: "Reach The Vault",
    desc: "Evaluate final prediction accuracy against ground-truth clearances to unlock the Core Vault bulkhead and reveal the rooftop finale panorama.",
    entry: "calculate_accuracy(y_true, y_pred)",
    metric: "Random ML Task (diagnose from data)",
    features: "Inherited dynamically from the selected task generator",
    sig: "predict / cluster / detect",
    ladder: [
      ["01", "200", "10%", "Dynamic", "480s", "7"],
      ["02", "400", "20%", "Dynamic", "360s", "5"],
      ["03+", "600", "30%", "Dynamic", "200s", "3"],
    ],
    svg: `
      <rect width="220" height="148" fill="#080808"/>
      <circle cx="110" cy="74" r="52" stroke="rgba(168,85,247,0.35)" stroke-width="1.5"/>
      <circle cx="110" cy="74" r="38" stroke="#A855F7" stroke-width="1.6" stroke-dasharray="10 8"/>
      <circle cx="110" cy="74" r="22" stroke="#FFD400" stroke-width="1.8"/>
      <path d="M110 18v12M110 118v12M54 74h12M154 74h12" stroke="#F2EDE4" stroke-width="1.6" opacity="0.6"/>
      <circle cx="110" cy="69" r="5.5" fill="#FFD400"/>
      <path d="M107 72h6l2 12h-10l2-12z" fill="#FFD400"/>
    `,
  },
};

// ── Data: Interactive Terminal Challenges ────────────────────────────
const TASKS = {
  clean: {
    floor: "FLOOR 01",
    title: "Clean corrupted employee records",
    hint: 'Skip None entries, clamp salary with max(0, row["salary"]), and trim stray spaces via row["name"].strip().',
    code: `<span class="c-com"># Room 1: Clean corrupted employee records</span>
<span class="c-kw">def</span> <span class="c-fn">clean_data</span>(records):
    cleaned = []
    <span class="c-kw">for</span> row <span class="c-kw">in</span> records:
        <span class="c-kw">if</span> row <span class="c-kw">is</span> <span class="c-kw">None</span>:
            <span class="c-kw">continue</span>
        salary = <span class="c-fn">max</span>(<span class="c-num">0</span>, row[<span class="c-str">"salary"</span>])
        name = row[<span class="c-str">"name"</span>].<span class="c-fn">strip</span>()
        cleaned.append({<span class="c-str">"name"</span>: name, <span class="c-str">"salary"</span>: salary})
    <span class="c-kw">return</span> cleaned`,
    vectors: {
      standard: {
        lines: [
          { cls: "con-sys", text: '› Executing clean_data([{"name": " Ada ", "salary": 92000}, None, {"name": "Kai", "salary": -400}])' },
          { cls: "con-data", text: '  ↳ Out: [{"name": "Ada", "salary": 92000}, {"name": "Kai", "salary": 0}]' },
          { cls: "con-pass", text: "✓ PASS (2/2 assertions · 0.4ms) — Sector 01 bulkhead unlocked." },
        ],
      },
      edge: {
        lines: [
          { cls: "con-sys", text: '› Executing clean_data([None, None, {"name": "  Zero  ", "salary": -99999}])' },
          { cls: "con-data", text: '  ↳ Out: [{"name": "Zero", "salary": 0}]  (2 nulls dropped, negative clamped)' },
          { cls: "con-pass", text: "✓ PASS (edge vector verified · 0.3ms) — Zero corrupt records leaked." },
        ],
      },
    },
  },
  scale: {
    floor: "FLOOR 02",
    title: "Min-Max normalize sensor throughput to [0.0, 1.0]",
    hint: "Compute lo = min(data) and hi = max(data). Guard against division by zero when hi == lo.",
    code: `<span class="c-com"># Room 2: Min-Max feature normalization</span>
<span class="c-kw">def</span> <span class="c-fn">normalize_features</span>(data):
    <span class="c-kw">if</span> <span class="c-kw">not</span> data:
        <span class="c-kw">return</span> []
    lo, hi = <span class="c-fn">min</span>(data), <span class="c-fn">max</span>(data)
    span = hi - lo
    <span class="c-kw">if</span> span == <span class="c-num">0</span>:
        <span class="c-kw">return</span> [<span class="c-num">0.0</span>] * <span class="c-fn">len</span>(data)
    <span class="c-kw">return</span> [<span class="c-fn">round</span>((x - lo) / span, <span class="c-num">3</span>) <span class="c-kw">for</span> x <span class="c-kw">in</span> data]`,
    vectors: {
      standard: {
        lines: [
          { cls: "con-sys", text: "› Executing normalize_features([10, 20, 30, 50])" },
          { cls: "con-data", text: "  ↳ Out: [0.0, 0.25, 0.5, 1.0]  (range locked inside [0, 1])" },
          { cls: "con-pass", text: "✓ PASS (regression pipeline calibrated · 0.5ms) — Door 02 ready." },
        ],
      },
      edge: {
        lines: [
          { cls: "con-sys", text: "› Executing normalize_features([42, 42, 42])  # constant sensor" },
          { cls: "con-data", text: "  ↳ Out: [0.0, 0.0, 0.0]  (ZeroDivisionError prevented)" },
          { cls: "con-pass", text: "✓ PASS (flat-signal edge case safe · 0.2ms) — Door 02 ready." },
        ],
      },
    },
  },
  anomaly: {
    floor: "FLOOR 04",
    title: "Detect server temperature spikes above safe threshold",
    hint: "Use a list comprehension filtering strictly greater than max_safe (80.0 °C by default).",
    code: `<span class="c-com"># Room 4: Isolate thermal anomalies</span>
<span class="c-kw">def</span> <span class="c-fn">detect_temperature_spikes</span>(temps, max_safe=<span class="c-num">80.0</span>):
    spikes = [
        t <span class="c-kw">for</span> t <span class="c-kw">in</span> temps
        <span class="c-kw">if</span> t &gt; max_safe
    ]
    <span class="c-kw">return</span> spikes`,
    vectors: {
      standard: {
        lines: [
          { cls: "con-sys", text: "› Executing detect_temperature_spikes([64.2, 79.9, 80.0, 91.4, 88.7])" },
          { cls: "con-data", text: "  ↳ Out: [91.4, 88.7]  (80.0 boundary kept safe)" },
          { cls: "con-pass", text: "✓ PASS (2 thermal outliers flagged · 0.3ms) — Sector 04 cleared." },
        ],
      },
      edge: {
        lines: [
          { cls: "con-sys", text: "› Executing detect_temperature_spikes([55.0, 72.5, 80.0], max_safe=80.0)" },
          { cls: "con-data", text: "  ↳ Out: []  (nominal thermals — zero false positives)" },
          { cls: "con-pass", text: "✓ PASS (strict '>' comparison verified · 0.2ms) — Sector 04 cleared." },
        ],
      },
    },
  },
};

// ── 1. Sticky Header, Scroll Progress, Parallax & Mobile Drawer ─────
const header = document.getElementById("site-header");
const progressBar = document.getElementById("scroll-progress");
const heroArtImg = document.getElementById("hero-art-img");
const menuToggle = document.getElementById("menu-toggle");
const mobileDrawer = document.getElementById("mobile-drawer");

let scrollTicking = false;
function updateScrollUI() {
  const y = window.scrollY;
  if (header) header.classList.toggle("scrolled", y > 28);

  if (progressBar) {
    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, y / docH));
    progressBar.style.transform = `scaleX(${ratio})`;
  }

  if (heroArtImg && !REDUCED_MOTION && y < window.innerHeight * 1.2) {
    const offset = y * 0.14;
    heroArtImg.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(1.03)`;
  }

  scrollTicking = false;
}

window.addEventListener(
  "scroll",
  () => {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(updateScrollUI);
    }
  },
  { passive: true }
);
updateScrollUI();

if (menuToggle && mobileDrawer) {
  const closeDrawer = () => {
    menuToggle.setAttribute("aria-expanded", "false");
    mobileDrawer.classList.remove("open");
    mobileDrawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  };

  menuToggle.addEventListener("click", () => {
    const open = menuToggle.getAttribute("aria-expanded") !== "true";
    menuToggle.setAttribute("aria-expanded", String(open));
    mobileDrawer.classList.toggle("open", open);
    mobileDrawer.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = open ? "hidden" : "";
  });

  mobileDrawer.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", closeDrawer);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mobileDrawer.classList.contains("open")) {
      closeDrawer();
    }
  });
}

// ── 2. Scroll Reveal & Nav Scroll Spy ───────────────────────────────
const reveals = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window && !REDUCED_MOTION) {
  const revealObs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          revealObs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  reveals.forEach((el) => revealObs.observe(el));
} else {
  reveals.forEach((el) => el.classList.add("in-view"));
}

const navLinks = document.querySelectorAll(".site-nav a[data-nav]");
const spySections = ["rooms", "terminal", "controls", "architecture"]
  .map((id) => document.getElementById(id))
  .filter(Boolean);

if ("IntersectionObserver" in window && spySections.length) {
  const spyObs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          navLinks.forEach((l) => l.classList.toggle("active", l.dataset.nav === id));
        }
      });
    },
    { rootMargin: "-42% 0px -50% 0px", threshold: 0 }
  );
  spySections.forEach((s) => spyObs.observe(s));
}

// ── 3. Living Golden Vault Dust Motes Canvas (Hero) ─────────────────
const motesCanvas = document.getElementById("hero-motes");
if (motesCanvas && !REDUCED_MOTION) {
  const ctx = motesCanvas.getContext("2d");
  const heroEl = document.getElementById("hero");
  let w = 0;
  let h = 0;
  let running = true;
  let rafId = 0;

  const resize = () => {
    const rect = motesCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    motesCanvas.width = Math.max(1, Math.floor(w * dpr));
    motesCanvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const count = 42;
  const particles = Array.from({ length: count }, () => spawn(true));

  function spawn(randomLife = false) {
    return {
      // Cluster emissions around the golden cracked vault door on the right half
      x: (0.56 + Math.random() * 0.28) * (w || 1280),
      y: (0.28 + Math.random() * 0.56) * (h || 720),
      vx: -(0.18 + Math.random() * 0.34),
      vy: -(0.10 + Math.random() * 0.28),
      r: 0.7 + Math.random() * 2.0,
      alpha: 0.12 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      life: randomLife ? Math.random() * 240 : 0,
      maxLife: 180 + Math.random() * 240,
    };
  }

  function frame() {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life += 1;
      p.x += p.vx + Math.sin(p.life * 0.02 + p.phase) * 0.14;
      p.y += p.vy;

      const t = p.life / p.maxLife;
      const fade = t < 0.2 ? t / 0.2 : t > 0.75 ? (1 - t) / 0.25 : 1;
      const a = Math.max(0, p.alpha * fade);

      if (p.life >= p.maxLife || p.x < w * 0.22 || p.y < 0) {
        particles[i] = spawn(false);
        continue;
      }

      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.2);
      g.addColorStop(0, `rgba(255, 224, 96, ${a})`);
      g.addColorStop(0.5, `rgba(255, 200, 40, ${a * 0.35})`);
      g.addColorStop(1, "rgba(255, 200, 40, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);

  if ("IntersectionObserver" in window && heroEl) {
    new IntersectionObserver((entries) => {
      const visible = entries[0].isIntersecting;
      if (visible && !running) {
        running = true;
        rafId = requestAnimationFrame(frame);
      } else if (!visible && running) {
        running = false;
        cancelAnimationFrame(rafId);
      }
    }).observe(heroEl);
  }

  rafId = requestAnimationFrame(frame);
}

// ── 4. Five-Floor Interactive Vault Map ──────────────────────────────
const roomTabs = Array.from(document.querySelectorAll(".room-tab"));
const railIndicator = document.getElementById("rail-indicator");
const dossierContent = document.getElementById("dossier-content");
const watermarkEl = document.getElementById("dossier-watermark");
const sectorCodeEl = document.getElementById("dossier-sector-code");
const dotEl = document.getElementById("dossier-dot");
const titleEl = document.getElementById("dossier-title");
const descEl = document.getElementById("dossier-desc");
const entryEl = document.getElementById("dossier-entry");
const metricEl = document.getElementById("dossier-metric");
const featuresEl = document.getElementById("dossier-features");
const sigEl = document.getElementById("dossier-sig");
const svgEl = document.getElementById("dossier-svg");
const figcapEl = document.getElementById("dossier-figcap");
const ladderBodyEl = document.getElementById("dossier-ladder-body");
const playBtnEl = document.getElementById("dossier-play-btn");

function selectRoom(tab, animate = true) {
  const key = tab.dataset.room;
  const idx = Number(tab.dataset.index || 0);
  const info = ROOM_DATA[key];
  if (!info) return;

  roomTabs.forEach((t) => {
    const active = t === tab;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", String(active));
  });

  if (railIndicator) {
    railIndicator.style.transform = `translateY(${idx * 76}px)`;
    railIndicator.style.background = info.color;
  }

  const apply = () => {
    if (watermarkEl) watermarkEl.textContent = info.num;
    if (sectorCodeEl) sectorCodeEl.textContent = info.code;
    if (dotEl) {
      dotEl.style.background = info.color;
    }
    if (titleEl) titleEl.textContent = info.title;
    if (descEl) descEl.textContent = info.desc;
    if (entryEl) entryEl.textContent = info.entry;
    if (metricEl) metricEl.textContent = info.metric;
    if (featuresEl) featuresEl.textContent = info.features;
    if (sigEl) sigEl.textContent = info.sig;
    if (figcapEl) figcapEl.textContent = info.figcap;
    if (svgEl) svgEl.innerHTML = info.svg;
    if (playBtnEl) {
      const span = playBtnEl.querySelector("span");
      if (span) span.textContent = info.cta;
    }
    if (ladderBodyEl) {
      ladderBodyEl.innerHTML = info.ladder
        .map((r) => `<tr>${r.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
        .join("");
    }
  };

  if (animate && dossierContent && !REDUCED_MOTION) {
    dossierContent.classList.add("switching");
    setTimeout(() => {
      apply();
      dossierContent.classList.remove("switching");
    }, 140);
  } else {
    apply();
  }
}

roomTabs.forEach((tab, idx) => {
  tab.addEventListener("click", () => selectRoom(tab, true));
  tab.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      const next = roomTabs[(idx + 1) % roomTabs.length];
      next.focus();
      selectRoom(next, true);
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = roomTabs[(idx - 1 + roomTabs.length) % roomTabs.length];
      prev.focus();
      selectRoom(prev, true);
    }
  });
});

if (roomTabs[0]) selectRoom(roomTabs[0], false);

// ── 5. Interactive Multi-Tab Terminal Showcase ──────────────────────
const ideTabs = document.querySelectorAll(".ide-tab");
const ideFloor = document.getElementById("ide-floor");
const ideTitle = document.getElementById("ide-title");
const ideCode = document.getElementById("ide-code");
const ideGutter = document.getElementById("ide-gutter");
const hintToggle = document.getElementById("hint-toggle");
const hintDrawer = document.getElementById("ide-hint-drawer");
const hintText = document.getElementById("ide-hint-text");
const vecBtns = document.querySelectorAll(".vec-btn");
const runBtn = document.getElementById("run-preview-btn");
const consoleEl = document.getElementById("preview-console");

let currentTaskKey = "clean";
let currentVecKey = "standard";
let runTimers = [];

function renderTask() {
  const t = TASKS[currentTaskKey];
  if (!t) return;
  if (ideFloor) ideFloor.textContent = t.floor;
  if (ideTitle) ideTitle.textContent = t.title;
  if (hintText) hintText.textContent = t.hint;
  if (ideCode) ideCode.innerHTML = t.code;
  if (ideGutter) {
    const lineCount = t.code.split("\n").length;
    ideGutter.innerHTML = Array.from({ length: lineCount }, (_, i) => i + 1).join("<br/>");
  }
  if (consoleEl) {
    consoleEl.innerHTML = `<div class="con-line con-muted">› Ready [${currentVecKey} vector]. Press Run Check (or Ctrl+Enter) to verify this bulkhead.</div>`;
  }
}

function runCheck() {
  const t = TASKS[currentTaskKey];
  if (!t || !consoleEl || !runBtn) return;
  const vec = t.vectors[currentVecKey] || t.vectors.standard;

  runTimers.forEach(clearTimeout);
  runTimers = [];
  consoleEl.innerHTML = "";
  runBtn.disabled = true;

  vec.lines.forEach((line, i) => {
    const id = setTimeout(() => {
      const div = document.createElement("div");
      div.className = `con-line ${line.cls}`;
      div.textContent = line.text;
      consoleEl.appendChild(div);
      if (i === vec.lines.length - 1) {
        runBtn.disabled = false;
      }
    }, REDUCED_MOTION ? 0 : i * 210);
    runTimers.push(id);
  });
}

ideTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    currentTaskKey = tab.dataset.task;
    ideTabs.forEach((b) => {
      const active = b === tab;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    if (hintDrawer && hintToggle) {
      hintDrawer.hidden = true;
      hintToggle.setAttribute("aria-expanded", "false");
    }
    renderTask();
  });
});

vecBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentVecKey = btn.dataset.vec;
    vecBtns.forEach((b) => b.classList.toggle("active", b === btn));
    if (consoleEl) {
      consoleEl.innerHTML = `<div class="con-line con-muted">› Vector switched to [${currentVecKey}]. Press Run Check to test.</div>`;
    }
  });
});

if (hintToggle && hintDrawer) {
  hintToggle.addEventListener("click", () => {
    const isHidden = hintDrawer.hidden;
    hintDrawer.hidden = !isHidden;
    hintToggle.setAttribute("aria-expanded", String(isHidden));
  });
}

if (runBtn) runBtn.addEventListener("click", runCheck);
renderTask();

// ── 6. Precision Star Rating Simulator (mirrors backend/app/stars.py) ─
const slMargin = document.getElementById("sl-margin");
const slAttempts = document.getElementById("sl-attempts");
const slTime = document.getElementById("sl-time");
const valMargin = document.getElementById("val-margin");
const valAttempts = document.getElementById("val-attempts");
const valTime = document.getElementById("val-time");
const radialFill = document.getElementById("radial-fill");
const calcScore = document.getElementById("calc-score");
const calcTier = document.getElementById("calc-tier");
const calcBand = document.getElementById("calc-band");
const chipM = document.getElementById("chip-m");
const chipA = document.getElementById("chip-a");
const chipT = document.getElementById("chip-t");
const starSvgs = Array.from(document.querySelectorAll("#calc-stars .star-svg"));
const presetBtns = document.querySelectorAll(".preset-btn");

const CIRC = 2 * Math.PI * 58; // 364.42
let maxAttempts = 5;

function paintSliderTrack(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const val = Number(input.value);
  const pct = max === min ? 100 : ((val - min) / (max - min)) * 100;
  input.style.background = `linear-gradient(90deg, #FFD400 0%, #FFD400 ${pct}%, rgba(242,237,228,0.14) ${pct}%)`;
}

function updateStarCalc() {
  if (!slMargin || !slAttempts || !slTime) return;
  const margin = Number(slMargin.value) / 100;
  const attemptsUsed = Number(slAttempts.value);
  const attemptsScore = maxAttempts <= 1 ? 1 : Math.max(0, 1 - (attemptsUsed - 1) / (maxAttempts - 1));
  const timeScore = Number(slTime.value) / 100;

  const pM = 0.5 * margin;
  const pA = 0.25 * attemptsScore;
  const pT = 0.25 * timeScore;
  const composite = pM + pA + pT;
  const stars = composite >= 0.75 ? 3 : composite >= 0.4 ? 2 : 1;

  paintSliderTrack(slMargin);
  paintSliderTrack(slAttempts);
  paintSliderTrack(slTime);

  if (valMargin) valMargin.textContent = `${slMargin.value}%`;
  if (valAttempts) valAttempts.textContent = `${attemptsUsed} / ${maxAttempts}`;
  if (valTime) valTime.textContent = `${slTime.value}%`;

  if (chipM) chipM.textContent = pM.toFixed(2);
  if (chipA) chipA.textContent = pA.toFixed(2);
  if (chipT) chipT.textContent = pT.toFixed(2);

  if (calcScore) calcScore.textContent = composite.toFixed(2);
  if (radialFill) {
    radialFill.style.strokeDashoffset = String(CIRC * (1 - Math.min(1, Math.max(0, composite))));
  }

  starSvgs.forEach((svg, idx) => svg.classList.toggle("lit", idx < stars));

  if (calcTier) {
    calcTier.textContent =
      stars === 3
        ? "3 STARS · MASTER CLEAR"
        : stars === 2
        ? "2 STARS · SOLID CLEAR"
        : "1 STAR · THRESHOLD BREACH";
  }

  if (calcBand) {
    calcBand.textContent =
      stars === 3
        ? "Elite run — strong accuracy margin, clean attempts, and ample sector clock remaining."
        : stars === 2
        ? "Solid clear with comfortable margin — trim attempts or save clock to cross 0.75."
        : "Door unlocked under tight margin or clock pressure. Replay for a higher rating.";
  }
}

presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    maxAttempts = Number(btn.dataset.max || 5);
    presetBtns.forEach((b) => b.classList.toggle("active", b === btn));
    if (slAttempts) {
      slAttempts.max = String(maxAttempts);
      if (Number(slAttempts.value) > maxAttempts) slAttempts.value = String(maxAttempts);
    }
    updateStarCalc();
  });
});

[slMargin, slAttempts, slTime].forEach((el) => {
  if (el) el.addEventListener("input", updateStarCalc);
});
updateStarCalc();

// ── 7. Interactive Tactile Keycap Rig + Ctrl+Enter Shortcut ──────────
const keycaps = Array.from(document.querySelectorAll(".keycap-item"));
const keyReadout = document.getElementById("key-live-readout");
const keyReadoutText = document.getElementById("key-live-text");
let readoutTimer = 0;

function flashKeycap(item, label) {
  item.classList.add("pressed");
  if (keyReadout && keyReadoutText) {
    keyReadout.classList.add("active");
    keyReadoutText.textContent = label;
    clearTimeout(readoutTimer);
    readoutTimer = setTimeout(() => {
      keyReadout.classList.remove("active");
    }, 2600);
  }
}

keycaps.forEach((item) => {
  item.addEventListener("click", () => {
    flashKeycap(item, `${item.querySelector(".cap-label")?.textContent || "Key"} — ${item.dataset.action}`);
    setTimeout(() => item.classList.remove("pressed"), 190);
  });
});

window.addEventListener("keydown", (e) => {
  // Ctrl+Enter / Cmd+Enter runs the terminal preview check
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    const term = document.getElementById("terminal");
    if (term) {
      const r = term.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) {
        e.preventDefault();
        runCheck();
      }
    }
  }

  const matched = keycaps.find((k) => (k.dataset.keys || "").split(",").includes(e.code));
  if (matched) {
    flashKeycap(matched, `${matched.querySelector(".cap-label")?.textContent || e.code} — ${matched.dataset.action}`);
  }
});

window.addEventListener("keyup", (e) => {
  keycaps.forEach((k) => {
    if ((k.dataset.keys || "").split(",").includes(e.code)) {
      k.classList.remove("pressed");
    }
  });
});
