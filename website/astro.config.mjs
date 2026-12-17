import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

// Served from GitHub Pages at https://cracksofdoom.github.io/cerebral/. The deploy workflow
// passes SITE_URL and BASE_PATH from Pages, which reports an empty path for a custom domain.
const basePath = process.env.BASE_PATH;

export default defineConfig({
  site: process.env.SITE_URL || "https://cracksofdoom.github.io",
  base: basePath === undefined ? "/cerebral" : basePath || "/",
  trailingSlash: "ignore",
  integrations: [sitemap()],
  devToolbar: { enabled: false },
  server: {
    host: "0.0.0.0",
    port: 4321,
  },
});
