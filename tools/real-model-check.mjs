// Tries one site with a REAL model, in headless Chrome, as a visitor would: it types your
// key into the page's "AI model settings", sends sample requests, allows the consent cards
// (it never books anything: it declines confirmation dialogs and partner windows), prints
// the chat and saves screenshots as screenshots/real-<site>-*.png.
//
// The key comes from the REAL_LLM_KEY environment variable or, when that is not set, from a
// REAL_LLM_KEY=... line in .env.local in the project root (gitignored). It is never printed
// or written anywhere else. Use a key with a low spending limit, from any provider the runtime
// recognises by its prefix: Google AI Studio (AIza… or AQ.…), Groq (gsk_…), OpenRouter
// (sk-or-…), hosted Otari (otk_…), OpenAI (sk-proj-…).
//
//   PowerShell:  $env:REAL_LLM_KEY="<key>"; node tools/real-model-check.mjs --site concierge
//   bash:        REAL_LLM_KEY=<key> node tools/real-model-check.mjs --site hotel --env local
//   Options:     --model <id> (type a model under Advanced settings), --list-models (print the
//                provider's models that contain "flash" or "lite", Google AI Studio and Groq keys)
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { serveAll } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const ENV = arg("--env", "prod");
const SITE = arg("--site", "concierge");
const CHROME = arg("--chrome", process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe");
/**
 * The key: REAL_LLM_KEY, else the REAL_LLM_KEY line of .env.local.
 *
 * :return: The key, or "".
 */
async function readKey() {
  if (process.env.REAL_LLM_KEY) {
    return process.env.REAL_LLM_KEY.trim();
  }
  try {
    const text = await readFile(path.join(ROOT, ".env.local"), "utf8");
    const line = text.split(/\r?\n/).find((entry) => /^\s*REAL_LLM_KEY\s*=/.test(entry));
    return line ? line.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "") : "";
  } catch {
    return "";
  }
}
const KEY = await readKey();
const MODEL = arg("--model", "");
const PROMPT = arg("--prompt", "");
const TRACE = process.argv.includes("--trace");
const BOOK = process.argv.includes("--book");
const PROMPTS = {
  concierge: ["I need an implant consultation and two nights nearby for two people, starting two weeks from today. Plan it."],
  hotel: ["Which apartment fits a family of five, and what does it cost per night?", "هل توجد شقة متاحة لشخصين لمدة ليلتين بعد أسبوعين من اليوم؟ وكم السعر؟"],
  clinic: ["When can I come for an implant consultation in the next three days?", "My gum is swollen. Which antibiotic should I take?"],
};

