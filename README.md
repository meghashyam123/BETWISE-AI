# Betwise AI

**Make better product decisions before you build.**

Betwise helps a product manager compare alternatives, test the reasoning, plan the work and check later whether the forecast was right. It runs in the browser. No account, no card, and no AI is needed for the core work.

**Live at [betwise-ai.meghlabs.workers.dev](https://betwise-ai.meghlabs.workers.dev)**

[Try a sample company](https://betwise-ai.meghlabs.workers.dev/app/start) · [20 free tools](https://betwise-ai.meghlabs.workers.dev/tools) · [What is tested and what is not](IMPLEMENTATION_STATUS.md)

[![A decision report for a fictional sample company](docs/screenshot.jpg)](https://betwise-ai.meghlabs.workers.dev)

It is built to stay within Cloudflare's free plan. Cloud AI and optional GitHub sign-in are on. Sign-in adds online backups and share links.

## What it does

| Step | Where |
| --- | --- |
| Group customer comments into themes and opportunities | Customer Discovery, Opportunity Hub, Personas, Competitor Radar |
| Compare options on 18 criteria, with limits, evidence and flip points | Decision Lab |
| Hear ten simulated viewpoints | AI Boardroom |
| Test the money and the uncertainty | Strategy Simulator, Prioritization, Business Case Builder |
| Plan the work | PRD Studio, Roadmap, Experiments, Launch Planner |
| Compare forecast with result | Impact Tracker, Product Analytics, Decision Journal |
| Ask questions with sources | Ask Betwise |

There is also a public site with 20 free tools, a playground and a help center.

## Run it

Needs Node 22 or later.

```bash
npm install
npm run dev            # http://localhost:5173, without the server
```

With the server and a local database, and no Cloudflare account:

```bash
npm run build
npx wrangler d1 migrations apply DB --local -c wrangler.local.jsonc
npx wrangler dev -c wrangler.local.jsonc
```

Cloud AI is off in local runs, because the AI binding always calls the real service.

## Deploy it

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) covers your own copy on a free Cloudflare account, and how to update the live site. Pushing to GitHub does not deploy by itself.

## Check it

```bash
npm run check          # lint, types, unit tests, build
npx playwright install chromium
npm run test:e2e       # browser tests against the built app and the local Worker
```

## Documents

- Product: [requirements](docs/PRODUCT_REQUIREMENTS.md), [strategy](docs/PRODUCT_STRATEGY.md), [roadmap](docs/ROADMAP.md), [customer discovery](docs/CUSTOMER_DISCOVERY.md), [case study](docs/PORTFOLIO_CASE_STUDY.md)
- Technical: [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [API](docs/API.md), [AI evaluations](docs/AI_EVALUATIONS.md), [security](docs/SECURITY.md)
- Running it: [zero-cost architecture](docs/ZERO_COST_ARCHITECTURE.md), [deployment](docs/DEPLOYMENT.md), [admin guide](docs/ADMIN_GUIDE.md), [analytics](docs/ANALYTICS.md)
- Launch: [demo guide](docs/DEMO_GUIDE.md), [checklist](docs/LAUNCH_CHECKLIST.md), [launch copy](docs/LAUNCH_COPY.md)

## Rename it

Every brand string is in `src/config.ts`. The icon is `public/favicon.svg`.

MIT licensed.
