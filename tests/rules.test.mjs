import assert from "node:assert/strict";
import test from "node:test";
import { airport, checkRights, claimLetter, distanceKm, findAirports } from "../js/rules.js";

const base = { from: "ATH", to: "CDG", airline: "eu", date: "2026-12-01", event: "delay", arrivalDelayHours: 5 };
const amounts = (over) => {
  const r = checkRights({ ...base, ...over });
  assert.equal(r.ok, true, r.reason);
  return Object.fromEntries(r.results.map((x) => [x.regime, x.amount]));
};

test("distances match published great-circle figures", () => {
  const near = (a, b, km) => assert.ok(Math.abs(distanceKm(airport(a), airport(b)) - km) < 15, `${a}-${b}: ${distanceKm(airport(a), airport(b))}`);
  near("LHR", "JFK", 5540); near("TLV", "LHR", 3587); near("LHR", "CDG", 348);
});
test("EU delay: 3-hour edge and each distance band", () => {
  assert.deepEqual(amounts({ arrivalDelayHours: 2.9 }), { eu: 0 });
  assert.deepEqual(amounts({ arrivalDelayHours: 3 }), { eu: 400 });
  assert.deepEqual(amounts({ from: "CDG", to: "FRA" }), { eu: 250 });
  assert.deepEqual(amounts({ from: "CDG", to: "JFK", airline: "other" }), { eu: 600 });
  assert.deepEqual(amounts({ from: "CDG", to: "JFK", arrivalDelayHours: 3.5 }), { eu: 300 });
  assert.deepEqual(amounts({ from: "CDG", to: "JFK", arrivalDelayHours: 4 }), { eu: 600 });
});
test("a long trip inside the EU stays in the middle band", () => {
  assert.deepEqual(amounts({ from: "HEL", to: "TFS" }), { eu: 400 });
  assert.deepEqual(amounts({ from: "CDG", to: "RUN" }), { eu: 400 });
});
test("who is covered", () => {
  assert.deepEqual(amounts({ from: "JFK", to: "CDG", airline: "other" }), {});
  assert.deepEqual(amounts({ from: "JFK", to: "CDG" }), { eu: 600 });
  assert.deepEqual(amounts({ from: "JFK", to: "LHR", airline: "uk" }), { uk: 520 });
  assert.deepEqual(amounts({ from: "JFK", to: "LHR", airline: "other" }), {});
  assert.deepEqual(amounts({ from: "LHR", to: "CDG" }), { eu: 250, uk: 220 });
  assert.deepEqual(amounts({ from: "ECN", to: "IST", airline: "other" }), {});
});
test("Israel counts the delay at departure, from 8 hours", () => {
  assert.deepEqual(amounts({ from: "TLV", to: "LCA", airline: "other", departureDelayHours: 7.9 }), { il: 0 });
  assert.deepEqual(amounts({ from: "TLV", to: "LCA", airline: "other", departureDelayHours: 8 }), { il: 1530 });
  assert.deepEqual(amounts({ from: "TLV", to: "CDG", airline: "other", departureDelayHours: 9 }), { il: 2450 });
  assert.deepEqual(amounts({ from: "TLV", to: "JFK", airline: "other", departureDelayHours: 9 }), { il: 3670 });
  assert.deepEqual(amounts({ from: "TLV", to: "CDG", airline: "other" }), { il: null });
  assert.deepEqual(amounts({ from: "CDG", to: "TLV", departureDelayHours: 5 }), { eu: 400, il: 0 });
  assert.deepEqual(amounts({ from: "TLV", to: "ETM", airline: "other", departureDelayHours: 9 }), {});
});
test("cancellations: notice and the new flight", () => {
  const c = { event: "cancelled", arrivalDelayHours: undefined };
  assert.deepEqual(amounts({ ...c, noticeDays: 14 }), { eu: 0 });
  assert.deepEqual(amounts({ ...c, noticeDays: 13 }), { eu: 400 });
  assert.deepEqual(amounts({ ...c, noticeDays: 10, newDepartureEarlierHours: 2, arrivalDelayHours: 3.9 }), { eu: 0 });
  assert.deepEqual(amounts({ ...c, noticeDays: 10, newDepartureEarlierHours: 2.5, arrivalDelayHours: 1 }), { eu: 200 });
  assert.deepEqual(amounts({ ...c, noticeDays: 3, arrivalDelayHours: 1.9 }), { eu: 0 });
  assert.deepEqual(amounts({ ...c, noticeDays: 3, arrivalDelayHours: 2 }), { eu: 200 });
  assert.deepEqual(amounts({ ...c, noticeDays: 3, arrivalDelayHours: 3.1 }), { eu: 400 });
});
test("the 2027 EU reform changes which amounts can be halved, by flight date", () => {
  const c = { event: "cancelled", noticeDays: 3, arrivalDelayHours: 2.5 };
  assert.deepEqual(amounts({ ...c, date: "2027-10-22" }), { eu: 200 });
  assert.deepEqual(amounts({ ...c, date: "2027-10-23" }), { eu: 400 });
  const after = checkRights({ ...base, date: "2027-10-23" }).results[0];
  assert.match(after.claimBy, /9 months/); assert.match(after.source.name, /2026\/2202/);
});
test("refused boarding", () => {
  assert.deepEqual(amounts({ event: "denied", arrivalDelayHours: undefined }), { eu: 400 });
  assert.deepEqual(amounts({ event: "denied", from: "TLV", to: "LCA", airline: "other", arrivalDelayHours: 4 }), { il: 765 });
});
test("the reason changes the airline's defence, never the amount", () => {
  const risk = (reason, over = {}) => checkRights({ ...base, ...over, reason }).results.map((r) => r.airlineDefence?.risk);
  assert.deepEqual(risk("weather"), ["high"]); assert.deepEqual(risk("technical"), ["low"]);
  assert.deepEqual(risk("airline_strike"), ["low"]); assert.deepEqual(risk(undefined), ["open"]);
  assert.deepEqual(risk("airline_strike", { from: "TLV", to: "JFK", airline: "other", departureDelayHours: 9 }), ["high"]);
});
test("bad input is refused with the field", () => {
  for (const [over, field] of [[{ from: "ZZZ" }, "from"], [{ to: "ATH" }, "to"], [{ date: "2026-02-30" }, "date"], [{ airline: "x" }, "airline"], [{ arrivalDelayHours: -1 }, "arrivalDelayHours"], [{ event: "cancelled" }, "noticeDays"], [{ reason: "toString" }, "reason"]]) {
    const r = checkRights({ ...base, ...over }); assert.equal(r.ok, false); assert.equal(r.field, field);
  }
});
test("letters: blanks without details, totals with them, refusals when nothing is owed", () => {
  const l = claimLetter(base, "eu"); assert.match(l.text, /\[your name\]/); assert.match(l.text, /€400 per passenger/);
  assert.match(claimLetter(base, "eu", { passengers: 3, name: "A B" }).text, /€1,200 for 3 passengers[\s\S]*A B$/);
  assert.equal(claimLetter(base, "il").ok, false); assert.equal(claimLetter({ ...base, arrivalDelayHours: 1 }, "eu").ok, false);
});
test("airport search", () => {
  assert.equal(findAirports("tel aviv")[0].code, "TLV"); assert.equal(findAirports("lhr")[0].code, "LHR");
  assert.equal(findAirports("zurich")[0].code, "ZRH"); assert.equal(findAirports("x").length, 0);
});
test("from October 23, 2027 an EU delay must be more than 3 hours; before that, 3 hours is enough", () => {
  assert.deepEqual(amounts({ arrivalDelayHours: 3 }), { eu: 400 });
  assert.deepEqual(amounts({ arrivalDelayHours: 3, date: "2027-10-22" }), { eu: 400 });
  assert.deepEqual(amounts({ arrivalDelayHours: 3, date: "2027-10-23" }), { eu: 0 });
  assert.deepEqual(amounts({ arrivalDelayHours: 3.1, date: "2027-10-23" }), { eu: 400 });
});
test("cities use the names passengers know, and the local town still finds the airport", () => {
  assert.equal(airport("ATH").city, "Athens"); assert.equal(airport("CDG").city, "Paris"); assert.equal(airport("BHX").city, "Birmingham");
  assert.equal(findAirports("roissy")[0].code, "CDG"); assert.equal(findAirports("athens")[0].code, "ATH");
  for (const q of ["milan", "london", "paris"]) assert.ok(findAirports(q, 3).every((a) => a.city.toLowerCase().startsWith(q)), q);
});
test("the letter is written in the passenger's voice with a readable date", () => {
  const { text } = claimLetter(base, "eu"); assert.match(text, /December 1, 2026/); assert.match(text, /I arrived 5 hours late/); assert.doesNotMatch(text, /\bYou arrived/);
});
