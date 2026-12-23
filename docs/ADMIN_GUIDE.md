# Founder admin guide

Open `/app/founder` and enter `ADMIN_TOKEN`. The token stays in memory and is gone when you close the tab. You can also sign in with Google or GitHub using an address listed in the `ADMIN_EMAILS` secret.

## Each day, two minutes

1. **Neurons today.** Above 85% means people will soon see "used up".
2. **Failures.** A sudden rise usually means a model was retired. See [DEPLOYMENT.md](DEPLOYMENT.md#problems).

## Each week

1. The funnel, from visit to approved decision. Work on the biggest drop.
2. Decisions approved and shared. This is the North Star.
3. The [model deprecation list](https://developers.cloudflare.com/changelog/product/workers-ai/).

## Stop cloud AI now

Turn off **Cloud AI** on the dashboard. It takes effect on the next request. If the dashboard cannot be reached, set `AI_ENABLED` to `"false"` in `wrangler.jsonc` and deploy.

## Someone asks you to delete their data

- Work in the browser: only they can delete it, in Settings under Data and backup.
- Cloud account: they can delete it in Settings under Cloud account. If they cannot sign in, check who they are, then use the statements in `app.delete('/account')` through `npx wrangler d1 execute`.

You cannot see anyone's workspace, and there is no tool to do so.
