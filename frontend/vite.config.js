import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        game: resolve(__dirname, "game.html"),
        babylon: resolve(__dirname, "babylon.html"),
        tower: resolve(__dirname, "tower.html"),
      },
    },
  },
});
