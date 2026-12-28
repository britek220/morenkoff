import { existsSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";
import { preview } from "vite";

const root = resolve(import.meta.dirname, "..");
const PORT = 4176;
const chromeCandidates = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const chromePath = chromeCandidates.find((candidate) => existsSync(candidate));

if (!chromePath) {
  throw new Error("Chrome не найден. Укажите путь через CHROME_PATH.");
}

async function scrollThrough(page) {
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
  });
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );

  for (let y = 0; y < height; y += 600) {
    await page.evaluate((offset) => window.scrollTo(0, offset), y);
    await page.waitForTimeout(35);
  }

  await page.evaluate(() => {
    document.querySelectorAll('img[loading="lazy"]').forEach((image) => {
      image.loading = "eager";
    });
  });
  await page.waitForFunction(
    () => [...document.images].every((img) => img.complete && img.naturalWidth > 0),
    { timeout: 10000 },
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
}

async function isolateMetrika(context) {
  // Screenshot runs must not create real visits in the production counter.
  await context.route(/^https:\/\/mc\.yandex\.ru\//, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript; charset=utf-8",
      body: "window.__metrikaStubLoaded = true;",
    }),
  );
  return context;
}

const server = await preview({
  logLevel: "error",
  preview: { host: "127.0.0.1", port: PORT, strictPort: true, open: false },
});
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--no-sandbox"],
});
const url = `http://127.0.0.1:${PORT}/`;

try {
  // Desktop: first viewport and a full-page overview.
  const desktop = await isolateMetrika(
    await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    }),
  );
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(url, { waitUntil: "networkidle" });
  await desktopPage.evaluate(() => document.fonts.ready);
  await scrollThrough(desktopPage);
  await desktopPage.screenshot({
    path: resolve(root, "preview/desktop-hero.png"),
  });
  await desktopPage.screenshot({
    path: resolve(root, "preview/desktop-full.png"),
    fullPage: true,
  });
  await desktop.close();

  // Mobile hero at 2x for crisp inspection of the first viewport.
  const mobileHero = await isolateMetrika(
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    }),
  );
  const mobileHeroPage = await mobileHero.newPage();
  await mobileHeroPage.goto(url, { waitUntil: "networkidle" });
  await mobileHeroPage.evaluate(() => document.fonts.ready);
  await mobileHeroPage.screenshot({
    path: resolve(root, "preview/mobile-hero.png"),
  });
  await mobileHero.close();

  // Full mobile page at 1x to keep the long screenshot manageable.
  const mobileFull = await isolateMetrika(
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    }),
  );
  const mobileFullPage = await mobileFull.newPage();
  await mobileFullPage.goto(url, { waitUntil: "networkidle" });
  await mobileFullPage.evaluate(() => document.fonts.ready);
  await scrollThrough(mobileFullPage);
  await mobileFullPage.waitForFunction(
    () => !document.getElementById("mobile-bar").classList.contains("is-visible"),
  );
  await mobileFullPage.screenshot({
    path: resolve(root, "preview/mobile-full.png"),
    fullPage: true,
  });
  await mobileFull.close();

  console.log("Скриншоты обновлены:");
  console.log("  preview/desktop-hero.png — 1440×1000");
  console.log("  preview/desktop-full.png — вся страница, 1440px");
  console.log("  preview/mobile-hero.png — 390×844 @2x");
  console.log("  preview/mobile-full.png — вся страница, 390px");
} finally {
  await browser.close();
  await new Promise((resolveClose) => server.httpServer.close(resolveClose));
}
