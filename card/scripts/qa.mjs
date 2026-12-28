import { existsSync } from "node:fs";
import process from "node:process";
import { chromium } from "playwright-core";
import AxeBuilder from "@axe-core/playwright";
import { preview } from "vite";

const PORT = 4174;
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
  throw new Error(
    "Chrome не найден. Укажите путь к исполняемому файлу через CHROME_PATH.",
  );
}

const failures = [];
let checks = 0;

function check(condition, message) {
  checks += 1;
  if (condition) {
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ ${message}`);
    failures.push(message);
  }
}

function section(title) {
  console.log(`\n${title}`);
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
    await page.waitForTimeout(30);
  }

  // A fast programmatic scroll can skip lazy images before Chrome requests them.
  // Force them eager here so the QA can still verify that every asset resolves.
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
}

async function createPage(browser, options) {
  const context = await browser.newContext(options);
  const metrikaRequests = [];

  // Do not send local test visits to the production Metrika counter.
  // Return a tiny stub so the page can initialize its queue without network hits.
  await context.route(/^https:\/\/mc\.yandex\.ru\//, async (route) => {
    const url = route.request().url();
    metrikaRequests.push(url);
    if (url.includes("/metrika/tag.js")) {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript; charset=utf-8",
        body: "window.__metrikaStubLoaded = true;",
      });
      return;
    }
    await route.fulfill({ status: 204, body: "" });
  });

  const page = await context.newPage();
  const runtimeErrors = [];

  page.on("pageerror", (error) => runtimeErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });

  return { context, page, runtimeErrors, metrikaRequests };
}

const server = await preview({
  logLevel: "error",
  preview: {
    host: "127.0.0.1",
    port: PORT,
    strictPort: true,
    open: false,
  },
});
const baseUrl = `http://127.0.0.1:${PORT}/`;
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--no-sandbox"],
});

