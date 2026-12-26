// Yasmina Garden Suites: network, actions, business rules, dialog and bridge.
import assert from "node:assert/strict";
import test from "node:test";
import { DIST, ORIGINS, ScriptedModel, bridgeCatalog, loadSite } from "./helpers.mjs";

const { Dates } = await import(new URL("hotel/shared/dates.js", DIST).href);
Dates.setToday("2027-01-04");
const { HotelStore } = await import(new URL("hotel/js/hotel-store.js", DIST).href);
const { JsonStore } = await import(new URL("hotel/shared/store.js", DIST).href);
const { HotelData } = await import(new URL("hotel/js/hotel-data.js", DIST).href);
const { App } = await import(new URL("hotel/js/page.js", DIST).href);
const { AssistantMount } = await import(new URL("hotel/site.js", DIST).href);
const site = await loadSite("hotel", "yasmina_suites");
const CALL_BUDGET = 16000;

/**
 * Find a stay the store can book: the first free apartment and dates from a start day.
 *
 * :param store: The hotel store.
 * :param nights: How many nights.
 * :param guests: How many guests.
 * :return: {unitId, checkIn, checkOut, guests}.
 */
function freeStay(store, nights = 2, guests = 2) {
  for (let offset = 7; offset < 90; offset += 1) {
    const checkIn = Dates.addDays(Dates.today(), offset);
    const found = store.search({ checkIn, checkOut: Dates.addDays(checkIn, nights), guests });
    const free = found.results.find((result) => result.available);
    if (free) {
      return { unitId: free.unitId, checkIn, checkOut: Dates.addDays(checkIn, nights), guests };
    }
  }
  throw new Error("No free stay found.");
}

test("the network is valid and its front agent is the manifest's", () => {
  const result = site.validateNetwork(site.network);
  assert.deepEqual(result.errors, []);
  assert.equal(site.network.findFrontMan(), site.manifest.networks[0].front_man);
  assert.deepEqual(site.config.metadata.sample_queries, site.manifest.networks[0].sample_queries);
  const agents = site.config.tools.filter((tool) => tool.instructions).map((tool) => tool.name);
  assert.deepEqual(agents, ["yasmina_assistant", "yasmina_bookings"]);
});

test("every agentTools name is a local page action, except the bridge-only book_stay", () => {
  const local = site.registry.catalog(site.scope).map((entry) => `${entry.name}:${entry.availability}`).sort();
  assert.deepEqual(local, ["check_availability:local-only", "fill_booking_form:local-only", "get_hotel_info:local-only", "request_booking:local-only"]);
  assert.deepEqual(site.manifest.actions.agentTools.filter((name) => !local.some((entry) => entry.startsWith(`${name}:`))), ["book_stay"]);
});

test("the front agent reads the page through a website tool, within the call budget", async (t) => {
  const model = new ScriptedModel([{ tool: "website_get_hotel_info", arguments: {} }, { text: "Here is what I found." }]);
  const ctx = site.context(model, async () => true);
  const result = await site.runner.runAgent(ctx, ctx.frontMan, "What apartments do you have?", null, []);
  assert.ok(model.toolNames(0).includes("website_get_hotel_info"));
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.today.date, "2027-01-04");
  assert.equal(receipt.result.units.length, 4);
  assert.match(result.text, /found/);
  const prompt = model.calls[0].messages[0].content.length;
  const tools = JSON.stringify(model.calls[0].tools).length;
  t.diagnostic(`yasmina_assistant sends ${prompt} characters of system prompt and ${tools} of tool definitions per call.`);
  assert.ok(prompt + tools <= CALL_BUDGET);
});

test("the front agent cannot send a booking request itself; the bookings agent can", async () => {
  const ctx = site.context(new ScriptedModel([]), async () => true);
  assert.equal(await site.tool(ctx, "yasmina_assistant", "request_booking"), undefined);
  assert.ok(await site.tool(ctx, "yasmina_bookings", "request_booking"));
});

test("check_availability changes nothing on the page", async () => {
  const before = await site.read("get_hotel_info");
  const stay = freeStay(App.page.store);
  const found = await site.read("check_availability", { checkIn: stay.checkIn, checkOut: stay.checkOut, guests: 2 });
  assert.equal(found.ok, true);
  assert.equal(found.results.length, 4);
  assert.deepEqual(await site.read("get_hotel_info"), before);
});

test("fill_booking_form fills the form and the schema refuses an unknown apartment", async () => {
  const ctx = site.context(new ScriptedModel([]), async () => true);
  const entry = await site.tool(ctx, "yasmina_assistant", "fill_booking_form");
  const stay = freeStay(App.page.store);
  const receipt = await site.runner.dispatchToolCall(ctx, entry, stay, null, []);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.quote.ok, true);
  assert.deepEqual((await site.read("get_hotel_info")).bookingForm, stay);
  // The runtime checks the schema before the action runs; the model then gets "Error from tool".
  await assert.rejects(site.runner.dispatchToolCall(ctx, entry, { unitId: "castle" }, null, []), /Invalid arguments\.unitId/);
  assert.deepEqual((await site.read("get_hotel_info")).bookingForm, stay);
});

test("request_booking needs a confirmation callback, and a decline changes nothing", async () => {
  const ctx = site.context(new ScriptedModel([]), undefined);
  assert.equal(await site.tool(ctx, "yasmina_bookings", "request_booking"), undefined);
  const declining = site.context(new ScriptedModel([]), async () => false);
  const entry = await site.tool(declining, "yasmina_bookings", "request_booking");
  const before = await site.read("get_hotel_info");
  const receipt = await site.runner.dispatchToolCall(declining, entry, { ...freeStay(App.page.store), name: "Test Guest", phone: "0100 555 0100" }, null, []);
  assert.equal(receipt.status, "cancelled");
  assert.deepEqual(await site.read("get_hotel_info"), before);
});

