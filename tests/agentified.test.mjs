// The network, the manifest and the actions work together. Real runtime and page code, scripted model, no provider calls.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { ScriptedModel } from "./scripted_model.mjs";
import { StubDocument } from "./stub_document.mjs";

const NAME = "delay_due", BASE = "http://localhost:8080";
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
globalThis.document = StubDocument.fromHtml(await read("index.html"), `${BASE}/`);
const { registerActions } = await import("../site-actions.js");
const { registerActions: registerBridge } = await import("../bridge/bridge-actions.js");
const { App } = await import("../js/app.js");
const network = new AgentNetwork(JSON.parse(await read(`${NAME}.network.json`)), NAME);
const manifest = JSON.parse(await read("agent-manifest.json"));
const TRIP = { from: "TLV", to: "CDG", airline: "eu", date: "2026-12-01", event: "delay", departureDelayHours: 9, arrivalDelayHours: 9 };

async function run(steps, message) {
  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, { base: BASE, network: NAME }) });
  const model = new ScriptedModel(steps);
  const answer = await runAgent({ network, manifest, actions: registry, baseOrigin: BASE, displayOrigin: "localhost:8080", trace: new TraceBus(), isTop: true, frontMan: network.findFrontMan(), history: [], llm: model, confirmWebsiteActions: async () => true }, network.findFrontMan(), { request: message });
  return { answer, model };
}

test("the network is valid and its peer policy is closed", () => {
  assert.deepEqual(validateNetwork(network).errors, []);
  assert.equal(network.findFrontMan(), manifest.networks[0].front_man);
  assert.equal(manifest.peer_policy.mode, "closed");
});
test("the agent fills in the page and shows the letter, and the page holds the real result", async () => {
  const { model } = await run([{ tool: "website_show_trip", arguments: TRIP }, { tool: "website_show_claim_letter", arguments: { rules: "il" } }, { text: "Done." }], "My flight was 9 hours late");
  assert.deepEqual(App.page.result.results.map((r) => [r.regime, r.amount]), [["eu", 400], ["il", 2450]]);
  assert.equal(App.page.letter, "il");
  assert.match(document.getElementById("letter").textContent, /₪2,450 per passenger/);
  assert.match(JSON.stringify(model.calls[1].messages), /2,450/);
});
test("the passenger's name and booking reference never reach the model", async () => {
  document.getElementById("name").value = "Private Person"; document.getElementById("booking").value = "SECRET9";
  const { model } = await run([{ tool: "website_show_trip", arguments: TRIP }, { tool: "website_show_claim_letter", arguments: { rules: "eu" } }, { tool: "website_get_page_state", arguments: {} }, { text: "Done." }], "Write my letter");
  assert.match(document.getElementById("letter").textContent, /SECRET9[\s\S]*Private Person/);
  assert.doesNotMatch(JSON.stringify(model.calls), /Private Person|SECRET9/);
});
test("a bad trip leaves the page as it was", async () => {
  const before = App.page.getState().trip;
  await run([{ tool: "website_show_trip", arguments: { ...TRIP, from: "ZZZ" } }, { text: "Which airport?" }], "x");
  assert.deepEqual(App.page.getState().trip, before);
});
test("other sites get the two read actions and nothing else", () => {
  const shared = []; registerBridge({ register: (a) => shared.push(a) });
  assert.deepEqual(shared.map((a) => [a.name, a.effect, a.callerOrigins]), [["find_airport", "read", ["*"]], ["check_flight_rights", "read", ["*"]]]);
});
