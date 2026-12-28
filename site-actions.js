// What the page's own assistant can do. Each action calls the function the page's form uses.
import { App } from "./js/app.js";
import { TRIP_SCHEMA, checkFlightRights, findAirport } from "./js/action-defs.js";

export function registerActions(actions) {
  actions.register({
    name: "get_page_state",
    description: "Read today's date, the trip on the page, its result and whether a letter is shown. Call it when the visitor gives a date without a year or in words, or refers to what is on the page.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getState(),
  });
  actions.register(findAirport());
  actions.register(checkFlightRights());
  actions.register({
    name: "show_trip",
    description: "Fill in the page's form with a trip and show the result there. Same input and result as website_check_flight_rights. Use it for the visitor's own flight once you know the details. It replaces the trip on the page.",
    effect: "write",
    inputSchema: TRIP_SCHEMA,
    execute: (args) => App.page.showTrip(args),
  });
  actions.register({
    name: "show_claim_letter",
    description: "Show a ready claim letter on the page for the trip shown there. Call website_show_trip first. The visitor adds their name and booking details on the page. Sends nothing.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["rules"], properties: { rules: { type: "string", enum: ["eu", "uk", "il"], description: "Which rules to claim under, from the result." } } },
    execute: ({ rules }) => App.page.showLetter(rules),
  });
}
