// Bootstraps BlackVault 5-Floor Research Tower (`tower.html`) on Three.js r188 (0.188.0)
import { installThreeAsBabylon } from "./threeFromBabylon.js";

installThreeAsBabylon();
import("../babylonGame.js").catch((err) => {
  console.error("[BlackVault] Failed to start Tower on Three.js r188:", err);
});
