import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dirname, "..");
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
  throw new Error("Chrome не найден. Укажите CHROME_PATH.");
}

const font = (name) =>
  `data:font/woff2;base64,${readFileSync(
    resolve(root, "src/assets/fonts", name),
  ).toString("base64")}`;
const dataUrl = (mime, path) =>
  `data:${mime};base64,${readFileSync(resolve(root, path)).toString("base64")}`;

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<style>
@font-face{font-family:Onest;font-style:normal;font-weight:400 900;font-display:swap;src:url(${font("onest-cyrillic.woff2")}) format("woff2");}
@font-face{font-family:Onest;font-style:normal;font-weight:400 900;font-display:swap;src:url(${font("onest-latin.woff2")}) format("woff2");}
*{box-sizing:border-box}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{font-family:Onest,"Helvetica Neue",Arial,sans-serif;background:#18142f;color:#fff}
.cover{position:relative;width:1200px;height:630px;overflow:hidden;isolation:isolate;background:#18142f}
.cover::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,#17132d 0%,#18142f 38%,rgba(24,20,47,.95) 48%,rgba(24,20,47,.46) 64%,rgba(24,20,47,0) 82%)}
.art{position:absolute;z-index:0;right:-75px;top:50%;width:785px;transform:translateY(-50%)}
.art img{display:block;width:100%;height:auto;mask-image:linear-gradient(to bottom,transparent 0%,#000 9%,#000 91%,transparent 100%);-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 9%,#000 91%,transparent 100%)}
.copy{position:relative;z-index:3;width:625px;padding:43px 0 0 58px}
.logo{display:block;width:156px;height:auto}
.eyebrow{display:inline-flex;align-items:center;gap:10px;margin-top:27px;padding:8px 13px;border:1px solid rgba(255,255,255,.18);border-radius:999px;background:rgba(255,255,255,.06);font-size:11px;font-weight:650;letter-spacing:.105em;text-transform:uppercase;color:#d7d1e5}
.dot{width:7px;height:7px;border-radius:50%;background:#d9ff63;box-shadow:0 0 0 4px rgba(217,255,99,.11)}
h1{margin:20px 0 0;font-size:67px;font-weight:850;line-height:.93;letter-spacing:-.062em}
h1 span{color:#d9ff63}
.bottom{display:flex;align-items:center;gap:17px;margin-top:22px}
.price{display:flex;align-items:baseline;gap:10px;white-space:nowrap}
.price s{font-size:19px;color:#a6a0b9;font-weight:500}
.price strong{font-size:48px;font-weight:850;line-height:.9;letter-spacing:-.058em}
.price small{font-size:26px;font-weight:700;letter-spacing:-.025em}
.badge{align-self:center;padding:6px 9px;border-radius:8px;background:#d9ff63;color:#18142f;font-size:13px;font-weight:800;line-height:1}
.code{display:flex;align-items:center;gap:9px;padding:10px 14px 10px 12px;border:1px solid rgba(255,255,255,.23);border-radius:13px;background:rgba(255,255,255,.065)}
.code span{color:#c4bed6;font-size:10px;font-weight:600;letter-spacing:.11em;text-transform:uppercase}
.code strong{color:#d9ff63;font-size:17px;font-weight:800;letter-spacing:.055em}
.foot{position:absolute;z-index:3;left:58px;bottom:39px;display:flex;align-items:center;gap:10px;color:#d1cbe1;font-size:15px;font-weight:500}
.foot i{display:block;width:5px;height:5px;border-radius:50%;background:#d9ff63}
.stamp{position:absolute;z-index:4;right:69px;top:52px;display:flex;width:114px;height:114px;flex-direction:column;align-items:center;justify-content:center;border-radius:50%;background:#d9ff63;color:#18142f;text-align:center;transform:rotate(8deg);box-shadow:0 18px 50px rgba(5,4,15,.32)}
.stamp span{font-size:9px;font-weight:750;letter-spacing:.13em;text-transform:uppercase}
.stamp strong{margin-top:2px;font-size:31px;font-weight:850;line-height:1;letter-spacing:-.055em}
.stamp small{max-width:80px;margin-top:3px;font-size:9px;font-weight:600;line-height:1.15}
</style>
</head>
<body>
<div class="cover">
  <div class="art"><img src="${dataUrl("image/webp", "public/assets/images/terexov-card-hero.webp")}" alt=""></div>
  <div class="copy">
    <img class="logo" src="${dataUrl("image/svg+xml", "public/assets/images/terexov-logo.svg")}" alt="">
    <div class="eyebrow"><span class="dot"></span>Ограниченный выпуск · 1 карта на человека</div>
    <h1>Одна карта<br>Все зарубежные<br><span>подписки</span></h1>
    <div class="bottom">
      <div class="price"><s>2 990 ₽</s><strong>2 490 <small>₽</small></strong><span class="badge">−500 ₽</span></div>
      <div class="code"><span>Промокод</span><strong>YURY500</strong></div>
    </div>
  </div>
  <div class="foot"><i></i>Бесплатное обслуживание<i></i>0% комиссия за операции<i></i>Карта на 3 года</div>
  <div class="stamp"><span>выгода</span><strong>−500 ₽</strong><small>по промокоду</small></div>
</div>
</body>
</html>`;

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--no-sandbox"],
});

try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: resolve(root, "public/assets/images/og-cover.jpg"),
    type: "jpeg",
    quality: 91,
  });
  console.log("og-cover.jpg создан: 1200×630");
} finally {
  await browser.close();
}
