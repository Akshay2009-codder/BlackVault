// BlackVault — Unified Contextual Interaction Registry
// One reusable system for doors, elevator call panels, interior floor panel,
// data consoles, rooftop stairwell access & extraction SUV. Zero conflicting prompts!

export function createInteractionSystem() {
  const items = new Map();
  let active = null;
  let lastTriggerTs = 0;

  return {
    register(id, spec) {
      items.set(id, { id, priority: 1, radius: 2.8, key: "E", locked: false, enabled: true, ...spec });
    },
    unregister(id) {
      items.delete(id);
      if (active?.id === id) active = null;
    },
    clearByPrefix(prefix) {
      for (const id of Array.from(items.keys())) {
        if (id.startsWith(prefix)) items.delete(id);
      }
      if (active?.id?.startsWith(prefix)) active = null;
    },
    clear() {
      items.clear();
      active = null;
    },
    update(px, pz, floorId) {
      let best = null;
      let bestScore = Infinity;

      items.forEach((it) => {
        if (!it.enabled) return;
        if (typeof it.floorId === "number" && it.floorId !== floorId) return;
        if (typeof it.isAvailable === "function" && !it.isAvailable()) return;
        const dx = px - it.x;
        const dz = pz - it.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= it.radius) {
          // Prioritize closer objects with higher priority weight
          const score = dist - (it.priority || 1) * 0.45;
          if (score < bestScore) {
            bestScore = score;
            best = it;
          }
        }
      });

      active = best;
      return active;
    },
    getActive: () => active,
    trigger() {
      if (!active) return false;
      const now = performance.now();
      if (now - lastTriggerTs < 240) return false; // prevent double-fire conflicts
      lastTriggerTs = now;
      if (typeof active.onInteract === "function") {
        active.onInteract(active);
        return true;
      }
      return false;
    },
  };
}
