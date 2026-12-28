// The compensation rules. Pure functions: no page, no network, no model.
// Checked on December 28, 2026 against the sources in SOURCES.
import { AIRPORTS } from "./airports.js";

export const SOURCES = {
  eu: { name: "Regulation (EC) No 261/2004", url: "https://eur-lex.europa.eu/eli/reg/2004/261/oj" },
  euNew: { name: "Regulation (EU) 2026/2202", url: "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ%3AL_202602202" },
  uk: { name: "UK261, Civil Aviation Authority guide", url: "https://www.caa.co.uk/air-passengers/travel-problems-and-rights/delays-and-cancellations/delays/" },
  il: { name: "Israel's Aviation Services Law 2012, Kol Zchut guide", url: "https://www.kolzchut.org.il/he/פיצוי_במקרה_של_טיסה_שהמריאה_באיחור" },
};

// Flights from this day fall under the amended EU rules.
export const EU_REFORM_DATE = "2027-10-23";

// EU, plus Iceland, Norway and Switzerland, plus the French regions the EU rules cover.
const EU = new Set(("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE "
  + "IS NO CH GP MQ GF RE YT MF").split(" "));
const EU_MEMBERS_ONLY_OUT = new Set(["IS", "NO", "CH"]);
// Listed under Cyprus, but outside the area where EU law is applied.
const OUTSIDE = new Set(["ECN"]);

export const REASONS = {
  unknown: "The airline gave no reason",
  technical: "Technical fault",
  crew: "Crew shortage or sickness",
  late_aircraft: "Aircraft arrived late from another flight",
  airline_strike: "Strike by the airline's own staff",
  other_strike: "Strike by airport or air traffic staff",
  weather: "Bad weather",
  airspace: "Airspace closure, security or air traffic limits",
};
const OUTSIDE_CONTROL = new Set(["other_strike", "weather", "airspace"]);

// OurAirports names the town the runway is in. These are the cities passengers know the airport by.
const KNOWN_AS = {
  ACE: "Lanzarote", ADB: "Izmir", ATH: "Athens", BGY: "Milan Bergamo", BRU: "Brussels", BSL: "Basel / Mulhouse", BVA: "Paris Beauvais",
  CFU: "Corfu", CGN: "Cologne", CHQ: "Chania", COV: "Adana", ECN: "Ercan", EFL: "Kefalonia", EMA: "East Midlands", EVE: "Harstad / Narvik",
  FKB: "Karlsruhe / Baden-Baden", FLR: "Florence", FMO: "Münster", FUE: "Fuerteventura", GOA: "Genoa", GRZ: "Graz", HHN: "Frankfurt Hahn",
  KRK: "Kraków", KSF: "Kassel", LEJ: "Leipzig", LIL: "Lille", LIN: "Milan", LJU: "Ljubljana", LTN: "London", LYS: "Lyon", MAH: "Menorca",
  MLA: "Malta", MRS: "Marseille", MXP: "Milan", NAP: "Naples", NOC: "Knock", NYO: "Stockholm Skavsta", OSR: "Ostrava", OTP: "Bucharest",
  OVD: "Asturias", PAD: "Paderborn", PIK: "Glasgow Prestwick", RMU: "Murcia", SAW: "Istanbul", STN: "London", TRN: "Turin", TRS: "Trieste",
  VCE: "Venice", VRN: "Verona", VST: "Stockholm Västerås", WMI: "Warsaw Modlin", ZAG: "Zagreb",
};
const tidyCity = (code, city) => KNOWN_AS[code] || city.replace(/\s*\(.*\)$/, "").replace(/,.*$/, "");

const byCode = new Map(AIRPORTS.map(([code, name, town, country, lat, lon, large]) =>
  [code, { code, name, city: tidyCity(code, town), town, country, lat, lon, large: Boolean(large) }]));

export function airport(code) {
  return byCode.get(String(code || "").trim().toUpperCase()) || null;
}

const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Find airports by code, city or name. Large airports and exact matches come first. */
export function findAirports(query, limit = 8) {
  const q = plain(String(query || "").trim());
  if (q.length < 2) return [];
  const scored = [];
  for (const a of byCode.values()) {
    const city = plain(a.city), name = plain(a.name);
    let s = 0;
    if (a.code.toLowerCase() === q) s = 100;
    else if (city === q) s = 60;
    else if (city.startsWith(q)) s = 40;
    else if (name.includes(q)) s = 25;
    else if (city.includes(q) || plain(a.town).includes(q)) s = 20;
    if (s) scored.push([s + (a.large ? 10 : 0), a]);
  }
  scored.sort((x, y) => y[0] - x[0] || (x[1].code < y[1].code ? -1 : 1));
  return scored.slice(0, limit).map(([, a]) => ({ code: a.code, name: a.name, city: a.city, country: a.country }));
}

