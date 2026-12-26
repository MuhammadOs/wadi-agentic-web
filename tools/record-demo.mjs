// Records the demo walkthrough for the Devpost video with a REAL model, in headless Chrome
// at 1920x1080, then edits it with ffmpeg into video/screen.mp4 (waits sped up, the hotel's
// booking window cut in) and writes video/timeline.json with each step's time in the
// final video, for video/NARRATION.md.
//
//   node tools/record-demo.mjs [--env prod|local]
//
// The key comes from REAL_LLM_KEY or the REAL_LLM_KEY line of .env.local. It is saved in
// the sites' settings in a separate, unrecorded browser context, so it never appears on
// screen; it is never printed or written to disk. About 20 model requests per run.
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import ffmpegPath from "ffmpeg-static";
import { serveAll } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "video");
const RAW = path.join(OUT, "raw");
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const ENV = arg("--env", "prod");
const CHROME = arg("--chrome", process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe");
const SIZE = { width: 1920, height: 1080 };
// The size the runtime opens a partner's window at (runtime/ui.js, setActionWindowPrompt).
const WINDOW = { width: 700, height: 650 };
// Waits for the model play at this speed in the final video.
const WAIT_SPEED = 3;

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
if (!KEY) {
  console.error("Set REAL_LLM_KEY, or put REAL_LLM_KEY=<key> in .env.local, first.");
  process.exit(2);
}
const origins = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8")).envs[ENV];

/**
 * Records the walkthrough and keeps a list of timed steps.
 */
class Recorder {
  constructor() {
    this.t0 = 0;
    // {name, start, end, kind}: kind "show" plays at normal speed, "wait" is sped up, and
    // "cut" (a pause that keeps the free tier's requests per minute low) is left out.
    this.steps = [];
    this.popupSpan = null;
    this.modelRequests = 0;
    this.rateLimited = 0;
  }

  /**
   * Pause, off camera in the final video, until a minute has passed since a step began,
   * so the next scene's model requests fall in a new minute of the free tier's limit.
   *
   * :param since: The step's name.
   */
  async coolDown(since) {
    const begun = this.steps.find((step) => step.name === since)?.start ?? 0;
    const left = 62000 - (this.now() - begun);
    if (left > 0) {
      await this.step(`pause-after-${since}`, "cut", () => this.page.waitForTimeout(left));
    }
  }

  /**
   * Milliseconds since the recording started.
   *
   * :return: The time.
   */
  now() {
    return Date.now() - this.t0;
  }

  /**
   * Run one step and note its span.
   *
   * :param name: The step's name, for the timeline.
   * :param kind: "show" or "wait".
   * :param action: An async function.
   */
  async step(name, kind, action) {
    const start = this.now();
    await action();
    this.steps.push({ name, kind, start, end: this.now() });
    console.log(`  ${(start / 1000).toFixed(1)}-${(this.now() / 1000).toFixed(1)} s ${kind} ${name}`);
  }

  /**
   * Save the key in each site's settings, in a context that is not recorded.
   *
   * :param browser: The browser.
   * :return: The storage state with the saved settings.
   */
  static async setUp(browser) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "en-US" });
    const page = await context.newPage();
    for (const site of ["concierge", "hotel"]) {
      await page.goto(`${origins[site]}/`, { waitUntil: "load" });
      await page.waitForSelector("#ns-input", { timeout: 90000 });
      await page.evaluate(() => {
        for (const details of document.querySelectorAll("#agent-app details")) {
          if (details.querySelector("#ns-key")) {
            details.open = true;
          }
        }
        localStorage.setItem("agentify.lang", "en");
      });
      await page.fill("#ns-key", KEY);
      await page.click("#ns-apply");
      await page.waitForTimeout(3000);
      await page.waitForSelector("#ns-input", { timeout: 90000 });
    }
    const state = await context.storageState();
    await context.close();
    return state;
  }

  /**
   * Type into a field visibly, a few characters at a time.
   *
   * :param page: The page.
   * :param selector: The field.
   * :param text: The text.
   * :param delay: Milliseconds per character.
   */
  static async type(page, selector, text, delay = 28) {
    await page.click(selector);
    await page.type(selector, text, { delay });
  }

  /**
   * Scroll an element into the middle of the screen, smoothly.
   *
   * :param page: The page.
   * :param selector: The element.
   * :param block: "start", "center" or "end".
   */
  static async scrollTo(page, selector, block = "start") {
    await page.evaluate(([target, where]) => {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth", block: where });
    }, [selector, block]);
    await page.waitForTimeout(1200);
  }

  /**
   * Wait until the page's chat turn has ended.
   *
   * :param page: The page.
   * :param timeout: Milliseconds.
   */
  static async turnEnd(page, timeout = 100000) {
    await page.waitForTimeout(1500);
    await page.waitForFunction(() => document.querySelector(".ns-inputbar")?.dataset.turnActive !== "true", null, { timeout, polling: 500 });
    await page.waitForTimeout(600);
  }

  /**
   * The walkthrough.
   *
   * :param browser: The browser.
   * :param state: The storage state with the saved settings.
   */
  async record(browser, state) {
    const context = await browser.newContext({ viewport: SIZE, recordVideo: { dir: RAW, size: SIZE }, storageState: state, locale: "en-US" });
    context.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/chat/completions")) {
        this.modelRequests += 1;
      }
    });
    context.on("response", (response) => {
      if (response.status() === 429) {
        this.rateLimited += 1;
        console.log("  429: the provider's per-minute limit was reached");
      }
    });
    const page = await context.newPage();
    this.t0 = Date.now();
    this.page = page;
    try {
      await page.goto(`${origins.concierge}/`, { waitUntil: "load" });
      await page.waitForSelector("#ns-input", { timeout: 90000 }).catch(async (error) => {
        await page.screenshot({ path: path.join(RAW, "stuck.png") });
        console.log(`  status line: ${await page.textContent("#assistant-status").catch(() => "?")}`);
        throw error;
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await this.step("concierge-home", "show", () => page.waitForTimeout(4500));
      await this.step("partner-directory", "show", async () => {
        await Recorder.scrollTo(page, "#partners-s");
        await page.click("#explore");
        await page.waitForSelector("#partners .explored details", { timeout: 15000 });
        await page.waitForTimeout(3500);
      });
      await this.step("ask-plan", "show", async () => {
        await Recorder.scrollTo(page, "#assistant");
        await Recorder.type(page, "#ns-input", "I need an implant consultation and two nights nearby for two people, starting two weeks from today. Plan it.");
        await page.waitForTimeout(500);
        await page.press("#ns-input", "Enter");
      });
      const allow = page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]');
      await this.step("thinking-1", "wait", () => allow.first().waitFor({ timeout: 60000 }));
      await this.step("consent-hotel", "show", async () => {
        await page.waitForTimeout(2200);
        await allow.first().click();
      });
      await this.step("thinking-2", "wait", () => allow.first().waitFor({ timeout: 60000 }));
      await this.step("consent-clinic", "show", async () => {
        await page.waitForTimeout(1800);
        await allow.first().click();
      });
      await this.step("partners-working", "wait", () => Recorder.turnEnd(page));
      await this.step("plan-answer", "show", () => page.waitForTimeout(6000));
      await this.step("plan-on-page", "show", async () => {
        await Recorder.scrollTo(page, "#trip");
        await page.waitForTimeout(5000);
        await Recorder.scrollTo(page, "#assistant");
      });
      await this.coolDown("ask-plan");
      await this.step("ask-book", "show", async () => {
        await Recorder.type(page, "#ns-input", "Please book the One-Bedroom Apartment for those dates.");
        await page.waitForTimeout(400);
        await page.press("#ns-input", "Enter");
      });
      await this.step("thinking-3", "wait", () => allow.first().waitFor({ timeout: 60000 }));
      await this.step("consent-book", "show", async () => {
        await page.waitForTimeout(1500);
        await allow.first().click();
      });
      const open = page.locator('#ns-msgs .ns-action-window [data-d="open"]');
      await this.step("thinking-4", "wait", () => open.last().waitFor({ timeout: 80000 }));
      let popup;
      await this.step("open-window", "show", async () => {
        await page.waitForTimeout(1800);
        [popup] = await Promise.all([context.waitForEvent("page"), open.last().click()]);
      });
      const popupStart = this.now();
      await popup.waitForSelector("#write-name", { timeout: 60000 });
      await this.step("hotel-window", "show", async () => {
        await popup.waitForTimeout(1800);
        await Recorder.type(popup, "#write-name", "Sara Adel", 70);
        await Recorder.type(popup, "#write-phone", "0100 555 0199", 70);
        await popup.waitForTimeout(1500);
        await Promise.all([popup.waitForEvent("close", { timeout: 20000 }), popup.click("button[type=submit]")]);
      });
      this.popupSpan = { start: popupStart, end: this.now(), video: popup.video() };
      await this.step("booking-result", "wait", () => Recorder.turnEnd(page));
      await this.step("booking-code", "show", () => page.waitForTimeout(5000));
      await this.coolDown("ask-book");
      await page.goto(`${origins.hotel}/`, { waitUntil: "load" });
      await page.waitForSelector("#ns-input", { timeout: 90000 });
      await this.step("hotel-arabic", "show", async () => {
        await page.waitForTimeout(1500);
        await page.click("[data-lang-switch]");
        await page.waitForTimeout(2500);
        await Recorder.scrollTo(page, "#assistant");
        await Recorder.type(page, "#ns-input", "هل توجد شقة متاحة لشخصين لمدة ليلتين بعد أسبوعين من اليوم؟ وكم السعر؟", 35);
        await page.press("#ns-input", "Enter");
      });
      await this.step("thinking-5", "wait", () => Recorder.turnEnd(page));
      await this.step("arabic-answer", "show", () => page.waitForTimeout(6000));
      await this.step("ask-arabic-booking", "show", async () => {
        await Recorder.type(page, "#ns-input", "احجز الشقة ذات غرفة النوم الواحدة لهذه التواريخ لشخصين باسم سارة عادل، هاتف 01005550199", 30);
        await page.press("#ns-input", "Enter");
      });
      const dialog = page.locator("dialog.assistant-review");
      await this.step("thinking-6", "wait", () => dialog.waitFor({ timeout: 80000 }));
      await this.step("arabic-dialog", "show", async () => {
        await page.waitForTimeout(4000);
        await dialog.locator("button:not(.assistant-decline)").last().click();
      });
      await this.step("thinking-7", "wait", () => Recorder.turnEnd(page));
      await this.step("arabic-result", "show", async () => {
        await page.waitForTimeout(4000);
        await Recorder.scrollTo(page, "#book");
        await page.waitForTimeout(3500);
      });
    } catch (error) {
      await page.screenshot({ path: path.join(RAW, "stopped.png") }).catch(() => {});
      const chat = await page.textContent("#ns-msgs").catch(() => "");
      console.log(`  chat at the stop: ${chat.slice(-600)}`);
      throw error;
    } finally {
      this.mainVideo = page.video();
      await context.close();
    }
  }
}

