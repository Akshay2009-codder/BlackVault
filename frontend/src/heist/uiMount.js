// Modular HTML Partial Mounter for BlackVault Heist (babylon.html)
// Keeps babylon.html a minimal frame-0 boot shell while mounting each UI surface
// from its own dedicated HTML partial and rewriting brand asset URLs for Vite builds.

import heroVaultUrl from "../../assets/brand/hero-vault.jpg";
import logoSvgUrl from "../../assets/brand/blackvault-logo.svg";

import mainMenuHtml from "./partials/main-menu.html?raw";
import hudHtml from "./partials/hud.html?raw";
import cutsceneHtml from "./partials/cutscene.html?raw";
import modalsHtml from "./partials/modals.html?raw";
import ideHtml from "./partials/ide.html?raw";
import elevatorPanelHtml from "./partials/elevator-panel.html?raw";

const PARTIALS = [mainMenuHtml, hudHtml, elevatorPanelHtml, cutsceneHtml, modalsHtml, ideHtml];

function resolveBrandAssets(html) {
  return html
    .replaceAll("assets/brand/hero-vault.jpg", heroVaultUrl)
    .replaceAll("assets/brand/blackvault-logo.svg", logoSvgUrl);
}

/** Idempotently mounts all Heist UI HTML partials into #heist-ui-root. */
export function mountHeistUI(rootId = "heist-ui-root") {
  if (document.getElementById("main-menu")) return false;
  const root = document.getElementById(rootId) || document.body;
  const tpl = document.createElement("template");
  tpl.innerHTML = PARTIALS.map(resolveBrandAssets).join("\n");
  root.appendChild(tpl.content);
  return true;
}
