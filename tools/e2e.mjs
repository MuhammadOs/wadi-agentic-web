// End-to-end test of the three sites with a scripted model, in headless Chrome.
//
//   node tools/e2e.mjs [--chrome <path>]          # dist/local, served on this computer
//   node tools/e2e.mjs --env prod                  # the live sites in sites.config.json
//   node tools/e2e.mjs --env prod --only hotel     # only the hotel's own page
//
// Nothing here calls a real AI provider. The browser's requests to the default router
// (https://api.otari.ai/api/v1) are answered by the script below, which plays each
// agent's model from the agent's own instructions and tools. The test types a made-up
// key that has the shape of an Otari key, so the runtime behaves as for a visitor's key.
// Everything else is real: the published networks, the runtime, the consent cards, the
// partner networks running in the concierge's page, the partners' action bridges (hidden
// frames on their own origins) and the hotel's booking window. Screenshots go to
// screenshots/e2e-*.png.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { serveAll } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = path.join(ROOT, "screenshots");
const chromeFlag = process.argv.indexOf("--chrome");
const CHROME = chromeFlag > 0 ? process.argv[chromeFlag + 1] : (process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe");
// Made up for this test; it has the shape of an Otari key and works nowhere.
const FAKE_KEY = "otk_e2etestonly_notarealkey_0000000000000000";
const MODEL = "alibaba/qwen3.8-flash";
const envFlag = process.argv.indexOf("--env");
const ENV = envFlag > 0 ? process.argv[envFlag + 1] : "local";
const ONLY_HOTEL = process.argv.includes("--only") && process.argv[process.argv.indexOf("--only") + 1] === "hotel";
const ORIGINS = JSON.parse(await readFile(path.join(ROOT, "sites.config.json"), "utf8")).envs[ENV];
const CONCIERGE = `${ORIGINS.concierge}/`;
const HOTEL = `${ORIGINS.hotel}/`;
// Screenshots of the live sites get their own names.
const PREFIX = ENV === "local" ? "e2e-" : `${ENV}-e2e-`;

/**
 * Plays the model for every agent, from the request the runtime sends.
 */
class ScriptedModel {
  constructor() {
    this.calls = 0;
    this.requests = [];
    this.trip = null;
  }

  /**
   * Add days to a YYYY-MM-DD date.
   *
   * :param iso: The date.
   * :param days: Days to add.
   * :return: The new date.
   */
  static addDays(iso, days) {
    const time = new Date(`${iso}T00:00:00Z`).getTime() + days * 86400000;
    return new Date(time).toISOString().slice(0, 10);
  }

  /**
   * Which agent a request comes from, by its instructions.
   *
   * :param system: The system prompt.
   * :return: The agent's name.
   */
  static agentOf(system) {
    const agents = {
      "You are the concierge on the Wadi Al-Noor Concierge": "concierge_assistant",
      "You are the assistant on the Yasmina Garden Suites": "yasmina_assistant",
      "You send booking requests for Yasmina Garden Suites": "yasmina_bookings",
      "You are the assistant on the Lulu Dental Clinic": "lulu_assistant",
      "You send appointment requests for Lulu Dental Clinic": "lulu_appointments",
    };
    for (const [text, name] of Object.entries(agents)) {
      if (system.includes(text)) {
        return name;
      }
    }
    return "unknown";
  }

  /**
   * Answer one chat completion request.
   *
   * :param body: The request body.
   * :param headers: The request headers.
   * :return: {text} or {calls: [{name, args}]}.
   */
  answer(body, headers) {
    const messages = body.messages || [];
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const agent = ScriptedModel.agentOf(system);
    const tools = (body.tools || []).map((tool) => tool.function.name);
    const lastUser = messages.map((m, index) => ({ m, index })).filter((entry) => entry.m.role === "user").pop();
    const request = typeof lastUser?.m.content === "string" ? lastUser.m.content : JSON.stringify(lastUser?.m.content || "");
    // Tool results of this turn only, by tool name.
    const names = new Map();
    const results = {};
    for (const message of messages.slice(lastUser ? lastUser.index : 0)) {
      for (const call of message.tool_calls || []) {
        names.set(call.id, call.function.name);
      }
      if (message.role === "tool") {
        results[names.get(message.tool_call_id) || message.name] = String(message.content);
      }
    }
    this.requests.push({ agent, tools, authorization: headers.authorization || "", model: body.model });
    if (process.env.E2E_DEBUG) {
      console.log(`  model request from ${agent}; results: ${JSON.stringify(results).slice(0, 600)}`);
    }
    const reply = this.play(agent, tools, request, results, system);
    return reply;
  }

  /**
   * Count requests per agent, for the log.
   *
   * :param requests: The recorded requests.
   * :return: Text such as "concierge_assistant 3, yasmina_assistant 2".
   */
  static byAgent(requests) {
    const counts = {};
    for (const entry of requests) {
      counts[entry.agent] = (counts[entry.agent] || 0) + 1;
    }
    return Object.entries(counts).map(([agent, count]) => `${agent} ${count}`).join(", ");
  }

  /**
   * Parse a website tool's receipt.
   *
   * :param text: The tool message.
   * :return: The action's result.
   */
  static receipt(text) {
    if (text.startsWith("Error from tool")) {
      return { ok: false, reason: text };
    }
    const parsed = JSON.parse(text);
    return parsed.result ?? parsed;
  }

  /**
   * The text of a partner's reply.
   *
   * :param text: The tool message.
   * :return: The partner's answer text.
   */
  static partnerText(text) {
    try {
      const parsed = JSON.parse(text);
      return typeof parsed.text === "string" ? parsed.text : text;
    } catch {
      return text;
    }
  }

  /**
   * Decide one agent's next step.
   *
   * :param agent: The agent's name.
   * :param tools: The tools it is offered.
   * :param request: The visitor's message, or the request a calling agent sent.
   * :param results: This turn's tool results by tool name.
   * :return: {text} or {calls}.
   */
  play(agent, tools, request, results, system = "") {
    const dates = request.match(/\d{4}-\d{2}-\d{2}/g) || [];
    if (agent === "concierge_assistant") {
      if (/book/i.test(request)) {
        if (!results.yasmina_suites) {
          return { calls: [{ name: "yasmina_suites", args: { request: `Book: the ${this.trip.unitId} from ${this.trip.checkIn} to ${this.trip.checkOut} for 2 guests.` } }] };
        }
        const text = ScriptedModel.partnerText(results.yasmina_suites);
        return { text: `Yasmina Garden Suites says: ${text}\n\nThe request is not a confirmed booking yet: reception calls you back to confirm.` };
      }
      if (!results.yasmina_suites || !results.lulu_dental) {
        // Today's date comes from the line the page adds to the instructions, so the
        // first reply makes every call at once: they run in parallel.
        const today = (system.match(/Today is (\d{4}-\d{2}-\d{2})/) || [])[1];
        assert.ok(today, "The page gave the concierge today's date.");
        const checkIn = ScriptedModel.addDays(today, 14);
        const checkOut = ScriptedModel.addDays(checkIn, 2);
        this.trip = { checkIn, checkOut };
        return {
          calls: [
            { name: "website_get_trip_plan", args: {} },
            { name: "yasmina_suites", args: { request: `Question: which apartments are free for 2 guests from ${checkIn} to ${checkOut}, and what does each cost?` } },
            { name: "lulu_dental", args: { request: `Question: open times for an implant consultation from ${ScriptedModel.addDays(checkIn, 1)}, over 3 days?` } },
          ],
        };
      }
      if (!results.website_set_trip_plan) {
        const hotel = ScriptedModel.partnerText(results.yasmina_suites);
        const clinic = ScriptedModel.partnerText(results.lulu_dental);
        const stay = hotel.match(/- ([^:\n]+) \(([a-z_]+)\): (EGP [\d,]+)/);
        const slot = clinic.match(/(\d{4}-\d{2}-\d{2}): (\d{2}:\d{2})/);
        assert.ok(stay, `The hotel's reply names a free apartment: ${hotel}`);
        assert.ok(slot, `The clinic's reply names an open time: ${clinic}`);
        Object.assign(this.trip, { unit: stay[1], unitId: stay[2], total: stay[3], appointment: slot[1], time: slot[2] });
        return {
          calls: [{
            name: "website_set_trip_plan",
            args: {
              items: [
                { date: this.trip.checkIn, time: "14:00", title: `Check in: ${stay[1]}`, place: "Yasmina Garden Suites", source: "yasmina_suites", note: `${stay[3]} for 2 nights, paid on arrival` },
                { date: slot[1], time: slot[2], title: "Implant consultation with X-ray", place: "Lulu Dental Clinic", source: "lulu_dental", note: "EGP 600. Arrive 10 minutes early with any old X-rays." },
                { date: this.trip.checkOut, time: "12:00", title: "Check out", place: "Yasmina Garden Suites", source: "yasmina_suites" },
              ],
            },
          }],
        };
      }
      return { text: `Here is your plan (it is on the page now):\n\n| Day | What |\n|---|---|\n| ${this.trip.checkIn} | Check in at Yasmina Garden Suites, ${this.trip.unit} (${this.trip.total} for 2 nights) |\n| ${this.trip.appointment} ${this.trip.time} | Implant consultation at Lulu Dental Clinic (EGP 600) |\n| ${this.trip.checkOut} | Check out by 12:00 |\n\nNothing is booked yet. Say "book the apartment" and Yasmina Garden Suites will open its own window for you.` };
    }
    if (agent === "yasmina_assistant") {
      if (/^Book:/.test(request)) {
        // Another site asks to book: only the bookings agent can, through our window.
        assert.ok(!tools.includes("website_book_stay"), "The front agent has no booking tool.");
        if (!results.yasmina_bookings) {
          return { calls: [{ name: "yasmina_bookings", args: { request } }] };
        }
        return { text: ScriptedModel.partnerText(results.yasmina_bookings) };
      }
      if (/احجز/.test(request)) {
        if (!results.yasmina_bookings) {
          return { calls: [{ name: "yasmina_bookings", args: { request: `${this.freeUnit}, ${this.trip.checkIn} to ${this.trip.checkOut}, 2 guests, name Sara Adel, phone 0100 555 0199.` } }] };
        }
        return { text: `تم. ${ScriptedModel.partnerText(results.yasmina_bookings)}` };
      }
      if (!results.website_check_availability) {
        const checkIn = dates[0] || ScriptedModel.addDays(new Date().toISOString().slice(0, 10), 14);
        const checkOut = dates[1] || ScriptedModel.addDays(checkIn, 2);
        this.trip = this.trip || { checkIn, checkOut };
        return { calls: [{ name: "website_check_availability", args: { checkIn, checkOut, guests: 2 } }] };
      }
      const found = ScriptedModel.receipt(results.website_check_availability);
      const free = found.results.filter((result) => result.available);
      this.freeUnit = free[0]?.unitId;
      if (/[\u0600-\u06FF]/.test(request)) {
        return { text: `المتاح لشخصين من ${found.checkIn.ar} إلى ${found.checkOut.ar}:\n${free.map((result) => `- ${result.unit.ar}: ${result.total.ar}`).join("\n")}\n\nالدفع عند الوصول، والإلغاء مجاني حتى 48 ساعة قبل الوصول.` };
      }
      return { text: `Free for 2 guests, ${found.checkIn.date} to ${found.checkOut.date}:\n${free.map((result) => `- ${result.unit.en} (${result.unitId}): ${result.total.en} total`).join("\n")}\nPay on arrival. A booking request is confirmed by reception's call-back.` };
    }
    if (agent === "yasmina_bookings" && tools.includes("website_book_stay")) {
      if (!results.website_book_stay) {
        const unitId = (request.match(/(garden_studio|one_bedroom|family_two_bedroom|rooftop_penthouse)/) || [])[1];
        return { calls: [{ name: "website_book_stay", args: { unitId, checkIn: dates[0], checkOut: dates[1], guests: 2 } }] };
      }
      const done = ScriptedModel.receipt(results.website_book_stay);
      return { text: done.ok ? `Booking request ${done.code} sent: ${done.summary} ${done.status}` : `Nothing was sent: ${done.reason}` };
    }
    if (agent === "yasmina_bookings") {
      if (!results.website_request_booking) {
        const unitId = (request.match(/(garden_studio|one_bedroom|family_two_bedroom|rooftop_penthouse)/) || [])[1];
        return { calls: [{ name: "website_request_booking", args: { unitId, checkIn: dates[0], checkOut: dates[1], guests: 2, name: "Sara Adel", phone: "0100 555 0199" } }] };
      }
      const done = ScriptedModel.receipt(results.website_request_booking);
      return { text: done.ok ? `Request ${done.code}: ${done.unit.ar}, ${done.checkIn.date} → ${done.checkOut.date}, ${done.total.ar}. ${done.statusAr}` : `لم يُرسل شيء: ${done.reason}` };
    }
    if (agent === "lulu_assistant") {
      if (!results.website_find_open_slots) {
        return { calls: [{ name: "website_find_open_slots", args: { serviceId: "implant_consult", date: dates[0], days: 3 } }] };
      }
      const found = ScriptedModel.receipt(results.website_find_open_slots);
      const days = found.days.filter((day) => day.times.length);
      return { text: `${found.service.en} (${found.price.en}, ${found.minutes} min). Open times:\n${days.map((day) => `${day.date.date}: ${day.times.slice(0, 4).join(", ")}`).join("\n")}\nThe clinic calls back to confirm a request.` };
    }
    return { text: "I can't help with that here." };
  }

  /**
   * Write a reply as an OpenAI-style event stream.
   *
   * :param reply: {text} or {calls}.
   * :return: The stream's text.
   */
  stream(reply) {
    const chunks = [];
    if (reply.calls) {
      chunks.push({ choices: [{ index: 0, delta: { role: "assistant", tool_calls: reply.calls.map((call, index) => ({ index, id: `call_${++this.calls}`, type: "function", function: { name: call.name, arguments: JSON.stringify(call.args) } })) } }] });
      chunks.push({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] });
    } else {
      chunks.push({ choices: [{ index: 0, delta: { role: "assistant", content: reply.text } }] });
      chunks.push({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
    }
    // The reply names the stand-in, so the chat's model badge never claims a real model.
    return chunks.map((chunk) => `data: ${JSON.stringify({ id: "e2e", object: "chat.completion.chunk", model: "scripted-test-model", ...chunk })}\n\n`).join("") + "data: [DONE]\n\n";
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, anthropic-dangerous-direct-browser-access",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

/**
 * Answer the router's requests from the scripted model.
 *
 * :param model: The scripted model.
 * :param route: The Playwright route.
 */
async function router(model, route) {
  const request = route.request();
  const url = new URL(request.url());
  if (request.method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: CORS });
  } else if (url.pathname.endsWith("/models")) {
    await route.fulfill({ status: 200, headers: { ...CORS, "Content-Type": "application/json" }, body: JSON.stringify({ object: "list", data: [{ id: MODEL, object: "model" }] }) });
  } else if (url.pathname.endsWith("/chat/completions")) {
    const reply = model.answer(JSON.parse(request.postData() || "{}"), request.headers());
    await route.fulfill({ status: 200, headers: { ...CORS, "Content-Type": "text/event-stream" }, body: model.stream(reply) });
  } else {
    await route.fulfill({ status: 404, headers: CORS, body: "not scripted" });
  }
}

/**
 * Save the made-up key in the page's AI model settings, as a visitor would.
 *
 * :param page: The page.
 */
async function saveKey(page) {
  await page.waitForSelector("#ns-input");
  await page.evaluate(() => {
    for (const details of document.querySelectorAll("#agent-app details")) {
      if (details.querySelector("#ns-key")) {
        details.open = true;
      }
    }
  });
  await page.fill("#ns-key", FAKE_KEY);
  await page.click("#ns-apply");
  await page.waitForTimeout(1500);
  await page.waitForSelector("#ns-input");
  await page.waitForFunction(() => !document.querySelector("#agent-app")?.textContent.includes("API key required"), null, { timeout: 15000 });
}

/**
 * Send a chat message.
 *
 * :param page: The page.
 * :param text: The message.
 */
async function send(page, text) {
  await page.fill("#ns-input", text);
  await page.press("#ns-input", "Enter");
}

/**
 * Wait until the chat shows a text.
 *
 * :param page: The page.
 * :param text: The text.
 * :param timeout: Milliseconds.
 */
async function waitForChat(page, text, timeout = 60000) {
  await page.waitForFunction((wanted) => document.querySelector("#ns-msgs")?.textContent.includes(wanted), text, { timeout });
}

await mkdir(SHOTS, { recursive: true });
const servers = ENV === "local" ? await serveAll("local") : [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const model = new ScriptedModel();
const partnerRequestsWithKey = [];
let hotelKeySaved = false;
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1000 }, locale: "en-US" });
  await context.route("https://api.otari.ai/**", (route) => router(model, route));
  // The key may go only to the router. On loopback hosts (only), the reference runtime
  // also keeps the saved setup in a cookie for that host (spec section 4, "Reference
  // storage"), so the concierge's own requests to [::1] carry it; the partners' hosts must
  // not, until the visitor saves a key on the hotel's own page in step 4.
  context.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("https://api.otari.ai")) {
      return;
    }
    const headers = { ...request.headers() };
    const cookie = headers.cookie || "";
    delete headers.cookie;
    const partnerHost = [ORIGINS.hotel, ORIGINS.clinic].some((origin) => url.startsWith(`${origin}/`));
    if (JSON.stringify(headers).includes(FAKE_KEY) || (partnerHost && !hotelKeySaved && cookie.includes(FAKE_KEY))) {
      partnerRequestsWithKey.push(url);
    }
  });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  context.on("page", (opened) => {
    opened.on("pageerror", (error) => problems.push(`${opened.url()}: ${error.message}`));
    opened.on("console", (message) => {
      if (message.type() === "error") {
        console.log(`  [${opened.url()}] console error: ${message.text()}`);
      }
    });
  });

  let hotel;
  if (ONLY_HOTEL) {
    const today = new Date().toISOString().slice(0, 10);
    model.trip = { checkIn: ScriptedModel.addDays(today, 14), checkOut: ScriptedModel.addDays(today, 16) };
    hotel = page;
    await hotel.goto(HOTEL, { waitUntil: "networkidle" });
  } else {
  // 1. The concierge plans a visit with both partner networks.
  await page.goto(CONCIERGE, { waitUntil: "networkidle" });
  await saveKey(page);
  await page.locator("#assistant").scrollIntoViewIfNeeded();
  await send(page, "I need an implant consultation and two nights nearby for 2 people, starting two weeks from today. Plan it.");
  const card = page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]').last();
  await card.waitFor({ timeout: 30000 });
  await page.screenshot({ path: path.join(SHOTS, `${PREFIX}1-concierge-consent-card.png`) });
  await card.click();
  await page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]').last().waitFor({ timeout: 30000 });
  await page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]').last().click();
  await waitForChat(page, "Here is your plan");
  await page.waitForTimeout(800);
  await page.locator("#assistant").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, `${PREFIX}2-concierge-plan-chat.png`) });
  const planItems = await page.locator("#plan .plan-items li").count();
  assert.equal(planItems, 3, "The plan on the page has check-in, appointment and check-out.");
  await page.locator("#trip").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, `${PREFIX}3-concierge-plan-on-page.png`) });
  console.log(`1. Concierge plan: ${model.trip.unit}, ${model.trip.total}; appointment ${model.trip.appointment} ${model.trip.time}. Model requests: ${model.requests.length} (${ScriptedModel.byAgent(model.requests)}).`);
  model.mark = model.requests.length;

  // 2. The visitor books the apartment in the hotel's own window.
  await page.locator("#assistant").scrollIntoViewIfNeeded();
  await send(page, "Book the apartment for us, please.");
  await page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]').last().waitFor({ timeout: 30000 });
  await page.locator('#ns-msgs .ns-consent-actions [data-d="allow"]').last().click();
  const open = page.locator('#ns-msgs [data-d="open"]').last();
  await open.waitFor({ timeout: 30000 });
  await page.screenshot({ path: path.join(SHOTS, `${PREFIX}4-concierge-open-partner-window.png`) });
  const [popup] = await Promise.all([context.waitForEvent("page"), open.click()]);
  await popup.waitForSelector("#write-name", { timeout: 45000 }).catch(async (error) => {
    console.log(`  The window shows: ${(await popup.textContent("body").catch(() => "(closed)"))?.slice(0, 300)} (${popup.url()})`);
    throw error;
  });
  await popup.setViewportSize({ width: 700, height: 760 });
  await popup.fill("#write-name", "Sara Adel");
  await popup.fill("#write-phone", "0100 555 0199");
  await popup.screenshot({ path: path.join(SHOTS, `${PREFIX}5-hotel-booking-window.png`) });
  // The runtime closes the window as soon as the request is sent.
  await Promise.all([popup.waitForEvent("close", { timeout: 15000 }), popup.click("button[type=submit]")]);
  await waitForChat(page, "Booking request YS-");
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, `${PREFIX}7-concierge-booking-code.png`) });
  const code = (await page.textContent("#ns-msgs")).match(/YS-[A-Z0-9]{4}/)[0];
  console.log(`2. Booked in the hotel's window: ${code}. Model requests: ${model.requests.length - model.mark}.`);
  await popup.close().catch(() => {});

  // 3. The hotel's own page shows the request, made through the partner window.
  hotel = await context.newPage();
  hotel.on("pageerror", (error) => problems.push(error.message));
  await hotel.goto(HOTEL, { waitUntil: "networkidle" });
  await hotel.locator("#book").scrollIntoViewIfNeeded();
  assert.ok((await hotel.textContent("#requests")).includes(code), "The hotel page lists the request made in its window.");
  await hotel.screenshot({ path: path.join(SHOTS, `${PREFIX}8-hotel-requests.png`) });
  console.log("3. The hotel page lists the request made through its window.");
  }

  // 4. On the hotel's own page, in Arabic: a question, then a request it confirms first.
  await hotel.click("[data-lang-switch]");
  hotelKeySaved = true;
  await saveKey(hotel);
  await hotel.locator("#assistant").scrollIntoViewIfNeeded();
  await send(hotel, `هل توجد شقة متاحة لشخصين من ${model.trip.checkIn} إلى ${model.trip.checkOut}؟ وكم السعر؟`);
  await waitForChat(hotel, "المتاح لشخصين");
  await hotel.waitForTimeout(500);
  await hotel.screenshot({ path: path.join(SHOTS, `${PREFIX}9-hotel-arabic-answer.png`) });
  await send(hotel, "احجز أول شقة متاحة باسم سارة عادل، هاتف 0100 555 0199");
  const dialog = hotel.locator("dialog.assistant-review");
  await dialog.waitFor({ timeout: 30000 });
  await hotel.screenshot({ path: path.join(SHOTS, `${PREFIX}10-hotel-arabic-confirm-dialog.png`) });
  await dialog.locator("button:not(.assistant-decline)").last().click();
  await waitForChat(hotel, "تم.");
  await hotel.waitForTimeout(500);
  await hotel.screenshot({ path: path.join(SHOTS, `${PREFIX}11-hotel-arabic-request-sent.png`) });
  console.log("4. Arabic question and confirmed booking request on the hotel page.");

  // Checks across the whole run.
  const agents = [...new Set(model.requests.map((entry) => entry.agent))];
  console.log(`Agents that ran: ${agents.join(", ")}`);
  const expectedAgents = ONLY_HOTEL ? ["yasmina_assistant", "yasmina_bookings"] : ["concierge_assistant", "yasmina_assistant", "lulu_assistant", "yasmina_bookings"];
  for (const expected of expectedAgents) {
    assert.ok(agents.includes(expected), `${expected} ran.`);
  }
  assert.ok(!agents.includes("unknown"), "Every model request carried a published agent's instructions.");
  assert.ok(model.requests.every((entry) => entry.authorization === `Bearer ${FAKE_KEY}`), "Every model request went to the router with the visitor's key.");
  const partnerCalls = model.requests.filter((entry) => entry.agent !== "concierge_assistant" && entry.tools.includes("website_book_stay"));
  assert.ok(ONLY_HOTEL || partnerCalls.length > 0, "The hotel's network ran inside the concierge's page with the shared actions.");
  assert.deepEqual(partnerRequestsWithKey, [], "No request to a partner site, and no header but the router's Authorization, carried the key.");
  assert.deepEqual(problems, [], "No page errors.");
  console.log(`Model requests: ${model.requests.length}; requests to partner sites with the key: ${partnerRequestsWithKey.length}.`);
  console.log("\nE2E PASS");
  await context.close();
} catch (error) {
  failed = true;
  console.error("\nE2E FAIL:", error);
  for (const opened of browser.contexts().flatMap((context) => context.pages())) {
    const chat = await opened.textContent("#ns-msgs").catch(() => null);
    if (chat) {
      console.error(`\nChat on ${opened.url()}:\n${chat.slice(-1500)}`);
    }
  }
} finally {
  await browser.close();
  for (const server of servers) {
    server.close();
  }
}
process.exit(failed ? 1 : 0);
