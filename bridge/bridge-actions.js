// What other sites' agents can ask this site. Both are reads of public rules, so every site may call them.
import { checkFlightRights, findAirport } from "../js/action-defs.js";

export function registerActions(actions) {
  const shared = { availability: "bridge", callerOrigins: ["*"] };
  actions.register(findAirport(shared));
  actions.register(checkFlightRights(shared));
}
