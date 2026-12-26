// Tries one site with a REAL model, in headless Chrome, as a visitor would: it types your
// key into the page's "AI model settings", sends sample requests, allows the consent cards
// (it never books anything: it declines confirmation dialogs and partner windows), prints
// the chat and saves screenshots as screenshots/real-<site>-*.png.
//
// The key comes only from the REAL_LLM_KEY environment variable; it is never printed or
// written to a file. Use a key with a low spending limit, from any provider the runtime
// recognises by its prefix: Google AI Studio (AIza… or AQ.…), Groq (gsk_…), OpenRouter
// (sk-or-…), hosted Otari (otk_…), OpenAI (sk-proj-…).
//
//   PowerShell:  $env:REAL_LLM_KEY="<key>"; node tools/real-model-check.mjs --site concierge
//   bash:        REAL_LLM_KEY=<key> node tools/real-model-check.mjs --site hotel --env local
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
const KEY = (process.env.REAL_LLM_KEY || "").trim();
const PROMPTS = {
  concierge: ["I need an implant consultation and two nights nearby for two people, starting two weeks from today. Plan it."],
  hotel: ["Which apartment fits a family of five, and what does it cost per night?", "هل توجد شقة متاحة لشخصين لمدة ليلتين بعد أسبوعين من اليوم؟ وكم السعر؟"],
  clinic: ["When can I come for an implant consultation in the next three days?", "My gum is swollen. Which antibiotic should I take?"],
};

if (!KEY) {
  console.error("Set REAL_LLM_KEY to a provider key first (it is never printed).");
  process.exit(2);
}
const origins = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8")).envs[ENV];
const servers = ENV === "local" ? await serveAll("local") : [];
await mkdir(path.join(ROOT, "screenshots"), { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1000 }, locale: "en-US" });
  const page = await context.newPage();
  // Decline every confirmation dialog and close every partner window: nothing is booked.
  context.on("page", (popup) => popup.close().catch(() => {}));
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
  await page.click("#ns-apply");
  await page.waitForTimeout(3000);
  await page.waitForSelector("#ns-input");
  const inUse = await page.evaluate(() => document.querySelector("#agent-app")?.textContent.match(/In use:[^\n]{0,80}/)?.[0] || "");
  console.log(`Settings: ${inUse.replace(KEY, "<key>")}`);
  for (const [index, prompt] of PROMPTS[SITE].entries()) {
    const before = await page.locator("#ns-msgs .ns-msg.bot").count();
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
        await dialog.click();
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
    console.log(`\n> ${prompt}\n${replies.slice(before).join("\n---\n").slice(0, 2500)}\n(${Math.round((Date.now() - started) / 1000)} s)`);
  }
  if (SITE === "concierge") {
    console.log(`\nPlan items on the page: ${await page.locator("#plan .plan-items li").count()}`);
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
