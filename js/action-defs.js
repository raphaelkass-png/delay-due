// Descriptions shared by the page's actions and the ones other sites' agents can call.
import { REASONS, checkRights, findAirports } from "./rules.js";

const text = (description, maxLength = 60) => ({ type: "string", minLength: 2, maxLength, description });
const hours = (description) => ({ type: "number", minimum: 0, maximum: 240, description });

export const TRIP_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["from", "to", "airline", "date", "event"],
  properties: {
    from: text("3-letter code of the first airport of the booking, from website_find_airport.", 3),
    to: text("3-letter code of the final destination, from website_find_airport.", 3),
    airline: { type: "string", enum: ["eu", "uk", "other"], description: "Where the airline that flew the plane is licensed: eu (EU, Iceland, Norway or Switzerland), uk, or other." },
    date: { type: "string", format: "date", description: "Flight date, YYYY-MM-DD." },
    event: { type: "string", enum: ["delay", "cancelled", "denied"], description: "delay, cancelled, or denied (refused boarding against the passenger's will)." },
    arrivalDelayHours: hours("Hours late at the final destination. For cancelled or denied, the new flight's arrival compared with the original. Leave out if there was no new flight."),
    departureDelayHours: hours("Only for delay: hours late leaving. Israeli law needs it."),
    noticeDays: { type: "integer", minimum: 0, maximum: 365, description: "Only for cancelled: days before the flight that the passenger was told." },
    newDepartureEarlierHours: hours("Only for cancelled: how many hours before the original time the new flight left. 0 if later."),
    reason: { type: "string", enum: Object.keys(REASONS), description: "The reason the airline gave. unknown if none." },
  },
};

export const findAirport = (extra) => ({
  name: "find_airport",
  description: "Find airport codes by city, airport name or code. Call it for each place before checking a trip. If one city has several airports, use the first.",
  effect: "read",
  inputSchema: { type: "object", additionalProperties: false, required: ["query"], properties: { query: text("City, airport or code.") } },
  execute: ({ query }) => ({ airports: findAirports(query, 6) }),
  ...extra,
});

export const checkFlightRights = (extra) => ({
  name: "check_flight_rights",
  description: "Work out the cash owed per passenger under EU, UK and Israeli rules, with the reason, the airline's likely defence, the deadline and the source. Changes nothing on the page. Returns ok false with a reason if a detail is missing.",
  effect: "read",
  inputSchema: TRIP_SCHEMA,
  execute: (args) => checkRights(args),
  ...extra,
});
