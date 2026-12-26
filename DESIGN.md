# BlackVault — Design System

## Identity & Mood
Sharp architectural tactical minimalism: **Obsidian Void**, warm **Paper**, and decisive **Alert Yellow**. Every surface uses thin hairline borders, subtle top specular highlights, crisp tabular numerals, and flat zero-bloat elevation — never rounded glassmorphism soup or neon glow halos.

## Color Tokens (`frontend/src/heist/styles/tokens.css`)
| Role | Token | Hex | Contrast vs Obsidian (`#0E0E0E`) |
|---|---|---|---|
| Void (canvas / IDE well) | `--bg` | `#080808` | — |
| Deep well (console) | `--bg-deep` | `#050505` | — |
| Obsidian (panels / modals) | `--bg-obsidian` | `#0E0E0E` | — |
| Surface (resting chips) | `--bg-surface` | `#141414` | — |
| Elevated (hover / active tab) | `--bg-sq-elev` | `#1C1C1C` | — |
| Paper (primary ink) | `--ink` | `#F2EDE4` | **16.56:1** |
| Secondary ink (prose) | `--ink-2` | `#D8D2C8` | **12.84:1** |
| Muted ink (metadata/labels) | `--muted` | `#A3A3A3` | **7.65:1** |
| Subtle ink (line nos/separators) | `--dim` | `#8A857C` | **5.18:1** (5.46:1 on `#080808`, AA pass) |
| Primary accent (Alert Yellow) | `--accent` | `#FFD400` | **13.49:1** (`#080808` on yellow: **13.99:1**) |
| Accent hover | `--accent-hover` | `#FFE047` | — |
| Success / Clear / Exfil | `--green` | `#22C55E` | **8.47:1** |
| Info / Hidden / Neutral AI | `--cyan` | `#38BDF8` | **9.01:1** |
| Danger / Alert / Error | `--red` | `#F43F5E` | **5.26:1** |

## Typography
- **Display & UI:** `Archivo` (`500–900`), tight display tracking (`-0.04em` floor), `text-wrap: balance` on headlines.
- **Data, Keycaps, Code & Telemetry:** `JetBrains Mono` (`400–700`, self-hosted `.woff2` fallback in `frontend/public/fonts/`), `font-variant-numeric: tabular-nums` on every counter, timer, percentage, and coordinate.
- **Minimum floor:** Keep primary readable copy and interactive labels ≥ `11px`. Monospace is reserved for code, data, keybinds, callsigns, and numeric telemetry.

## Geometry, Elevation & Blur Discipline
- **Sharp radii (unified across routes):** `--r-xs: 2px`, `--r-sm: 3px`, `--r-md: 4px`, `--r-lg: 6px`.
- **Full hairline borders only:** Never place a colored bar down one side of a rounded box; differentiate states via full tinted borders, surface tints, or leading icon/badge.
- **Compositor restraint:** Permanent gameplay HUD panels use solid-tinted `rgba(11, 12, 15, 0.90)` + `inset 0 1px 0 rgba(242, 237, 228, 0.08)` top specular edge — no stacked per-frame `backdrop-filter: blur()` over the WebGL2 canvas. Backdrop blur is reserved for modal/IDE overlays and disabled under `performance` quality.

## Motion & States
- **Primary curve:** `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` (`140ms–320ms`).
- GPU-only transforms (`transform`, `opacity`) for meters (`scaleX`), prompts, detection banner, and radio cards.
- Honor `@media (prefers-reduced-motion: reduce)`.
- **Browser surfaces themed:** `::selection` (Alert Yellow / Void), `caret-color`, thin dark scrollbars, `2px` yellow `:focus-visible` outline, `text-underline-offset: 3px`.

## Iconography & Accessibility
- Use inline authored `.bv-icon` SVGs (`1.85px` square stroke, miter join) — never stray emojis or unicode glyphs standing in for icons.
- Every modal (`#pause-menu`, `#settings-modal`, `#controls-modal`, `#mission-failed-modal`, `#mission-complete-modal`, `#pycharm-ide`) traps keyboard focus, opens at a deterministic first control, closes cleanly from the top of the modal stack on `Esc`, and restores trigger focus.
- Distinct z-index layers: `#scene` `0` < `#alert-vignette` `15` < `#heist-hud` `40` < `.prompt-pill` `45` < `.radio-card` `60` < `#cutscene-overlay` `160` < `#mission-title-flash` `180` < `#main-menu` `200` < `#pause-menu` `250` < `#settings-modal` `260` < `#controls-modal` `265` < `#elevator-transition` `270` < `#pycharm-ide` `300` < `#boot-overlay` `9000`.
