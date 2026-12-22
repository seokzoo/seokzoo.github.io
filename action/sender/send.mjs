// Sends the notifications a data refresh calls for. Run by .github/workflows/update-action-data.yml.
//   node action/sender/send.mjs [--final] [--test]
// Env: ACTION_VAPID_PRIVATE_KEY, ACTION_PUSH_SUBSCRIPTIONS (repository secrets).
// The Actions log is public, so never print a subscription or a raw web-push error (it holds the endpoint).
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import webpush from "web-push";
import { VAPID_PUBLIC_KEY } from "../push-key.js";
import { replay, planPushes, testPush, parseSubscriptions } from "./plan.mjs";

const SITE = "https://seokzoo.github.io/action/";
const TTL = 24 * 3600; // how long the push service keeps trying a phone that is off
const STATE = new URL("../data/pushed.json", import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));

async function deliver(sub, payload, topic) {
  for (let attempt = 1; ; attempt++) {
    try {
      await webpush.sendNotification(sub, payload, { TTL, urgency: "high", topic, timeout: 20_000 });
      return "ok";
    } catch (e) {
      const code = e.statusCode ?? e.code ?? "error";
      if (code === 404 || code === 410) return "expired";
      const retry = typeof code !== "number" || code === 429 || code >= 500;
      if (!retry || attempt === 3) return `failed (${code})`;
      await sleep(attempt * 5000);
    }
  }
}

const { ACTION_VAPID_PRIVATE_KEY: privateKey = "", ACTION_PUSH_SUBSCRIPTIONS: secret = "" } = process.env;
if (!VAPID_PUBLIC_KEY || !privateKey.trim() || !secret.trim()) {
  console.log("Push is not set up (see action/README.txt), nothing sent");
  process.exit(0);
}
let subs;
try {
  subs = parseSubscriptions(secret);
} catch {
  console.log("::error::ACTION_PUSH_SUBSCRIPTIONS is not valid subscription JSON");
  process.exit(1);
}
webpush.setVapidDetails(SITE, VAPID_PUBLIC_KEY, privateKey.trim());

const models = replay({ prices: read("prices.json"), nfci: read("nfci.json"), vix: read("vix.json"), synth: read("svix_synthetic.json") });
const state = read("pushed.json");
const messages = process.argv.includes("--test") ? [testPush(models)] : planPushes(state, models, new Date(), { final: process.argv.includes("--final") });
if (!messages.length) console.log("No new signal, nothing sent");

let problems = 0;
for (const { next, tab, ...m } of messages) {
  const results = await Promise.all(subs.map((s) => deliver(s, JSON.stringify(m), m.tag)));
  console.log(`${m.title} -> ${results.map((r, i) => `device ${i + 1}: ${r}`).join(", ")}`);
  problems += results.filter((r) => r !== "ok").length;
  if (next && results.includes("ok")) state[tab] = next; // otherwise the next refresh tries again
}
writeFileSync(STATE, JSON.stringify(state) + "\n");
if (problems) {
  console.log("::error::Some notifications were not delivered. 'expired' means: turn notifications on again on that device and update ACTION_PUSH_SUBSCRIPTIONS.");
  process.exitCode = 1;
}
