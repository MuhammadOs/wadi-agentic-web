// Wadi Al-Noor Concierge: network, partner declarations and the trip plan.
import assert from "node:assert/strict";
import test from "node:test";
import { DIST, ORIGINS, ScriptedModel, loadSite } from "./helpers.mjs";

const { Dates } = await import(new URL("concierge/shared/dates.js", DIST).href);
Dates.setToday("2027-01-04");
const { PlanStore } = await import(new URL("concierge/js/plan-store.js", DIST).href);
const { JsonStore } = await import(new URL("concierge/shared/store.js", DIST).href);
const site = await loadSite("concierge", "wadi_concierge");
const HOTEL = `${ORIGINS.hotel}/yasmina_suites`;
const CLINIC = `${ORIGINS.clinic}/lulu_dental`;

test("the network is valid and calls exactly the two partner networks, each with a consent label", () => {
  const result = site.validateNetwork(site.network);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.externals.sort(), [HOTEL, CLINIC].sort());
  assert.equal(site.config.link_labels[HOTEL], "Yasmina Garden Suites");
  assert.equal(site.config.link_labels[CLINIC], "Lulu Dental Clinic");
  assert.deepEqual(site.manifest.allowed_peers.sort(), [ORIGINS.hotel, ORIGINS.clinic].sort());
  assert.equal(site.manifest.peer_policy.mode, "closed");
});

test("the front agent is offered its website tools and the two partner tools", async () => {
  const ctx = site.context(new ScriptedModel([]), async () => true);
  const table = await site.runner.buildToolTable(ctx, site.network.getAgentSpec("concierge_assistant"), [], null);
  const names = [...table.toolByName.keys()].sort();
  for (const name of ["website_get_trip_plan", "website_set_trip_plan", "yasmina_suites", "lulu_dental"]) {
    assert.ok(names.includes(name), `${name} in ${names.join(", ")}`);
  }
});

test("partner tools need a consent card: they come from another origin", () => {
  assert.equal(site.runner.requiresThirdPartyApproval(HOTEL, ORIGINS.concierge), true);
  assert.equal(site.runner.requiresThirdPartyApproval(CLINIC, ORIGINS.concierge), true);
});

test("set_trip_plan writes a sorted plan through the runtime and get_trip_plan reads it back", async () => {
  const model = new ScriptedModel([
    { tool: "website_set_trip_plan", arguments: { items: [
      { date: "2027-01-12", time: "12:00", title: "Check out", source: "yasmina_suites" },
      { date: "2027-01-10", time: "14:00", title: "Check in", source: "yasmina_suites", note: "EGP 4,800" },
      { date: "2027-01-11", time: "12:30", title: "Implant consultation", source: "lulu_dental" },
    ] } },
    { tool: "website_get_trip_plan", arguments: {} },
    { text: "Planned." },
  ]);
  const ctx = site.context(model, async () => true);
  await site.runner.runAgent(ctx, ctx.frontMan, "Plan it.", null, []);
  const saved = model.toolResults(1)[0];
  assert.equal(saved.status, "succeeded");
  assert.deepEqual(saved.result.items.map((item) => item.date), ["2027-01-10", "2027-01-11", "2027-01-12"]);
  const read = model.toolResults(2)[1];
  assert.equal(read.result.plan.length, 3);
  assert.equal(read.result.partners.length, 2);
  assert.equal(read.result.today.date, "2027-01-04");
});

test("the plan refuses past dates, bad times and empty titles, and changes nothing", () => {
  const store = new PlanStore(new JsonStore("test.plan"));
  assert.equal(store.setPlan([{ date: "2027-01-10", title: "Keep" }]).ok, true);
  for (const item of [{ date: "2027-01-03", title: "Past" }, { date: "2027-01-10", time: "25:00", title: "Bad time" }, { date: "2027-01-10", title: " " }]) {
    assert.equal(store.setPlan([item]).ok, false, JSON.stringify(item));
  }
  assert.equal(store.setPlan(new Array(13).fill({ date: "2027-01-10", title: "x" })).ok, false);
  assert.deepEqual(store.items().map((item) => item.title), ["Keep"]);
  assert.equal(store.setPlan([{ date: "2027-01-10", title: "x", source: "somewhere" }]).items[0].source, "concierge");
});
