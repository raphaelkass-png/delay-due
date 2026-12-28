// The page. Its form and the assistant call the same methods, so both follow one set of rules.
import { REASONS, airport, checkRights, claimLetter, findAirports } from "./rules.js";

const $ = (id) => document.getElementById(id);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NUMBERS = ["arrivalDelayHours", "departureDelayHours", "noticeDays", "newDepartureEarlierHours"];
const TITLES = { eu: "EU rules", uk: "UK rules", il: "Israeli law" };

class Page {
  constructor() {
    this.input = null;
    this.result = null;
    this.letter = null;
  }

  /** What the page shows, as plain data. The passenger's own details are never included. */
  getState() {
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return {
      today: day,
      weekday: now.toLocaleDateString("en-US", { weekday: "long" }),
      trip: this.input ? { ...this.input } : null,
      result: this.result ? structuredClone(this.result) : null,
      letterShownFor: this.letter,
    };
  }

  /** Check a trip and show it on the page. Refuses bad input without changing anything. */
  showTrip(input) {
    const result = checkRights(input);
    if (!result.ok) return result;
    this.input = { ...input, from: result.trip.from, to: result.trip.to };
    this.result = result;
    this.letter = null;
    this.fillForm();
    this.renderResult();
    return result;
  }

  /** Show the claim letter for one set of rules. */
  showLetter(regime) {
    if (!this.input) return { ok: false, field: "trip", reason: "Check a trip first." };
    const letter = claimLetter(this.input, regime);
    if (!letter.ok) return letter;
    this.letter = regime;
    this.renderLetter();
    return { ok: true, regime, title: letter.title, amountText: letter.amountText, note: "The letter is on the page. The passenger adds their name, flight number and booking reference there. Those details stay on the page." };
  }

  fillForm() {
    for (const field of ["from", "to"]) {
      const a = airport(this.input[field]);
      $(field).value = `${a.city || a.name} (${a.code})`;
    }
    for (const field of ["airline", "date", "event"]) $(field).value = this.input[field];
    $("reason").value = this.input.reason || "unknown";
    for (const field of NUMBERS) $(field).value = this.input[field] ?? "";
    this.showFields();
  }

  /** Show only the questions that matter for what happened. */
  showFields() {
    const event = $("event").value;
    $("row-departureDelayHours").hidden = event !== "delay";
    $("row-noticeDays").hidden = event !== "cancelled";
    $("row-newDepartureEarlierHours").hidden = event !== "cancelled";
    $("label-arrivalDelayHours").textContent = event === "delay" ? "Hours late on arrival" : "Hours late on arrival with the new flight";
  }

  renderResult() {
    const { trip, results, notes } = this.result;
    $("route").textContent = `${trip.fromCity} to ${trip.toCity}, ${trip.km.toLocaleString("en-US")} km`;
    $("board").replaceChildren(...(results.length ? results.map((r) => this.panel(r)) : [make("p", "none", "Not covered by the EU, UK or Israeli rules")]));
    $("notes").replaceChildren(...notes.map((n) => make("li", "", n)));
    $("result").hidden = false;
    $("letter-box").hidden = true;
  }

  panel(r) {
    const card = make("article", r.amount ? "owed" : "zero");
    card.append(make("h3", "", r.title), make("p", "sum", r.amountText));
    if (r.amount) card.append(make("p", "per", "per passenger"));
    card.append(make("p", "", r.why), make("p", "soft", r.because));
    if (r.airlineDefence) card.append(make("p", `risk ${r.airlineDefence.risk}`, r.airlineDefence.text));
    if (r.claimBy) card.append(make("p", "", r.claimBy));
    if (r.amount) {
      const b = make("button", "", "Write my claim letter");
      b.type = "button";
      b.addEventListener("click", () => { this.showLetter(r.regime); $("letter-heading").focus(); });
      card.append(b);
    }
    const link = make("a", "", `Source: ${r.source.name}`);
    link.href = r.source.url;
    card.append(link);
    return card;
  }

  renderLetter() {
    const person = { name: $("name").value, flight: $("flight").value, booking: $("booking").value, passengers: Number($("passengers").value) || 1 };
    $("letter-heading").textContent = `Claim letter under ${TITLES[this.letter]}`;
    $("letter").textContent = claimLetter(this.input, this.letter, person).text;
    $("letter-box").hidden = false;
  }

  /** Read the form. An airport can be typed as a code, a city, or "City (CODE)". */
  readForm() {
    const code = (id) => {
      const text = $(id).value.trim(), tagged = text.match(/\(([A-Z]{3})\)$/);
      return tagged ? tagged[1] : findAirports(text, 1)[0]?.code || "";
    };
    const event = $("event").value, input = { from: code("from"), to: code("to"), airline: $("airline").value, date: $("date").value, event, reason: $("reason").value };
    for (const field of NUMBERS) {
      const row = $(`row-${field}`);
      if (!row.hidden && $(field).value !== "") input[field] = Number($(field).value);
    }
    return input;
  }

  start() {
    $("network-url").textContent = new URL("delay_due", document.baseURI).href;
    $("reason").replaceChildren(...Object.entries(REASONS).map(([value, text]) => { const o = make("option", "", text); o.value = value; return o; }));
    this.showFields();
    $("event").addEventListener("change", () => this.showFields());
    for (const id of ["from", "to"]) {
      $(id).addEventListener("input", () => {
        $("airports").replaceChildren(...findAirports($(id).value, 8).map((a) => { const o = make("option"); o.value = `${a.city || a.name} (${a.code})`; return o; }));
      });
    }
    $("trip-form").addEventListener("submit", (e) => {
      e.preventDefault();
      $("form-error").textContent = "";
      const out = this.showTrip(this.readForm());
      if (!out.ok) { $("form-error").textContent = out.reason; $(out.field)?.focus(); return; }
      $("result-heading").focus();
    });
    for (const id of ["name", "flight", "booking", "passengers"]) $(id).addEventListener("input", () => { if (this.letter) this.renderLetter(); });
    $("copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("letter").textContent); $("copy").textContent = "Copied"; } catch { $("copy").textContent = "Select the text to copy it"; }
      setTimeout(() => { $("copy").textContent = "Copy letter"; }, 2500);
    });
  }
}

export class App {
  static page = new Page();
}
App.page.start();
