// Bootstraps BlackVault Corporate Data Heist (`babylon.html`) on Three.js r188 (0.188.0)
import { installThreeAsBabylon } from "./threeFromBabylon.js";

installThreeAsBabylon();
import("../heist/main.js").catch((err) => {
  console.error("[BlackVault] Failed to start Heist on Three.js r188:", err);
});