/** Great-circle distance in whole kilometres, the method the EU and UK rules name. */
export function distanceKm(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}

const inEu = (a) => EU.has(a.country) && !OUTSIDE.has(a.code);
const refuse = (field, reason) => ({ ok: false, field, reason });
const money = (currency, amount) => ({ GBP: "£", EUR: "€", ILS: "₪" }[currency] + amount.toLocaleString("en-US"));
const hours = (h) => (h === 1 ? "1 hour" : `${h} hours`);
const isNumber = (v) => typeof v === "number" && Number.isFinite(v);

/** Check the input. Returns {ok: true, trip} or {ok: false, field, reason}. */
export function readTrip(input) {
  const from = airport(input.from), to = airport(input.to);
  if (!from) return refuse("from", "Choose the airport you first left from.");
  if (!to) return refuse("to", "Choose your final destination.");
  if (from.code === to.code) return refuse("to", "The two airports are the same.");
  if (!["eu", "uk", "other"].includes(input.airline)) return refuse("airline", "Choose where the airline that flew the plane is based.");
  const day = String(input.date || "");
  const parsed = new Date(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) return refuse("date", "Enter the date of the flight.");
  if (!["delay", "cancelled", "denied"].includes(input.event)) return refuse("event", "Choose what happened.");
  const range = (field, low, high) => input[field] == null || (isNumber(input[field]) && input[field] >= low && input[field] <= high);
  if (!range("arrivalDelayHours", 0, 240)) return refuse("arrivalDelayHours", "Enter the arrival delay in hours, from 0 to 240.");
  if (!range("departureDelayHours", 0, 240)) return refuse("departureDelayHours", "Enter the departure delay in hours, from 0 to 240.");
  if (!range("noticeDays", 0, 365)) return refuse("noticeDays", "Enter the days of notice, from 0 to 365.");
  if (!range("newDepartureEarlierHours", 0, 240)) return refuse("newDepartureEarlierHours", "Enter how much earlier the new flight left, from 0 to 240 hours.");
  if (input.event === "delay" && input.arrivalDelayHours == null && input.departureDelayHours == null) return refuse("arrivalDelayHours", "Enter how late you arrived.");
  if (input.event === "cancelled" && input.noticeDays == null) return refuse("noticeDays", "Enter how many days before the flight you were told.");
  const reason = input.reason || "unknown";
  if (!Object.hasOwn(REASONS, reason)) return refuse("reason", "Choose a reason from the list.");
  const rerouted = input.event !== "delay" && input.arrivalDelayHours != null;
  return { ok: true, trip: { ...input, date: day, reason, from, to, km: distanceKm(from, to), rerouted, earlier: input.newDepartureEarlierHours ?? 0 } };
}

/** A cancellation pays nothing with 14 days' notice, or when the new flight was close enough. */
function noticeExcuse(t) {
  if (t.noticeDays >= 14) return "You were told at least 14 days before the flight.";
  if (!t.rerouted) return null;
  const [early, late] = t.noticeDays >= 7 ? [2, 4] : [1, 2];
  if (t.earlier <= early && t.arrivalDelayHours < late) {
    return `The new flight left no more than ${hours(early)} earlier and arrived less than ${hours(late)} later than planned.`;
  }
  return null;
}

/** Whether the reason given is likely to free the airline from paying. */
function defence(t, regime) {
  if (OUTSIDE_CONTROL.has(t.reason)) return { risk: "high", text: "This reason is often outside the airline's control. If the airline proves that, and that it took all reasonable measures, it doesn't have to pay." };
  if (regime === "il" && t.reason === "airline_strike") return { risk: "high", text: "Under Israeli law, a protected strike frees the airline from paying." };
  if (t.reason === "unknown") return { risk: "open", text: "Ask the airline for the reason in writing. It has to prove any exception." };
  return { risk: "low", text: "This reason is normally the airline's responsibility, so it should not be a reason to refuse." };
}

