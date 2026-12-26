// Lulu Dental Clinic: network, actions, business rules, dialog and bridge.
import assert from "node:assert/strict";
import test from "node:test";
import { DIST, ORIGINS, ScriptedModel, bridgeCatalog, loadSite } from "./helpers.mjs";

const { Dates } = await import(new URL("clinic/shared/dates.js", DIST).href);
// Monday 4 January 2027; Friday 8 January is a closed day.
Dates.setToday("2027-01-04");
const { ClinicStore } = await import(new URL("clinic/js/clinic-store.js", DIST).href);
const { JsonStore } = await import(new URL("clinic/shared/store.js", DIST).href);
const { App } = await import(new URL("clinic/js/page.js", DIST).href);
const { AssistantMount } = await import(new URL("clinic/site.js", DIST).href);
const site = await loadSite("clinic", "lulu_dental");

/**
 * Find an open slot for a service from tomorrow.
 *
 * :param store: The clinic store.
 * :param serviceId: The service.
 * :return: {serviceId, date, time}.
 */
function openSlot(store, serviceId = "checkup") {
  for (let offset = 1; offset < 60; offset += 1) {
    const date = Dates.addDays(Dates.today(), offset);
    const open = store.openTimes(serviceId, date);
    if (open.ok && open.times.length) {
      return { serviceId, date, time: open.times[0] };
    }
  }
  throw new Error("No open slot.");
}

test("the network is valid, with a front agent and an appointments agent", () => {
  assert.deepEqual(site.validateNetwork(site.network).errors, []);
  assert.equal(site.network.findFrontMan(), "lulu_assistant");
  assert.deepEqual(site.config.metadata.sample_queries, site.manifest.networks[0].sample_queries);
  assert.match(site.config.commondefs.replacement_strings.grounding_rules, /Never diagnose/);
});

test("the front agent reads the clinic's facts through a website tool", async () => {
  const model = new ScriptedModel([{ tool: "website_get_clinic_info", arguments: {} }, { text: "Done." }]);
  const ctx = site.context(model, async () => true);
  await site.runner.runAgent(ctx, ctx.frontMan, "ما هي مواعيد العمل؟", null, []);
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.today.iso, "2027-01-04");
  assert.equal(receipt.result.services.length, 6);
  assert.equal(receipt.result.hours.closed.en, "Friday");
});

test("open slots respect the closed Friday, the request window and the visit length", () => {
  const store = new ClinicStore(new JsonStore("test.slots"));
  assert.equal(store.openTimes("checkup", "2027-01-08").ok, false, "Friday is closed.");
  assert.equal(store.openTimes("checkup", Dates.today()).ok, false, "Requests start tomorrow.");
  assert.equal(store.openTimes("checkup", Dates.addDays(Dates.today(), 61)).ok, false, "60 days ahead at most.");
  const long = store.openTimes("root_canal", "2027-01-05");
  assert.ok(long.times.every((time) => time <= "18:30"), "A 90-minute visit ends by 20:00.");
  assert.equal(store.checkSlot({ serviceId: "whitening", date: "2027-01-05", time: "19:00" }).ok, false);
  assert.equal(store.checkSlot({ serviceId: "checkup", date: "2027-01-05", time: "12:15" }).ok, false);
  const week = store.findSlots({ serviceId: "checkup", date: "2027-01-05", days: 7 });
  const friday = week.days.find((day) => day.date.date === "2027-01-08");
  assert.deepEqual(friday.times, []);
  assert.match(friday.why, /Friday/);
});

test("fill_appointment_form fills the form and checks the time", async () => {
  const ctx = site.context(new ScriptedModel([]), async () => true);
  const entry = await site.tool(ctx, "lulu_assistant", "fill_appointment_form");
  const slot = openSlot(App.page.store);
  const receipt = await site.runner.dispatchToolCall(ctx, entry, slot, null, []);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.slot.ok, true);
  assert.deepEqual((await site.read("get_clinic_info")).appointmentForm, slot);
});