/**
 * Cut the recording into the final video with ffmpeg: waits sped up, pauses left out,
 * and the hotel's booking window (its own recording) put in place of the main page while
 * it was open. Each piece is cut on its own, then the pieces are joined.
 *
 * :param plan: {steps, popupSpan, main, window}: the recording's timings and file names.
 * :return: The timeline of the final video.
 */
async function edit(plan) {
  const pieces = [];
  let cursor = 0;
  for (const step of plan.steps) {
    // The window's recording starts when the window opens: from its loading to its closing.
    if (plan.window && step.name === "hotel-window") {
      pieces.push({ file: plan.window, window: true, start: 0, end: step.end - plan.popupSpan.start, speed: 1, name: step.name });
      cursor = step.end;
      continue;
    }
    if (step.start - cursor > 150) {
      pieces.push({ file: plan.main, start: cursor, end: step.start, speed: WAIT_SPEED });
    }
    if (step.kind !== "cut") {
      pieces.push({ file: plan.main, start: step.start, end: step.end, speed: step.kind === "wait" ? WAIT_SPEED : 1, name: step.name });
    }
    cursor = step.end;
  }
  const work = path.join(RAW, "pieces");
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  const list = [];
  const timeline = [];
  let out = 0;
  for (const [index, piece] of pieces.entries()) {
    const file = path.join(work, `p${String(index).padStart(3, "0")}.mp4`);
    const length = (piece.end - piece.start) / 1000;
    const result = spawnSync(ffmpegPath, [
      "-y", "-loglevel", "error",
      "-ss", (piece.start / 1000).toFixed(3), "-t", length.toFixed(3), "-i", path.join(RAW, piece.file),
      "-vf", piece.window
        // The runtime opens the partner's window at 700x650; its recording has that in the
        // top-left corner, so crop it and centre it, enlarged, on a dark background.
        ? `setpts=PTS/${piece.speed},fps=30,crop=${WINDOW.width}:${WINDOW.height}:0:0,scale=-2:${SIZE.height},pad=${SIZE.width}:${SIZE.height}:(ow-iw)/2:0:color=0x1e1b4b,setsar=1`
        : `setpts=PTS/${piece.speed},fps=30,scale=${SIZE.width}:${SIZE.height},setsar=1`,
      "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", file,
    ], { encoding: "utf8" });
    if (result.status !== 0) {
      throw new Error(`ffmpeg failed on piece ${index}: ${result.stderr.slice(-800)}`);
    }
    list.push(`file '${file.replace(/\\/g, "/")}'`);
    const shown = length / piece.speed;
    if (piece.name) {
      timeline.push({ step: piece.name, from: Number(out.toFixed(1)), to: Number((out + shown).toFixed(1)), speed: piece.speed });
    }
    out += shown;
  }
  await writeFile(path.join(work, "list.txt"), `${list.join("\n")}\n`);
  const joined = spawnSync(ffmpegPath, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(work, "list.txt"), "-c", "copy", "-movflags", "+faststart", path.join(OUT, "screen.mp4")], { encoding: "utf8" });
  if (joined.status !== 0) {
    throw new Error(`ffmpeg failed joining: ${joined.stderr.slice(-800)}`);
  }
  await rm(work, { recursive: true, force: true });
  return { duration: Number(out.toFixed(1)), timeline };
}