function european(t, regime) {
  const uk = regime === "uk", currency = uk ? "GBP" : "EUR";
  const intra = !uk && inEu(t.from) && inEu(t.to) && !EU_MEMBERS_ONLY_OUT.has(t.from.country) && !EU_MEMBERS_ONLY_OUT.has(t.to.country);
  const band = t.km <= 1500 ? 0 : t.km <= 3500 || intra ? 1 : 2;
  const full = (uk ? [220, 350, 520] : [250, 400, 600])[band];
  const within = [2, 3, 4][band];
  const none = (why) => ({ currency, amount: 0, why });
  if (t.event === "delay") {
    if (t.arrivalDelayHours == null) return { currency, amount: null, why: "These rules count the delay when you arrive. Add how late you arrived." };
    // Today 3 hours is enough. The amended EU text says "exceeding" 3 hours.
    const strict = !uk && t.date >= EU_REFORM_DATE;
    if (t.arrivalDelayHours < 3 || (strict && t.arrivalDelayHours === 3)) return none(strict ? "You didn't arrive more than 3 hours late." : "You arrived less than 3 hours late.");
    if (band === 2 && t.arrivalDelayHours < 4) return { currency, amount: full / 2, why: `A ${t.km.toLocaleString("en-US")} km trip that arrives 3 to 4 hours late can be paid at half of ${money(currency, full)}.` };
    return { currency, amount: full, why: `You arrived ${hours(t.arrivalDelayHours)} late on a ${t.km.toLocaleString("en-US")} km trip.` };
  }
  if (t.event === "cancelled") {
    const excuse = noticeExcuse(t);
    if (excuse) return none(excuse);
  }
  const act = t.event === "cancelled" ? "Your flight was cancelled at short notice" : "You were refused boarding";
  // From October 23, 2027, only the top EU amount can be cut.
  const canCut = regime === "uk" || t.date < EU_REFORM_DATE || band === 2;
  if (t.rerouted && t.arrivalDelayHours <= within && canCut) return { currency, amount: full / 2, why: `${act}, but the new flight arrived within ${hours(within)} of the original time, so the airline can halve ${money(currency, full)}.` };
  return { currency, amount: full, why: `${act} on a ${t.km.toLocaleString("en-US")} km trip.` };
}

function israeli(t) {
  const currency = "ILS", band = t.km <= 2000 ? 0 : t.km <= 4500 ? 1 : 2, full = [1530, 2450, 3670][band];
  const none = (why) => ({ currency, amount: 0, why });
  const act = { delay: "A departure at least 8 hours late counts as a cancellation", cancelled: "Your flight was cancelled at short notice", denied: "You were refused boarding" }[t.event];
  if (t.event === "delay") {
    if (t.departureDelayHours == null) return { currency, amount: null, why: "Israeli law counts the delay when you leave. Add how late the flight took off." };
    if (t.departureDelayHours < 8) return none("The flight left less than 8 hours late.");
    return { currency, amount: full, why: `${act} on a ${t.km.toLocaleString("en-US")} km trip.` };
  }
  if (t.event === "cancelled") {
    const excuse = noticeExcuse(t);
    if (excuse) return none(excuse);
  }
  const within = (t.event === "denied" ? [4, 5, 6] : [2, 3, 4])[band];
  if (t.rerouted && t.arrivalDelayHours <= within) return { currency, amount: full / 2, why: `${act}, but the new flight arrived within ${hours(within)} of the original time, so ${money(currency, full)} is halved.` };
  return { currency, amount: full, why: `${act} on a ${t.km.toLocaleString("en-US")} km trip.` };
}

const TITLES = { eu: "EU rules", uk: "UK rules", il: "Israeli law" };

function covered(t) {
  const from = { eu: inEu(t.from), uk: t.from.country === "GB", il: t.from.country === "IL" };
  const to = { eu: inEu(t.to), uk: t.to.country === "GB", il: t.to.country === "IL" };
  const list = [];
  if (from.eu) list.push(["eu", "You left from an airport the EU rules cover."]);
  else if (to.eu && t.airline === "eu") list.push(["eu", "You flew into the EU area with an airline based there."]);
  if (from.uk) list.push(["uk", "You left from the UK."]);
  else if (to.uk && t.airline !== "other") list.push(["uk", "You flew into the UK with a UK or EU airline."]);
  else if (to.eu && t.airline === "uk") list.push(["uk", "You flew into the EU area with a UK airline."]);
  if (from.il !== to.il) list.push(["il", "Your trip started or ended in Israel."]);
  return list;
}

