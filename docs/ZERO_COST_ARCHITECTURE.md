# Zero-cost architecture

Budget: exactly $0. Limits below were read from the providers' own pages on 22 and 23 December 2026. They can change, so check them again before launch.

## Services

| Service | Used for | Free limit | At the limit | Source |
| --- | --- | --- | --- | --- |
| Workers static assets | Site and app files | Free and unlimited requests. 20,000 files, 25 MiB each | Not applicable | [Billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) |
| Workers Free | `/api/*` | 100,000 requests a day, 10 ms CPU each | `/api` fails until 00:00 UTC. Pages and local work continue | [Limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Workers AI | Cloud AI | 10,000 neurons a day | Requests fail on the Free plan. They are not billed | [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| D1 Free | Quota counter, accounts, links | 5 million rows read and 100,000 written a day. 5 GB | Queries fail. AI turns itself off | [Pricing](https://developers.cloudflare.com/d1/platform/pricing/) |
| workers.dev address | Hosting address | Included | Not applicable | [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| WebLLM and Transformers.js | Local AI | Runs on the visitor's device | Not applicable | Open-source libraries |
| Hugging Face | Model file downloads | Public files, no account | Download fails with a message | huggingface.co |
| Google, Microsoft or GitHub sign-in | Optional accounts | Standard sign-in needs no paid plan. Confirm in each console | Sign-in stays off | Each provider's console |

**Payment method.** Cloudflare's pages describe the Free plan as $0 but do not say outright whether a card is asked for at signup. If any screen asks for one, stop. Nothing here needs a paid plan.

**Domain.** Use the free `workers.dev` address. A custom domain costs money and is not needed.

## How the app stays inside the limits

- The Worker books the largest possible cost of a call **before** making it. The check and the booking are one database statement, so simultaneous requests cannot go over.
- The daily cap is 8,000 neurons. It cannot be set above 9,500, whatever the configuration says.
- One person gets at most 1,200 neurons a day and 12 requests a minute.
- An unknown model is counted at a high price.
- No database means no counter, so cloud AI stays off.
- `AI_ENABLED=false` or the switch on the founder dashboard stops cloud AI at once.
- There is no code that upgrades a plan, and no payment code.

> The hard guarantee is the account itself: keep it on the **Free** plan. On Workers Paid, usage above the allowance is billed. The app's cap still applies there, but it is a software limit, not a billing limit.

## What 8,000 neurons buys

Estimated from the published price of `@cf/zai-org/glm-4.7-flash` (5,500 neurons per million input tokens and 36,400 per million output). The first real decision report on the live site used 20, so the table is on the cautious side for that request.

| Request | Typical tokens in and out | Neurons | A day |
| --- | --- | --- | --- |
| Decision interpretation | 2,500 and 900 | 47 | about 170 |
| Full Boardroom | 3,000 and 2,800 | 118 | about 67 |
| Ask Betwise | 2,500 and 400 | 28 | about 280 |

So free cloud AI suits tens of active people a day, not thousands. Everyone else still has calculations, rule-based text and local AI.

## Expected use

At 200 visitors a day with about 15 API calls each, the Worker handles 3,000 requests, which is 3% of the limit. D1 writes are near 4,000, or 4%.

## If a free service changes or ends

| Service | Alternative |
| --- | --- |
| Workers AI | Local AI, or calculation only. Both exist today |
| A retired model | Set `AI_MODEL`. The Worker already tries a second model |
| Cloudflare hosting | The build is plain static files. Any static host works, without the API |
| D1 | Runs without it. Accounts, links and cloud AI turn off |
