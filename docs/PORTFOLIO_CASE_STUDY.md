# Case study: Betwise AI

Personal product project. [Live](https://betwise-ai.meghlabs.workers.dev) since 23 December 2026, not yet announced. There are no users or results to report, and the last section says how that will change.

## The question

Can a product decision tool be useful, honest about doubt, and free to run?

## Constraints

- Total budget of $0. No card, trial or paid API.
- Useful with AI turned off.
- No invented data, customers or accuracy claims.

## Three product decisions

**1. Say "not enough evidence".** A weighted score always produces a winner, which invites false confidence. Betwise shows the ranking but holds back the recommendation until there is evidence and the scores are reviewed. *Cost:* the first result feels less impressive. *Why:* the user has to defend it in a meeting.

**2. Keep AI away from the numbers.** Formulas calculate, AI explains. *Cost:* less magic. *Why:* a number that changes between runs cannot be defended, and the product keeps working when the free quota ends.

**3. Close the loop.** Approving freezes the forecast. The Impact Tracker compares it with the result, and the journal finds habits. *Cost:* the value comes weeks later. *Why:* this is what a spreadsheet and a chatbot do not do.

## What the budget did to the design

Free cloud AI allows roughly 170 short analyses a day for the whole site, by estimate. So most work moved to the device, the server books the cost of each AI call before it runs, and every AI feature has a version that uses rules.

## What testing found

- Walking the whole journey in a real browser showed themes named "Slack and are". An edit had broken the filter for filler words, and the unit tests did not notice. There is now a test for it.
- One runtime file was 26.9 MB. Cloudflare allows 25 MiB, so the deploy would have failed. The app now uses a smaller build.
- A strict security policy blocked a hidden `eval` in a validation library. Lighthouse showed it.

## Measured, on a local build

| | |
| --- | --- |
| Unit and server tests | 166 pass |
| Browser tests | 31 pass, including the 20-step journey |
| WCAG 2.2 A and AA, automated | No violations on 47 pages, light and dark |
| Lighthouse, home page, phone | Performance 92, accessibility 100, best practices 100, SEO 100 |

Local results are faster than a real network. Lighthouse has not been run on the live address yet.

On the live site, the built-in AI checks passed 46 of 50 in one run of ten cases. That is enough to find faults, not to claim a quality level.

## Next

Watch five people use it on a real decision. The measure is weekly decisions completed and shared. The bet is wrong if people compare but never approve. See [PRODUCT_STRATEGY.md](PRODUCT_STRATEGY.md#what-would-prove-this-wrong).