test("an approved request is saved with a code, holds the apartment and shows in the state", async () => {
  const approving = site.context(new ScriptedModel([]), async () => true);
  const entry = await site.tool(approving, "yasmina_bookings", "request_booking");
  const stay = freeStay(App.page.store);
  const unit = HotelStore.unit(stay.unitId);
  const freeBefore = App.page.store.freeCount(unit, stay.checkIn);
  const receipt = await site.runner.dispatchToolCall(approving, entry, { ...stay, name: "  Sara Adel  ", phone: "0100 555 0199", notes: "Late arrival" }, null, []);
  assert.equal(receipt.status, "succeeded");
  assert.match(receipt.result.code, /^YS-[A-Z0-9]{4}$/);
  assert.equal(App.page.store.freeCount(unit, stay.checkIn), freeBefore - 1);
  const state = await site.read("get_hotel_info");
  assert.equal(state.requestsInThisBrowser[0].code, receipt.result.code);
  assert.ok(!JSON.stringify(state).includes("0100 555 0199"), "The state the model reads leaves out the visitor's phone.");
});

test("the store refuses each broken rule without saving anything", () => {
  const store = new HotelStore(new JsonStore("test.refusals"));
  const stay = freeStay(store);
  const good = { ...stay, name: "Test Guest", phone: "0100 555 0100" };
  const cases = [
    [{ checkIn: "2027-01-03" }, "checkIn"],
    [{ checkIn: "2027-13-01" }, "checkIn"],
    [{ checkOut: stay.checkIn }, "checkOut"],
    [{ checkOut: Dates.addDays(stay.checkIn, 22) }, "checkOut"],
    [{ checkIn: Dates.addDays(Dates.today(), 121), checkOut: Dates.addDays(Dates.today(), 122) }, "checkIn"],
    [{ guests: 0 }, "guests"],
    [{ guests: HotelStore.unit(stay.unitId).maxGuests + 1 }, "guests"],
    [{ name: "A" }, "name"],
    [{ phone: "12345" }, "phone"],
    [{ phone: "0100 555 01AB" }, "phone"],
    [{ unitId: "castle" }, "unitId"],
  ];
  for (const [change, field] of cases) {
    const result = store.submitRequest({ ...good, ...change }, "test");
    assert.equal(result.ok, false, JSON.stringify(change));
    assert.equal(result.field, field, JSON.stringify(change));
    assert.ok(result.reasonAr, "Every refusal has an Arabic reason too.");
  }
  assert.deepEqual(store.requests(), []);
  assert.equal(store.submitRequest(good, "test").ok, true);
});

test("prices: Thursday and Friday nights cost the weekend rate", () => {
  const store = new HotelStore(new JsonStore("test.prices"));
  for (const unit of HotelData.UNITS) {
    // A week from Monday 2027-01-11: Thu 14 and Fri 15 are weekend nights.
    let expected = 0;
    for (let index = 0; index < 7; index += 1) {
      const weekday = Dates.weekday(Dates.addDays("2027-01-11", index));
      expected += weekday === 4 || weekday === 5 ? unit.weekend : unit.weeknight;
    }
    const total = [0, 1, 2, 3, 4, 5, 6].reduce((sum, index) => sum + HotelStore.rate(unit, Dates.addDays("2027-01-11", index)), 0);
    assert.equal(total, expected);
    assert.equal(expected, unit.weeknight * 5 + unit.weekend * 2);
  }
  const stay = freeStay(store, 1, 1);
  const quote = store.quote(stay);
  const unit = HotelStore.unit(stay.unitId);
  assert.equal(quote.total.amount, HotelStore.rate(unit, stay.checkIn));
});

test("the dialog has words in both languages, shows the real details and refuses what the site refuses", () => {
  for (const lang of ["en", "ar"]) {
    const words = AssistantMount.DIALOGS.request_booking[lang];
    for (const key of ["title", "sentence", "confirm", "decline"]) {
      assert.ok(words[key], `${lang}.${key}`);
    }
  }
  const stay = freeStay(App.page.store);
  const details = AssistantMount.reviewDetails("request_booking", { ...stay, name: "Sara Adel", phone: "0100 555 0199" }, "en");
  assert.equal(details.Name, "Sara Adel");
  assert.ok(details["Total (paid on arrival)"].startsWith("EGP"));
  const arabic = AssistantMount.reviewDetails("request_booking", { ...stay, name: "سارة عادل", phone: "0100 555 0199" }, "ar");
  assert.equal(arabic["الاسم"], "سارة عادل");
  const refused = AssistantMount.reviewDetails("request_booking", { ...stay, name: "Sara", phone: "nope" }, "en");
  assert.match(refused.refusal, /phone/);
});

test("the bridge shares two public reads with every site and the booking window with the concierge only", async () => {
  const entries = await bridgeCatalog(site);
  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry]));
  assert.deepEqual(Object.keys(byName).sort(), ["book_stay", "check_availability", "get_hotel_info"]);
  for (const name of ["get_hotel_info", "check_availability"]) {
    assert.equal(byName[name].effect, "read");
    assert.deepEqual(byName[name].callerOrigins, ["*"]);
  }
  assert.equal(byName.book_stay.effect, "irreversible");
  assert.equal(byName.book_stay.confirmsInWindow, true);
  assert.deepEqual(byName.book_stay.callerOrigins, [ORIGINS.concierge]);
  assert.ok(!JSON.stringify(byName.book_stay.inputSchema).includes("phone"), "The agent never passes the visitor's details to the window.");
});
