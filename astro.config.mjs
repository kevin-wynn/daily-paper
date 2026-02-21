// @ts-check
import { defineConfig } from 'astro/config';

import node from "@astrojs/node";
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react()],

  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ["better-sqlite3"],
    },
    ssr: {
      external: ["better-sqlite3", "crypto"],
    },
  },

  adapter: node({
    mode: "standalone",
  }),
});