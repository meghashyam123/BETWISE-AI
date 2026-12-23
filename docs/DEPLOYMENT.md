# Deployment

The original site is live at [betwise-ai.meghlabs.workers.dev](https://betwise-ai.meghlabs.workers.dev), with cloud AI, the founder dashboard and GitHub sign-in set up.

**Updating the live site.** Pushing to GitHub does not deploy. In the project folder on the computer that is signed in to Cloudflare, download the latest code, keep your own `wrangler.jsonc`, then run:

```bash
VITE_SITE_URL=https://betwise-ai.meghlabs.workers.dev npm run deploy
```

The rest of this page sets up a new copy. It takes about 15 minutes. You need Node 22 and a free Cloudflare account. **If any step asks for a card or a paid plan, stop.** Nothing here needs one.

## 1. Account

Create an account at [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) and stay on the Workers **Free** plan. Then:

```bash
npm install
npx wrangler login
```

## 2. Database

```bash
npx wrangler d1 create betwise-ai
```

Copy the `database_id` it prints into `wrangler.jsonc`, then create the tables:

```bash
npm run db:migrate
```

To launch without a database, delete the `d1_databases` block. The site works, with cloud AI, sign-in and links off.

## 3. Deploy

Your address will be `https://betwise-ai.<your-subdomain>.workers.dev`. The first deploy prints it. Put it in `.env.local` and deploy again, so canonical links and the sitemap are right:

```bash
npm run deploy
echo 'VITE_SITE_URL=https://betwise-ai.<your-subdomain>.workers.dev' > .env.local
npm run deploy
```

Workers AI needs no key. The `ai` binding in `wrangler.jsonc` connects it.

## 4. Founder dashboard

```bash
openssl rand -base64 32          # keep this somewhere safe
npx wrangler secret put ADMIN_TOKEN
```

Open `/app/founder` and enter it. See [ADMIN_GUIDE.md](ADMIN_GUIDE.md).

## 5. Sign-in (optional)

Needed only for online backups and share links. One provider is enough. Use this callback, with `google`, `github` or `microsoft`:

`https://<your address>/api/auth/<provider>/callback`

| Provider | Where to register |
| --- | --- |
| GitHub, the simplest | Settings, Developer settings, OAuth Apps |
| Google | Google Cloud console, Credentials, OAuth client ID, Web application |
| Microsoft | Entra admin center, App registrations, accounts in any directory and personal |

```bash
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

## 6. Check the live site

Do not call it launched until each of these is true on the live address:

- [ ] `/` loads, and the comparison form gives a result
- [ ] `/app` loads directly, and `/no-such-page` returns 404
- [ ] `/api/status` returns JSON with `"enabled": true`
- [ ] In a decision's Report tab, AI interpretation returns text after you allow it
- [ ] `/app/founder` shows the neurons that request used
- [ ] Turning Cloud AI off there blocks the next request, with a clear message
- [ ] A sample workspace survives a refresh
- [ ] If sign-in is on: sign in, create a link, open it in a private window, revoke it, and see it stop working
- [ ] The Cloudflare dashboard shows the Free plan

## Problems

| What you see | Cause and fix |
| --- | --- |
| Deploy fails on the database id | The placeholder in `wrangler.jsonc` was not replaced |
| "Cloud AI is not available right now" | The tables do not exist. Run `npm run db:migrate` |
| Model error 5028 or 410 | The model was retired. Pick a current one from the [model list](https://developers.cloudflare.com/workers-ai/models/), set `AI_MODEL` in `vars`, and add its price to `RATES` in `worker/budget.ts` |
| "Used up for everyone" early in the day | See the founder dashboard. Lower `AI_PERSON_NEURONS` |
| Sign-in returns to `/sign-in?error=provider` | Wrong secret or callback address. Run `npx wrangler tail` for the reason |
| Old version after a deploy | Accept the "new version" message, or reload twice |

To go back to an earlier version: `npx wrangler rollback`.

## Cloudflare Web Analytics (optional)

It is free and off by default. If you turn it on, add `https://static.cloudflareinsights.com` to `script-src` and `https://cloudflareinsights.com` to `connect-src` in `public/_headers`, and mention it in the privacy policy. Do not send anything from the workspace to it.
