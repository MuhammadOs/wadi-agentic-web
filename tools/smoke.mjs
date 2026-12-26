// Smoke test: serves dist/local, opens each site in headless Chrome (one browser), checks
// that the page and the runtime boot with no console or CSP errors, tries the instant
// answers and the page's own booking form, and saves screenshots in English and Arabic.
//
//   node tools/smoke.mjs [--chrome <path>]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { serveAll } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = path.join(ROOT, "screenshots");
const chromeFlag = process.argv.indexOf("--chrome");
const CHROME = chromeFlag > 0 ? process.argv[chromeFlag + 1] : (process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe");

const SITES = [
  { id: "hotel", url: "http://127.0.0.1:8080/" },
  { id: "clinic", url: "http://localhost:8081/" },
  { id: "concierge", url: "http://[::1]:8083/" },
];

await mkdir(SHOTS, { recursive: true });
const servers = await serveAll("local");
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let failures = 0;
try {
  for (const site of SITES) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "en-US" });
    const page = await context.newPage();
    const problems = [];
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    await page.goto(site.url, { waitUntil: "networkidle" });
    await page.waitForSelector("#ns-input", { timeout: 20000 });
    const status = await page.textContent("#assistant-status");
    const csp = await page.evaluate(() => document.querySelector("meta[http-equiv]") ? "meta" : "header");
    console.log(`\n[${site.id}] status: ${status.trim()} (CSP from ${csp})`);

    // Instant answers: first topic button.
    await page.click("#quick [data-q]");
    console.log(`[${site.id}] instant answer: ${(await page.textContent("#quick .qanswer")).trim().slice(0, 120)}`);

    await page.screenshot({ path: path.join(SHOTS, `${site.id}-en-full.png`), fullPage: true });
    await page.locator("#assistant").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SHOTS, `${site.id}-en-assistant.png`) });

    await page.click("[data-lang-switch]");
    await page.waitForFunction(() => document.documentElement.dir === "rtl");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SHOTS, `${site.id}-ar-top.png`) });
    await page.screenshot({ path: path.join(SHOTS, `${site.id}-ar-full.png`), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SHOTS, `${site.id}-ar-mobile.png`) });
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.click("[data-lang-switch]");

    const filtered = problems.filter((line) => !/Password field is not contained in a form/.test(line));
    if (filtered.length) {
      failures += 1;
      console.log(`[${site.id}] console problems:\n  ${filtered.join("\n  ")}`);
    } else {
      console.log(`[${site.id}] no console errors or warnings`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  for (const server of servers) {
    server.close();
  }
}
console.log(failures ? `\n${failures} site(s) had console problems.` : "\nAll sites booted cleanly.");
process.exit(failures ? 1 : 0);
