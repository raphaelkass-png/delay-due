# Delay Due

Delay Due works out the cash an airline owes you for a delayed flight, a cancelled flight or refused boarding, under EU, UK and Israeli rules. It then writes the claim letter. It runs in the browser, with nothing to sign up for.

- **On the page:** a form that works with no AI at all.
- **In the assistant:** describe the flight in your own words. The agent asks for what's missing, fills in the page and prepares the letter.
- **From other sites:** any agentic site can call `delay_due`. The bridge shares two read-only actions, `find_airport` and `check_flight_rights`, with every origin.

## For developers

The same calculator is a paid JSON API with a free plan: [flight compensation API, with a worked example](https://raphaelkass-png.github.io/delay-due/api/). By the same maker: an [EU public tenders API](https://raphaelkass-png.github.io/delay-due/api/eu-tenders.html).

## Design

- The AI model never sets an amount. `js/rules.js` does, and each answer carries its legal source.
- The form, the assistant and other sites' agents all use the same function, so they can't disagree.
- Names and booking references stay in the page. No action returns them, and a test checks that they never reach the model.
- The site sends nothing to airlines. The passenger sends the letter.

## Run it

Serve the folder with any static server that sends `Access-Control-Allow-Origin: *`, then open `index.html`. The assistant uses the visitor's own AI provider key, which stays in their browser.

    node --test "tests/*.test.mjs"

`delay_due.hocon` is the source of the agent network. The `build_network.mjs` script in [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) turns it into `delay_due.network.json`.

## Limits

This is information, not legal advice. The rules were checked on December 28, 2026, and include the EU reform that applies from October 23, 2027. Connecting flights are measured from the first airport to the last. The site can't look up a flight's real delay or cause.

## Credits

The code was written with Claude, an AI model by Anthropic. `runtime/` and the test stand-ins come from agentic-web. Airport data is from [OurAirports](https://ourairports.com/data/), public domain. License: Apache 2.0.
