#!/usr/bin/env node
/**
 * Captures the app's screens in demo mode (sample data, no backend) in light and dark.
 *
 *   pnpm screenshots                    # writes website/src/assets/screenshots
 *   pnpm screenshots -- --out <dir>     # somewhere else, e.g. for a design review
 *   pnpm screenshots -- --only reader   # one shot
 *
 * Uses the installed Google Chrome through playwright-core, so nothing is downloaded.
 */
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { createServer } from "vite";

// `pnpm screenshots -- --out dir` hands the script a leading "--"; skip it.
const args = process.argv.slice(2);
if (args[0] === "--") args.shift();

const { values } = parseArgs({
  args,
  options: {
    out: { type: "string", default: "website/src/assets/screenshots" },
    only: { type: "string" },
    theme: { type: "string" },
  },
});

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 393, height: 852 };

/** @type {{ name: string; path: string; size?: {width:number;height:number}; prepare?: (page: import("playwright-core").Page) => Promise<void> }[]} */
const SHOTS = [
  { name: "home", path: "/" },
  { name: "notebook", path: "/notebooks/psych" },
  {
    name: "reader",
    path: "/notebooks/psych/sources/learning",
    prepare: async (page) => {
      await page.getByText("Familiarity is not the same as recall.").first().waitFor();
    },
  },
  {
    // With the table of contents open beside the slides.
    name: "pdf",
    path: "/notebooks/psych/sources/lecture",
    prepare: async (page) => {
      await page.locator(".react-pdf__Page__canvas").first().waitFor({ timeout: 15_000 });
      await page.keyboard.press("c");
      await page.getByRole("navigation", { name: "Table of contents" }).waitFor();
    },
  },
  {
    // Just the text: sidebar hidden and the notes panel closed.
    name: "reading",
    path: "/notebooks/psych/sources/learning",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Hide sidebar" }).click();
      await page.getByRole("button", { name: "Close panel" }).click();
    },
  },
  { name: "word", path: "/notebooks/psych/sources/seminar" },
  { name: "image", path: "/notebooks/psych/sources/curve" },
  {
    name: "gallery",
    path: "/notebooks/psych/images",
    prepare: async (page) => {
      await page.waitForFunction(() =>
        [...document.images].every((image) => image.complete && image.naturalWidth > 0),
      );
    },
  },
  { name: "page", path: "/notebooks/psych/pages/summary" },
  {
    name: "review",
    path: "/review",
    prepare: async (page) => {
      await page.getByRole("button", { name: /show answer/i }).click();
    },
  },
  { name: "phone-home", path: "/", size: PHONE },
  { name: "phone-notebook", path: "/notebooks/psych", size: PHONE },
  { name: "phone-reader", path: "/notebooks/psych/sources/learning", size: PHONE },
];

const outDir = resolve(values.out);
await mkdir(outDir, { recursive: true });

const server = await createServer({ logLevel: "error", server: { port: 1431 } });
await server.listen();
const base = server.resolvedUrls?.local[0] ?? "http://localhost:1431/";

const browser = await chromium.launch({ channel: "chrome" });
const themes = values.theme ? [values.theme] : ["light", "dark"];
let failures = 0;

try {
  for (const theme of themes) {
    for (const shot of SHOTS) {
      if (values.only && !shot.name.includes(values.only)) continue;
      const size = shot.size ?? DESKTOP;
      const context = await browser.newContext({
        viewport: size,
        deviceScaleFactor: 2,
        colorScheme: /** @type {"light" | "dark"} */ (theme),
        reducedMotion: "reduce",
        isMobile: size === PHONE,
        hasTouch: size === PHONE,
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => console.error(`  ${shot.name}: ${error.message}`));
      try {
        await page.goto(`${base}demo.html?path=${encodeURIComponent(shot.path)}`);
        await page.waitForLoadState("networkidle");
        await shot.prepare?.(page);
        await page.waitForTimeout(500);
        const file = resolve(outDir, `${shot.name}-${theme}.png`);
        await page.screenshot({ path: file });
        console.log(`  ${shot.name}-${theme}.png`);
      } catch (error) {
        failures += 1;
        console.error(
          `  ${shot.name}-${theme} failed: ${error instanceof Error ? error.message : error}`,
        );
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}

process.exitCode = failures ? 1 : 0;