/**
 * Edit the saved recording into video/screen.mp4 and video/timeline.json.
 */
async function editSaved() {
  const plan = JSON.parse(await readFile(path.join(RAW, "steps.json"), "utf8"));
  const result = await edit(plan);
  await writeFile(path.join(OUT, "timeline.json"), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`video/screen.mp4: ${result.duration} s`);
  for (const entry of result.timeline) {
    console.log(`  ${entry.from.toFixed(1).padStart(5)}-${entry.to.toFixed(1).padStart(5)} s  ${entry.step}${entry.speed > 1 ? ` (x${entry.speed})` : ""}`);
  }
}

if (process.argv.includes("--edit-only")) {
  await editSaved();
  process.exit(0);
}

await rm(RAW, { recursive: true, force: true });
await mkdir(RAW, { recursive: true });
const servers = ENV === "local" ? await serveAll("local") : [];
// Fewer processes and no GPU process: the recording PC is short of memory.
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--disable-gpu"] });
const recorder = new Recorder();
let failed = false;
try {
  console.log("Saving the key in the sites' settings (not recorded)…");
  const state = await Recorder.setUp(browser);
  console.log("Recording…");
  await recorder.record(browser, state);
} catch (error) {
  failed = true;
  console.error(`Recording stopped: ${String(error).split(KEY).join("<key>")}`);
} finally {
  await browser.close();
  for (const server of servers) {
    server.close();
  }
}
console.log(`Model requests while recording: ${recorder.modelRequests}; rate-limited answers: ${recorder.rateLimited}`);
if (recorder.rateLimited) {
  failed = true;
}
if (!failed) {
  // Keep the raw recordings under stable names, with the timings, so the edit can be redone
  // with --edit-only.
  const mainPath = await recorder.mainVideo.path();
  const windowPath = recorder.popupSpan ? await recorder.popupSpan.video.path() : null;
  await rename(mainPath, path.join(RAW, "main.webm"));
  if (windowPath) {
    await rename(windowPath, path.join(RAW, "window.webm"));
  }
  await writeFile(path.join(RAW, "steps.json"), `${JSON.stringify({
    steps: recorder.steps,
    popupSpan: recorder.popupSpan ? { start: recorder.popupSpan.start, end: recorder.popupSpan.end } : null,
    main: "main.webm",
    window: windowPath ? "window.webm" : null,
  }, null, 1)}\n`);
  await editSaved();
}
process.exit(failed ? 1 : 0);