function claimBy(regime, t) {
  if (regime === "il") return "You have 4 years to claim. The airline must pay within 45 days of your written request.";
  if (regime === "uk") return "You can go to court for up to 6 years, or 5 in Scotland. If the airline hasn't settled it after 8 weeks, take it to the airline's dispute service or the CAA.";
  if (t.date >= EU_REFORM_DATE) return "For flights from October 23, 2027, you must ask within 9 months. The airline has 30 days to pay or explain.";
  return "The time limit depends on the country, and in some it's only 1 year, so ask soon.";
}

/**
 * Work out what a passenger is owed under each set of rules that covers the trip.
 * Returns {ok: false, field, reason} for bad input.
 */
export function checkRights(input) {
  const read = readTrip(input);
  if (!read.ok) return read;
  const t = read.trip;
  const results = covered(t).map(([regime, because]) => {
    const r = regime === "il" ? israeli(t) : european(t, regime);
    const d = r.amount ? defence(t, regime) : null;
    return {
      regime, title: TITLES[regime], because,
      amount: r.amount, currency: r.currency, amountText: r.amount == null ? "More details needed" : money(r.currency, r.amount),
      why: r.why, airlineDefence: d, claimBy: r.amount ? claimBy(regime, t) : null,
      source: regime === "eu" && t.date >= EU_REFORM_DATE ? SOURCES.euNew : SOURCES[regime],
    };
  });
  const notes = [];
  if (results.filter((r) => r.amount).length > 1) notes.push("More than one set of rules applies. You can't be paid twice for the same disruption, so choose one to claim under.");
  if (t.from.country === "IL" && t.to.country === "IL") notes.push("Flights inside Israel have their own rules and amounts, which this site doesn't cover.");
  else if (!results.length) notes.push("None of the three sets of rules on this site covers this trip. Other countries' laws, or your insurance, still might.");
  if (results.some((r) => r.regime === "il")) notes.push("Israel's transport minister can suspend cash payments in an emergency, for set dates. Check that your flight date isn't one of them.");
  if (results.length) notes.push("Food, a hotel if you had to stay overnight, and a refund or new flight are separate rights. They can apply even when no cash is owed.");
  return {
    ok: true,
    trip: { from: t.from.code, fromCity: t.from.city, to: t.to.code, toCity: t.to.city, km: t.km, date: t.date, event: t.event, reason: REASONS[t.reason] },
    results, notes, perPassenger: true,
  };
}

/** Write the claim letter. The passenger's own details stay as blanks for the page to fill. */
export function claimLetter(input, regime, person = {}) {
  const check = checkRights(input);
  if (!check.ok) return check;
  const r = check.results.find((x) => x.regime === regime);
  if (!r) return refuse("regime", `${TITLES[regime] || "These rules"} doesn't cover this trip.`);
  if (!r.amount) return refuse("regime", `There's nothing to claim under ${TITLES[regime]}: ${r.why}`);
  const what = { delay: "was delayed", cancelled: "was cancelled", denied: "left without me, because I was refused boarding against my will" }[input.event];
  const law = { eu: r.source.name, uk: "Regulation (EC) No 261/2004 as it applies in the UK (UK261)", il: "Israel's Aviation Services Law (Compensation and Assistance for Flight Cancellation or Change of Conditions), 5772-2012" }[regime];
  const blank = (value, label) => (String(value || "").trim() || `[${label}]`);
  const people = Number.isInteger(person.passengers) && person.passengers > 0 ? person.passengers : 1;
  const total = money(r.currency, r.amount * people);
  const day = new Date(`${check.trip.date}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  const text = `Subject: Compensation claim, flight ${blank(person.flight, "flight number")} on ${day}

Dear customer relations team,

My flight ${blank(person.flight, "flight number")} from ${check.trip.fromCity} (${check.trip.from}) to ${check.trip.toCity} (${check.trip.to}) on ${day} ${what}. My booking reference is ${blank(person.booking, "booking reference")}.

I am claiming ${r.amountText} per passenger under ${law}${people > 1 ? `, a total of ${total} for ${people} passengers` : ""}. ${r.why.replace(/^You /, "I ")}

Please pay by bank transfer${regime === "il" ? " within 45 days of this request, as the law requires" : ""}. If you believe an exception applies, please tell me the exact cause and send evidence that you took all reasonable measures to avoid it.

Regards,
${blank(person.name, "your name")}`;
  return { ok: true, regime, title: TITLES[regime], amountText: r.amountText, text };
}