try {
  section("Desktop: содержательная часть и ссылки");
  const desktop = await createPage(browser, {
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "no-preference",
  });
  await desktop.context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: baseUrl,
  });
  await desktop.page.goto(baseUrl, { waitUntil: "networkidle" });
  await desktop.page.evaluate(() => document.fonts.ready);
  await scrollThrough(desktop.page);

  const desktopFacts = await desktop.page.evaluate(() => {
    const ctas = [...document.querySelectorAll("[data-cta]")];
    const copyButtons = [...document.querySelectorAll("[data-copy]")];
    const hashLinks = [...document.querySelectorAll('a[href^="#"]')].filter(
      (link) => link.getAttribute("href").length > 1,
    );
    const images = [...document.images];

    return {
      lang: document.documentElement.lang,
      title: document.title,
      description:
        document.querySelector('meta[name="description"]')?.getAttribute("content") ??
        "",
      h1Count: document.querySelectorAll("h1").length,
      h1: document.querySelector("h1")?.innerText ?? "",
      ctaCount: ctas.length,
      ctaHrefs: ctas.map((link) => link.href),
      ctaTargetsBlank: ctas.every((link) => link.target === "_blank"),
      ctaRelSponsored: ctas.every((link) =>
        link.rel.split(" ").includes("sponsored"),
      ),
      copyButtons: copyButtons.length,
      copyButtonsHaveCode: copyButtons.every((button) =>
        button.textContent.includes("YURY500"),
      ),
      missingHashTargets: hashLinks
        .map((link) => link.getAttribute("href"))
        .filter((href) => !document.querySelector(href)),
      brokenImages: images.filter(
        (image) => !image.complete || image.naturalWidth === 0,
      ).length,
      details: [...document.querySelectorAll(".faq-item")].map((item) => item.open),
      headingDots: [...document.querySelectorAll("h1, h2, h3")]
        .filter((heading) => heading.textContent.includes("."))
        .map((heading) => heading.textContent.trim()),
      countdownValues: [...document.querySelectorAll("[data-countdown]")].map(
        (countdown) =>
          [...countdown.querySelectorAll("[data-unit]")].map(
            (unit) => unit.textContent,
          ),
      ),
      metrika: (() => {
        const headCounter = [...document.head.querySelectorAll("script")].find(
          (script) =>
            script.textContent.includes("mc.yandex.ru/metrika/tag.js?id=116140660"),
        );
        const title = document.querySelector("title");
        const queuedCalls = Array.isArray(window.ym?.a) ? [...window.ym.a] : [];

        return {
          headCounter: Boolean(headCounter),
          beforeTitle: Boolean(
            headCounter &&
              title &&
              (headCounter.compareDocumentPosition(title) &
                Node.DOCUMENT_POSITION_FOLLOWING),
          ),
          initQueued: queuedCalls.some(
            (call) => call[0] === 116140660 && call[1] === "init",
          ),
          tagScript: [...document.scripts].some((script) =>
            (script.src || "").includes(
              "mc.yandex.ru/metrika/tag.js?id=116140660",
            ),
          ),
          noscriptPixel: [...document.querySelectorAll("noscript")].some((node) =>
            node.textContent.includes(
              "https://mc.yandex.ru/watch/116140660",
            ),
          ),
        };
      })(),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });

  check(desktopFacts.lang === "ru", "язык страницы — ru");
  check(desktopFacts.title.includes("YURY500"), "title содержит промокод");
  check(desktopFacts.description.includes("2 490"), "description содержит цену со скидкой");
  check(desktopFacts.h1Count === 1, "на странице один H1");
  check(
    desktopFacts.h1.includes("Одна карта") &&
      desktopFacts.h1.includes("подписки"),
    "H1 содержит ключевой оффер",
  );
  check(desktopFacts.ctaCount >= 5, "CTA повторяется в ключевых точках");
  check(
    new Set(desktopFacts.ctaHrefs).size === 1 &&
      desktopFacts.ctaHrefs[0] === "https://terexovbank.ru/i/EKNVVL",
    "все CTA ведут на партнёрскую ссылку",
  );
  check(desktopFacts.ctaTargetsBlank, "все CTA открываются в новой вкладке");
  check(desktopFacts.ctaRelSponsored, "у партнёрских ссылок есть rel=sponsored");
  check(
    desktopFacts.copyButtons >= 3 && desktopFacts.copyButtonsHaveCode,
    "кнопки копирования есть в каждом ключевом блоке",
  );
  check(
    desktopFacts.missingHashTargets.length === 0,
    "все якорные ссылки ведут к существующим секциям",
  );
  check(desktopFacts.brokenImages === 0, "все изображения загружены");
  check(
    desktopFacts.details.filter(Boolean).length === 1,
    "в FAQ открыт ровно один вопрос",
  );
  check(
    desktopFacts.headingDots.length === 0,
    "в заголовках нет точек",
  );
  check(
    desktopFacts.countdownValues.length === 2 &&
      desktopFacts.countdownValues.every(
        (values) => values.length === 4 && values.every((value) => /^\d{2}$/.test(value)),
      ),
    "два таймера показывают по четыре числовых значения",
  );
  check(
    desktopFacts.metrika.headCounter && desktopFacts.metrika.beforeTitle,
    "код Метрики стоит в head до title",
  );
  check(
    desktopFacts.metrika.initQueued &&
      desktopFacts.metrika.tagScript &&
      desktop.metrikaRequests.some((url) =>
        url.includes("mc.yandex.ru/metrika/tag.js?id=116140660"),
      ),
    "Метрика 116140660 инициализируется и запрашивает tag.js",
  );
  check(
    desktopFacts.metrika.noscriptPixel,
    "noscript-пиксель Метрики 116140660 присутствует",
  );
  check(
    desktopFacts.scrollWidth === desktopFacts.clientWidth,
    "на 1440px нет горизонтальной прокрутки",
  );
  check(desktop.runtimeErrors.length === 0, "в консоли нет ошибок JavaScript");

  section("Desktop: копирование промокода");
  await desktop.page.evaluate(() => navigator.clipboard.writeText("пусто"));
  await desktop.page.locator("[data-copy]").first().click();
  await desktop.page.waitForFunction(
    async () => (await navigator.clipboard.readText()) === "YURY500",
  );
  check(
    (await desktop.page.evaluate(() => navigator.clipboard.readText())) === "YURY500",
    "клик по кнопке копирует YURY500 в буфер обмена",
  );
  check(
    await desktop.page.locator("[data-copy]").first().evaluate((button) =>
      button.classList.contains("is-copied"),
    ),
    "кнопка показывает состояние «Скопировано»",
  );
  check(
    await desktop.page.locator("#toast").evaluate((node) =>
      node.classList.contains("is-visible"),
    ),
    "после копирования появляется подтверждение",
  );

  await desktop.page.evaluate(() => {
    navigator.clipboard.writeText("пусто");
    document.querySelectorAll("[data-cta]").forEach((link) => {
      link.addEventListener("click", (event) => event.preventDefault(), {
        once: true,
      });
    });
  });
  await desktop.page.locator(".offer-main [data-cta]").click();
  await desktop.page.waitForFunction(
    async () => (await navigator.clipboard.readText()) === "YURY500",
  );
  check(
    (await desktop.page.evaluate(() => navigator.clipboard.readText())) === "YURY500",
    "переход по CTA также копирует промокод",
  );
  check(
    await desktop.page.locator("[data-copy]").first().evaluate((button) =>
      button.classList.contains("is-copied"),
    ),
    "после перехода по CTA все кнопки кода показывают успех",
  );

  section("Desktop: FAQ и доступность");
  const faqItems = desktop.page.locator(".faq-item");
  await faqItems.nth(1).locator("summary").click();
  check(
    (await faqItems.nth(1).getAttribute("open")) !== null &&
      (await faqItems.nth(0).getAttribute("open")) === null,
    "аккордеон FAQ переключает вопросы",
  );

  const axeResults = await new AxeBuilder({ page: desktop.page }).analyze();
  const seriousAxe = axeResults.violations.filter((violation) =>
    ["serious", "critical"].includes(violation.impact),
  );
  if (seriousAxe.length > 0) {
    console.error(
      seriousAxe
        .map(
          (violation) =>
            `    ${violation.id}: ${violation.help} — ${violation.nodes
              .slice(0, 4)
              .map((node) => node.target.join(" "))
              .join(", ")}`,
        )
        .join("\n"),
    );
  }
  check(
    seriousAxe.length === 0,
    "axe не находит серьёзных или критических нарушений доступности",
  );

  await desktop.context.close();

  section("Mobile: адаптив, липкая кнопка и переполнение");
  const mobile = await createPage(browser, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await mobile.page.goto(baseUrl, { waitUntil: "networkidle" });
  await mobile.page.evaluate(() => document.fonts.ready);
  await mobile.page.evaluate(() => {
    document.documentElement.style.scrollBehavior = "auto";
  });

  const mobileFacts = await mobile.page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    barVisible: document.getElementById("mobile-bar").classList.contains("is-visible"),
    barVisibility: getComputedStyle(document.getElementById("mobile-bar")).visibility,
    ctaUrl: document.querySelector("#mobile-bar [data-cta]")?.href,
    h1FitsHero:
      document.querySelector("h1").getBoundingClientRect().right <=
      document.querySelector(".hero").getBoundingClientRect().right,
    headingLinesFit: [...document.querySelectorAll(".hero-line")].every(
      (line) => line.scrollWidth <= line.clientWidth + 1,
    ),
    heroFactsFit: (() => {
      const facts = document.querySelector(".hero-facts");
      return facts.scrollWidth <= facts.clientWidth + 1;
    })(),
    serviceOverflowCount: [...document.querySelectorAll(".service-item span")].filter(
      (label) => label.scrollWidth > label.clientWidth + 1,
    ).length,
  }));

  check(
    mobileFacts.scrollWidth === mobileFacts.clientWidth,
    "на 390px нет горизонтальной прокрутки",
  );
  check(mobileFacts.ctaUrl === "https://terexovbank.ru/i/EKNVVL", "мобильная кнопка ведёт на партнёрскую ссылку");
  check(mobileFacts.h1FitsHero, "заголовок помещается в герой на 390px");
  check(mobileFacts.headingLinesFit, "строки H1 не обрезаются на 390px");
  check(mobileFacts.heroFactsFit, "факты в герое не выходят за сетку на 390px");
  check(mobileFacts.serviceOverflowCount === 0, "названия сервисов не обрезаны на 390px");
  check(
    !mobileFacts.barVisible && mobileFacts.barVisibility === "hidden",
    "на первом экране мобильная липкая кнопка скрыта",
  );

  await mobile.page.evaluate(() => {
    const benefits = document.querySelector("#benefits");
    window.scrollTo(0, benefits.getBoundingClientRect().top + window.scrollY + 150);
  });
  await mobile.page.waitForFunction(() =>
    document.getElementById("mobile-bar").classList.contains("is-visible"),
  );
  check(
    await mobile.page.locator("#mobile-bar").evaluate((node) =>
      node.classList.contains("is-visible"),
    ),
    "после прокрутки появляется мобильная кнопка",
  );

  await mobile.page.evaluate(() => {
    const finalPanel = document.querySelector(".final-panel");
    window.scrollTo(0, finalPanel.getBoundingClientRect().top + window.scrollY);
  });
  await mobile.page.waitForFunction(
    () => !document.getElementById("mobile-bar").classList.contains("is-visible"),
  );
  check(
    await mobile.page.locator("#mobile-bar").evaluate(
      (node) => !node.classList.contains("is-visible"),
    ),
    "около финального CTA мобильная кнопка не дублируется",
  );
  await mobile.context.close();

  section("Контрольные ширины");
  for (const width of [1280, 1024, 768, 360]) {
    const responsive = await createPage(browser, {
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    await responsive.page.goto(baseUrl, { waitUntil: "networkidle" });
    const sizes = await responsive.page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      overflows: [...document.querySelectorAll("main *")]
        .filter((node) => {
          const style = getComputedStyle(node);
          if (style.position === "absolute" || style.position === "fixed") return false;
          const rect = node.getBoundingClientRect();
          if (rect.width === 0 || rect.right <= document.documentElement.clientWidth + 1) {
            return false;
          }
          let parent = node.parentElement;
          while (parent && parent !== document.body) {
            const parentOverflow = getComputedStyle(parent).overflowX;
            if (["hidden", "clip", "auto", "scroll"].includes(parentOverflow)) {
              return false;
            }
            parent = parent.parentElement;
          }
          return true;
        })
        .slice(0, 5)
        .map((node) => `${node.tagName}.${node.className}`),
      headingLinesFit: [...document.querySelectorAll(".hero-line")].every(
        (line) => line.scrollWidth <= line.clientWidth + 1,
      ),
    }));
    check(
      sizes.scrollWidth === sizes.clientWidth &&
        sizes.overflows.length === 0 &&
        sizes.headingLinesFit,
      `на ${width}px нет горизонтальной прокрутки и выходящих блоков`,
    );
    await responsive.context.close();
  }
} catch (error) {
  console.error("\nQA упал с ошибкой:", error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

console.log(`\nПроверок: ${checks}, ошибок: ${failures.length}`);
if (failures.length > 0) {
  console.error(failures.map((failure) => `— ${failure}`).join("\n"));
  process.exitCode = 1;
}
