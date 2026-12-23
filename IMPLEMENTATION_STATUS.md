# Implementation status

Last checked 23 December 2026.

**The app is live at [betwise-ai.meghlabs.workers.dev](https://betwise-ai.meghlabs.workers.dev).** It was deployed and checked on 23 December 2026. Counts below are from a local production build. The live checks have their own section.

| Mark | Meaning |
| --- | --- |
| **Tested** | Implemented, and an automated test covers the main path |
| **Built** | Implemented and opened in a browser, without its own full test |
| **Setup** | Implemented, needs configuration by the site owner |
| **Partial** | Works, with the stated gap |
| **Demo** | Only for demonstration |
| **Pending** | Not built |

## Results

| Check | Result |
| --- | --- |
| Unit, evaluation and server tests | 166 pass |
| Browser tests | 31 pass: 20-step journey, 17 failure and edge cases, 3 phone tests, 10 accessibility runs |
| WCAG 2.2 A and AA, automated | No violations on 47 pages in light and dark |
| ESLint, TypeScript strict, production build | Pass |
| Lighthouse, local, phone settings | Home 92, 100, 100, 100. RICE tool 100, 100, 100, 100. Order: performance, accessibility, best practices, SEO |

## Live checks

- 18 of 19 browser tests pass on the live address, including the 20-step journey, offline use and phone layouts. The other test expects cloud AI to be off, and it is on there.
- The buttons on 42 workspace pages and tabs were pressed, except delete, reset and connection buttons. Repeated buttons were sampled. None crashed.
- All 20 tools react to changed inputs, download in five formats and save to a workspace.
- All 42 pages in the sitemap load, and none of their internal links is broken.
- Feedback imports from Excel, PDF, JSON and text files.
- Every cloud AI feature answered with `@cf/zai-org/glm-4.7-flash`: decision report, quick and advanced boardroom, follow-up question, Ask Betwise, theme summary, PRD draft and rewrite, business case summary, tool rewrite.
- Model quality checks: 46 of 50. Three replies cited evidence that does not exist, which the app removes before showing. One reported low uncertainty for contradictory evidence.
- Two display problems were found, fixed and confirmed on the live site: number formats on public pages depended on the computer that built them, and help icons did not open by touch.
- Unknown pages return 404. Admin and backup routes refuse visitors. Requests from other sites are refused.
- The founder dashboard opens with the owner's token and shows real totals, confirmed by the owner's screenshot.
- GitHub sign-in works with a real account. An online backup was uploaded, restored and deleted, and a share link was created.
- Not checked live: AI kill switch, opening and revoking a share link as a visitor, and reviews on a shared report.

## Features

| Area | Status | Notes |
| --- | --- | --- |
| Public site, 44 pages, SEO, sitemap | Tested | Privacy and terms are drafts for review |
| 20 free tools | Tested | Logic has unit tests. Rewriting with AI needs AI |
| Onboarding, workspaces, autosave | Tested | |
| Backup, restore, delete all | Tested | |
| Decision Lab | Tested | |
| AI Boardroom, by rules | Tested | |
| AI Boardroom, by model | Setup | Quick and advanced reviews work live with real AI |
| Strategy Simulator | Tested | |
| Customer Discovery, CSV | Tested | Excel, JSON and PDF import are built. Their error cases are tested |
| Opportunity Hub | Tested | |
| Prioritization, 8 frameworks | Tested | Formulas by unit test. Dragging opened by hand only |
| PRD Studio | Tested | Jira export is a CSV |
| Roadmap | Built | Creation from a decision is tested |
| Experiments | Tested | Statistics by unit test |
| Impact Tracker, Decision Journal | Tested | |
| Ask Betwise, by search | Built | Quotes the workspace without a model |
| Competitor Radar | Built | Facts are entered by hand. No monitoring |
| Personas, Projects, Product Analytics, Business Case, Launch Planner, Templates | Built | |
| Report export: PDF, Word, PowerPoint, Markdown | Tested | File type is checked. Layout was not checked in every program |
| Search, shortcuts, light and dark | Tested | |
| Offline use | Tested | After the workspace has been opened once |
| Sample companies | Demo | Four fictional companies |

## Cloud and AI

| Area | Status | Notes |
| --- | --- | --- |
| Cloud AI | Tested | Limits, errors and streaming tested with a stand-in model. Works on the live site with real AI. 46 of 50 quality checks pass in one run |
| Quota cap, limits for each person, kill switch | Tested | Includes simultaneous requests |
| Local AI, WebLLM | Partial | Built, consent and unsupported-device path tested. **No model has been run**, because the build machine had no graphics device and could not reach the model host |
| Meaning-based search | Partial | As above |
| AI evaluation set | Tested | 22 rule checks pass. The live model scored 46 of 50 in one run of 10 cases |
| Sign-in: Google, Microsoft, GitHub | Tested | GitHub is on and works live with a real account. Google and Microsoft are tested with a stand-in provider only |
| Online backups, share links, reviews | Tested | Backup upload, restore and delete work live. A link was created live. Opening it as a visitor, revoking it and reviews are only tested on the local server |
| Founder dashboard, anonymous counts | Tested | Server tested. `ADMIN_TOKEN` is set on the live site |
| GitHub and Linear issue creation | Partial | Built. **Not tried against the real services** |
| Jira, Notion, Slack, Google, Microsoft and other sync | Pending | Shown as "Setup required", with a file route |
| Live team workspaces and roles | Pending | Votes, comments and shared reports exist |
| Translations | Pending | Numbers and dates follow the browser's language |

## Not checked

Safari, Firefox, real phones, screen readers, heavy traffic on the live service, and Lighthouse on the live address.

## Next steps

1. Complete the remaining live checks in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
2. Repeat the model checks after any prompt or model change.
3. Watch five people use it. See [docs/CUSTOMER_DISCOVERY.md](docs/CUSTOMER_DISCOVERY.md).

To continue the build: read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), run `npm run check`, then `npm run test:e2e`.
