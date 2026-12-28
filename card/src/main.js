import "./style.css";
import { campaign } from "./config.js";
import { formatDeadlineLabel, getTimeLeft } from "./countdown.js";

const root = document.documentElement;
const header = document.getElementById("site-header");
const mobileBar = document.getElementById("mobile-bar");
const heroOffer = document.getElementById("offer");
const finalPanel = document.querySelector(".final-panel");
const toast = document.getElementById("toast");
const toastText = document.getElementById("toast-text");
const copyButtons = [...document.querySelectorAll("[data-copy]")];
const ctaLinks = [...document.querySelectorAll("[data-cta]")];
const deadlineMs = Date.parse(campaign.endsAt);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const copyResetTimers = new WeakMap();
let toastTimer;
let countdownInterval;
let expiredHandled = false;

function updateDeadlineCopy() {
  const label = formatDeadlineLabel(deadlineMs, campaign.timeZone);
  const previousLabel = "27.12.2026, 23:59 МСК";
  if (!label || label === previousLabel) return;

  const textNodes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue?.includes(previousLabel)) {
      textNodes.push(walker.currentNode);
    }
  }

  textNodes.forEach((node) => {
    node.nodeValue = node.nodeValue.replaceAll(previousLabel, label);
  });
}

function track(event, params = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });
}

function showToast(message, isError = false) {
  if (!toast || !toastText) return;

  window.clearTimeout(toastTimer);
  toastText.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 3200);
}

function fallbackCopy(text) {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.top = "-1000px";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.focus();
  field.select();
  field.setSelectionRange(0, field.value.length);

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();

  return copied;
}

async function copyPromoCode() {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(campaign.promoCode);
      return true;
    } catch {
      // Permission can be denied by the browser or by the embedding page.
      // Fall through to the selection-based method for the current gesture.
    }
  }

  return fallbackCopy(campaign.promoCode);
}

function resetCopyButton(button) {
  button.classList.remove("is-copied");
  button.setAttribute(
    "aria-label",
    `${campaign.promoCode} — копировать промокод`,
  );
}

function markCopied() {
  copyButtons.forEach((button) => {
    window.clearTimeout(copyResetTimers.get(button));
    button.classList.add("is-copied");
    button.setAttribute(
      "aria-label",
      `${campaign.promoCode} — скопировано`,
    );

    const timer = window.setTimeout(() => {
      resetCopyButton(button);
    }, 2600);

    copyResetTimers.set(button, timer);
  });
}

copyButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const copied = await copyPromoCode();

    if (copied) {
      markCopied();
      showToast(
        `Промокод ${campaign.promoCode} скопирован. Вставьте его в поле «Промокод» при оформлении.`,
      );
      track("promo_copy", { promo_code: campaign.promoCode });
    } else {
      showToast(
        `Не удалось скопировать автоматически. Промокод: ${campaign.promoCode}`,
        true,
      );
    }
  });
});

ctaLinks.forEach((link) => {
  link.href = campaign.affiliateUrl;

  link.addEventListener("click", () => {
    const owner = link.closest("section, header, footer, .mobile-bar");
    const ctaLocation = owner?.id || owner?.className || "unknown";
    track("cta_click", {
      cta_location: ctaLocation,
      promo_code: campaign.promoCode,
    });

    // The code is copied without blocking navigation to the partner checkout.
    copyPromoCode().then((copied) => {
      if (copied) {
        markCopied();
        showToast(
          `Промокод ${campaign.promoCode} скопирован. Вставьте его в поле «Промокод» при оформлении.`,
        );
      }
    });
  });
});

document.querySelectorAll(".faq-item").forEach((item) => {
  item.addEventListener("toggle", () => {
    if (!item.open) return;
    const question = item.querySelector("summary span")?.textContent?.trim();
    track("faq_open", { question });
  });
});

function setCountdownValues(parts) {
  document.querySelectorAll("[data-countdown]").forEach((countdown) => {
    ["days", "hours", "minutes", "seconds"].forEach((unit) => {
      const node = countdown.querySelector(`[data-unit="${unit}"]`);
      if (node && node.textContent !== parts[unit]) {
        node.textContent = parts[unit];
      }
    });
  });
}

function showExpiredState() {
  if (expiredHandled) return;
  expiredHandled = true;
  root.dataset.campaign = "expired";

  const banner = document.createElement("div");
  banner.className = "expired-banner";
  banner.setAttribute("role", "status");
  banner.innerHTML =
    'Срок действия промокода истёк. Актуальную цену смотрите ' +
    '<a href="https://terexovbank.ru/" target="_blank" rel="noopener">на сайте Terexov</a>.';
  document.body.prepend(banner);
}

function updateCountdown() {
  const parts = getTimeLeft(Date.now(), deadlineMs);
  setCountdownValues(parts);

  if (parts.expired) {
    showExpiredState();
    window.clearInterval(countdownInterval);
  }
}

if (copyButtons.length > 0 || document.querySelector("[data-countdown]")) {
  if (!Number.isFinite(deadlineMs)) {
    console.warn("Terexov landing: некорректная дата окончания акции.");
  } else {
    updateDeadlineCopy();
    updateCountdown();
    countdownInterval = window.setInterval(updateCountdown, 1000);
  }
}

function setupReveal() {
  const items = [...document.querySelectorAll("[data-reveal]")];
  if (items.length === 0) return;

  if (
    reducedMotion.matches ||
    !("IntersectionObserver" in window)
  ) {
    items.forEach((item) => item.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -7% 0px", threshold: 0.08 },
  );

  items.forEach((item) => observer.observe(item));

  reducedMotion.addEventListener?.("change", (event) => {
    if (event.matches) {
      items.forEach((item) => item.classList.add("is-visible"));
    }
  });
}

function mobileBarShouldShow() {
  if (!mobileBar || !heroOffer || !finalPanel) return false;
  if (window.innerWidth > 720) return false;

  const offerRect = heroOffer.getBoundingClientRect();
  const finalRect = finalPanel.getBoundingClientRect();
  const viewportHeight = window.innerHeight || root.clientHeight;
  const offerIsVisible =
    offerRect.bottom > 90 && offerRect.top < viewportHeight - 140;
  const finalIsVisible =
    finalRect.top < viewportHeight - 110 && finalRect.bottom > 120;

  return window.scrollY > 260 && !offerIsVisible && !finalIsVisible;
}

let scrollFrame = 0;
function onScroll() {
  if (scrollFrame) return;
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0;
    header?.classList.toggle("is-stuck", window.scrollY > 6);
    mobileBar?.classList.toggle("is-visible", mobileBarShouldShow());
  });
}

window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", onScroll, { passive: true });
setupReveal();
onScroll();