test("request_appointment needs confirmation; a decline changes nothing; an approval books the slot", async () => {
  assert.equal(await site.tool(site.context(new ScriptedModel([]), undefined), "lulu_appointments", "request_appointment"), undefined);
  assert.equal(await site.tool(site.context(new ScriptedModel([]), async () => true), "lulu_assistant", "request_appointment"), undefined, "Only the appointments agent can send a request.");
  const slot = openSlot(App.page.store, "cleaning");
  const args = { ...slot, name: "Omar Fathy", phone: "0111 555 0123" };
  const declining = site.context(new ScriptedModel([]), async () => false);
  const before = await site.read("get_clinic_info");
  const declined = await site.runner.dispatchToolCall(declining, await site.tool(declining, "lulu_appointments", "request_appointment"), args, null, []);
  assert.equal(declined.status, "cancelled");
  assert.deepEqual(await site.read("get_clinic_info"), before);
  const approving = site.context(new ScriptedModel([]), async () => true);
  const done = await site.runner.dispatchToolCall(approving, await site.tool(approving, "lulu_appointments", "request_appointment"), args, null, []);
  assert.equal(done.status, "succeeded");
  assert.match(done.result.code, /^LD-[A-Z0-9]{4}$/);
  assert.equal(App.page.store.checkSlot(slot).ok, false, "Both 30-minute slots of the cleaning are now held.");
  const second = ClinicStore.slotsFor(ClinicStore.service("cleaning"), slot.time)[1];
  assert.equal(App.page.store.slotTaken(slot.date, second), true);
});

test("the store refuses each broken rule without saving anything", () => {
  const store = new ClinicStore(new JsonStore("test.refusals"));
  const good = { ...openSlot(store), name: "Test Patient", phone: "0100 555 0100" };
  const cases = [
    [{ date: "2027-01-08" }, "date"],
    [{ date: Dates.today() }, "date"],
    [{ time: "07:00" }, "time"],
    [{ serviceId: "botox" }, "serviceId"],
    [{ name: "" }, "name"],
    [{ phone: "abc" }, "phone"],
    [{ notes: "x".repeat(301) }, "notes"],
  ];
  for (const [change, field] of cases) {
    const result = store.submitRequest({ ...good, ...change }, "test");
    assert.equal(result.ok, false, JSON.stringify(change));
    assert.equal(result.field, field, JSON.stringify(change));
  }
  assert.deepEqual(store.requests(), []);
});

test("the dialog shows the real details in both languages and refuses a taken time", () => {
  const slot = openSlot(App.page.store, "implant_consult");
  const en = AssistantMount.reviewDetails("request_appointment", { ...slot, name: "Omar Fathy", phone: "0111 555 0123" }, "en");
  assert.equal(en.Price, "EGP 600");
  const ar = AssistantMount.reviewDetails("request_appointment", { ...slot, name: "عمر فتحي", phone: "0111 555 0123" }, "ar");
  assert.equal(ar["الاسم"], "عمر فتحي");
  assert.ok(AssistantMount.reviewDetails("request_appointment", { ...slot, date: "2027-01-08", name: "Omar", phone: "0111 555 0123" }, "en").refusal);
  for (const lang of ["en", "ar"]) {
    assert.ok(AssistantMount.DIALOGS.request_appointment[lang].confirm);
  }
});

test("the bridge shares public reads with every site and the appointment window with the concierge only", async () => {
  const entries = await bridgeCatalog(site);
  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry]));
  assert.deepEqual(Object.keys(byName).sort(), ["book_appointment", "find_open_slots", "get_clinic_info"]);
  assert.deepEqual(byName.find_open_slots.callerOrigins, ["*"]);
  assert.deepEqual(byName.book_appointment.callerOrigins, [ORIGINS.concierge]);
  assert.equal(byName.book_appointment.confirmsInWindow, true);
});