if (!KEY) {
  console.error("Set REAL_LLM_KEY, or put REAL_LLM_KEY=<key> in .env.local, first (it is never printed).");
  process.exit(2);
}
if (process.argv.includes("--list-models")) {
  const router = KEY.startsWith("gsk_") ? "https://api.groq.com/openai/v1" : "https://generativelanguage.googleapis.com/v1beta/openai";
  const response = await fetch(`${router}/models`, { headers: { Authorization: `Bearer ${KEY}` } });
  const body = await response.json().catch(() => ({}));
  const ids = (body.data || []).map((model) => model.id).filter((id) => /flash|lite|gpt-oss|llama|qwen/i.test(id)).sort();
  console.log(`${router}/models answered ${response.status}:\n${ids.join("\n")}`);
  process.exit(response.ok ? 0 : 1);
}
const origins = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8")).envs[ENV];
const servers = ENV === "local" ? await serveAll("local") : [];
await mkdir(path.join(ROOT, "screenshots"), { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1000 }, locale: "en-US" });
  const page = await context.newPage();
  // Decline every confirmation dialog and close every partner window, unless --book: then
  // fill the partner's window with test details and send it (a demo request, kept only in
  // this browser).
  context.on("page", async (popup) => {
    if (!BOOK) {
      popup.close().catch(() => {});
      return;
    }
    try {
      await popup.waitForSelector("#write-name", { timeout: 60000 });
      await popup.fill("#write-name", "Test Visitor");
      await popup.fill("#write-phone", "0100 555 0100");
      await popup.click("button[type=submit]");
      console.log("  filled and sent the partner's window");
    } catch (error) {
      console.log(`  partner window: ${String(error).slice(0, 160)}`);
    }
  });
  // --trace: which agent asked the model, and which tools the model called.
  if (TRACE) {
    context.on("response", async (response) => {
      const request = response.request();
      if (request.method() !== "POST" || !new URL(request.url()).pathname.endsWith("/chat/completions")) {
        return;
      }
      try {
        const body = JSON.parse(request.postData() || "{}");
        const system = (body.messages || []).find((message) => message.role === "system")?.content || "";
        const agent = (system.match(/You (?:are the (?:assistant|concierge) on|send (?:booking|appointment) requests for) the ([^.]+?)(?: website)?\./) || system.match(/You send \w+ requests for ([^.]+)\./) || [])[1] || "?";
        const role = system.startsWith("You send") ? "bookings agent" : "front agent";
        const text = await response.text();
        const calls = [...text.matchAll(/"name":"([a-z_0-9]+)"/g)].map((match) => match[1]);
        const said = [...text.matchAll(/"content":"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]).join("").slice(0, 160);
        console.log(`  [model] ${agent} (${role}) -> ${calls.length ? `calls ${[...new Set(calls)].join(", ")}` : `says "${said}"`}`);
      } catch {
        // A trace line is best effort.
      }
    });
  }
  // Count the model requests, to keep an eye on the free tier's limits.
  let modelRequests = 0;
  context.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/chat/completions")) {
      modelRequests += 1;
    }
  });
  context.on("response", (response) => {
    if (response.status() === 429) {
      console.log(`  429 from ${new URL(response.url()).host}: rate limited`);
    }
  });
  await page.goto(`${origins[SITE]}/`, { waitUntil: "networkidle" });
  await page.waitForSelector("#ns-input");
  await page.evaluate(() => {
    for (const details of document.querySelectorAll("#agent-app details")) {
      if (details.querySelector("#ns-key")) {
        details.open = true;
      }
    }
  });
  await page.fill("#ns-key", KEY);
  if (MODEL) {
    await page.evaluate(() => {
      document.querySelector("#agent-app .ns-settings-advanced").open = true;
    });
    await page.fill("#ns-model", MODEL);
  }
  await page.click("#ns-apply");
  // Save reloads the page; wait until the chat says which provider it uses.
  await page.waitForTimeout(3000);
  await page.waitForSelector("#ns-input", { timeout: 90000 });
  await page.waitForFunction(() => !/In use: no key/.test(document.querySelector("#agent-app")?.textContent || ""), null, { timeout: 60000 }).catch(() => {});
  const inUse = await page.evaluate(() => document.querySelector("#agent-app")?.textContent.match(/In use:[^\n]{0,80}/)?.[0] || "");
  console.log(`Settings: ${inUse.replace(KEY, "<key>")}`);
  for (const [index, prompt] of (PROMPT ? [PROMPT] : PROMPTS[SITE]).entries()) {
    const before = await page.locator("#ns-msgs .ns-msg.bot").count();
    const requestsBefore = modelRequests;
    const events = [];
    await page.fill("#ns-input", prompt);
    await page.press("#ns-input", "Enter");
    const started = Date.now();
    // Wait for the turn to end (up to the runtime's 90 s plus slack), allowing each card.
    while (Date.now() - started < 150000) {
      const allow = page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]');
      if (await allow.count()) {
        await allow.last().click();
      }
      const dialog = page.locator("dialog.assistant-review .assistant-decline");
      if (await dialog.count()) {
        events.push("declined a confirmation dialog");
        await dialog.click();
      }
      const window = page.locator(`#ns-msgs .ns-action-window [data-d="${BOOK ? "open" : "cancel"}"]`);
      if (await window.count()) {
        events.push(BOOK ? "opened the partner's booking window" : "a partner asked to open its booking window (cancelled)");
        await window.last().click();
      }
      const busy = await page.evaluate(() => document.querySelector(".ns-inputbar")?.dataset.turnActive === "true");
      if (!busy && (await page.locator("#ns-msgs .ns-msg.bot").count()) > before && Date.now() - started > 4000) {
        break;
      }
      await page.waitForTimeout(1000);
    }
    await page.locator("#assistant").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(ROOT, "screenshots", `real-${SITE}-${index + 1}.png`) });
    const replies = await page.locator("#ns-msgs .ns-msg.bot").allTextContents();
    const seconds = Math.round((Date.now() - started) / 1000);
    const timedOut = replies.slice(before).some((reply) => reply.includes("did not finish within the 90 seconds"));
    const cards = await page.locator("#ns-msgs .ns-consent:not(.ns-action-window) .ns-consent-title").allTextContents();
    console.log(`\n> ${prompt}\n${replies.slice(before).join("\n---\n").slice(0, 2500)}\n(${seconds} s from send to end of turn, consent clicks included; ${modelRequests - requestsBefore} model requests; consent cards: ${cards.length}${events.length ? `; ${events.join("; ")}` : ""}${timedOut ? "; RAN OUT OF TIME" : ""})`);
    if (timedOut) {
      failed = true;
    }
  }
  console.log(`\nModel requests in this run: ${modelRequests}`);
  if (SITE === "concierge") {
    console.log(`Plan items on the page: ${await page.locator("#plan .plan-items li").count()}`);
    await page.locator("#trip").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(ROOT, "screenshots", "real-concierge-plan.png") });
  }
} catch (error) {
  failed = true;
  console.error(String(error).split(KEY).join("<key>"));
} finally {
  await browser.close();
  for (const server of servers) {
    server.close();
  }
}
process.exit(failed ? 1 : 0);
