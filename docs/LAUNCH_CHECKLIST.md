# Launch checklist

## Before anyone sees it

- [x] Deployed
- [ ] Every live check in [DEPLOYMENT.md](DEPLOYMENT.md#6-check-the-live-site) passes
- [ ] [Security checklist](SECURITY.md#checklist-before-launch) done
- [x] `VITE_SITE_URL` set
- [ ] `VITE_CONTACT_EMAIL` and `VITE_REPO_URL` set
- [ ] Privacy policy and terms reviewed, then the draft notice removed in `src/site/pages.tsx`
- [x] Model checks run with real AI, and failures read
- [ ] Tried in Safari, Firefox and on a real iPhone and Android phone
- [ ] Main path tried with a screen reader and with the keyboard only
- [ ] Lighthouse run on the live address

## Five people first

- [ ] Five sessions from [CUSTOMER_DISCOVERY.md](CUSTOMER_DISCOVERY.md)
- [ ] The worst confusion fixed

## Launch day

- [ ] Copy from [LAUNCH_COPY.md](LAUNCH_COPY.md), changed to match what is true that day
- [ ] Founder dashboard open. Consider a lower `AI_PERSON_NEURONS` for the day
- [ ] A saved plan: if the quota runs out, the app says so by itself. Do not upgrade

## The week after

- [ ] Read the funnel, and fix the largest drop
- [ ] Reply to every message
- [ ] Write down what you expected from launch and what happened. Use Betwise for it
