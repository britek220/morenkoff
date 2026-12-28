import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  SECOND_MS,
  formatDeadlineLabel,
  getTimeLeft,
  padNumber,
} from "../src/countdown.js";
import { campaign } from "../src/config.js";

const deadline = Date.parse("2026-12-27T23:59:59+03:00");

test("countdown splits the remaining time into padded parts", () => {
  const remaining =
    3 * DAY_MS + 4 * HOUR_MS + 42 * MINUTE_MS + 53 * SECOND_MS + 500;
  const result = getTimeLeft(deadline - remaining, deadline);

  assert.deepEqual(
    {
      days: result.days,
      hours: result.hours,
      minutes: result.minutes,
      seconds: result.seconds,
      expired: result.expired,
    },
    {
      days: "03",
      hours: "04",
      minutes: "42",
      seconds: "53",
      expired: false,
    },
  );
});

test("countdown clamps at zero once the deadline has passed", () => {
  const result = getTimeLeft(deadline + 10 * MINUTE_MS, deadline);

  assert.equal(result.total, 0);
  assert.equal(result.expired, true);
  assert.equal(result.days, "00");
  assert.equal(result.hours, "00");
  assert.equal(result.minutes, "00");
  assert.equal(result.seconds, "00");
});

test("countdown handles an invalid deadline as expired", () => {
  const result = getTimeLeft(Date.now(), Number.NaN);

  assert.equal(result.expired, true);
  assert.equal(result.total, 0);
});

test("padNumber keeps at least two digits", () => {
  assert.equal(padNumber(0), "00");
  assert.equal(padNumber(7), "07");
  assert.equal(padNumber(42), "42");
  assert.equal(padNumber(-2), "00");
});

test("deadline label uses Moscow time", () => {
  assert.equal(formatDeadlineLabel(deadline), "27.12.2026, 23:59 МСК");
  assert.equal(formatDeadlineLabel(deadline, "Europe/Moscow"), "27.12.2026, 23:59 МСК");
  assert.equal(formatDeadlineLabel(Number.NaN), "");
});

test("campaign values add up to the advertised discount", () => {
  assert.equal(campaign.promoCode, "YURY500");
  assert.equal(campaign.basePrice - campaign.finalPrice, campaign.discount);
  assert.equal(campaign.discount, 500);
  assert.equal(campaign.affiliateUrl, "https://terexovbank.ru/i/EKNVVL");
  assert.equal(Number.isFinite(Date.parse(campaign.endsAt)), true);
});
