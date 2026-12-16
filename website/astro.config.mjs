import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

// Served from GitHub Pages at https://cracksofdoom.github.io/cerebral/. For a custom domain,
// set SITE_URL (and BASE_PATH=/) in the deploy workflow.
export default defineConfig({
  site: process.env.SITE_URL ?? "https://cracksofdoom.github.io",
  base: process.env.BASE_PATH ?? "/cerebral",
  trailingSlash: "ignore",
  integrations: [sitemap()],
  devToolbar: { enabled: false },
});
