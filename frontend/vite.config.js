import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  publicDir: "public",
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        game: resolve(__dirname, "game.html"),
        babylon: resolve(__dirname, "babylon.html"),
        tower: resolve(__dirname, "tower.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/examples/jsm/")) return "three-addons";
          if (id.includes("node_modules/three/")) return "three-core";
        },
      },
    },
  },
});
