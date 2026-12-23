# Product requirements

## Problem

Product managers choose between options with evidence in one place, numbers in another and reasoning in people's heads. The choice is rarely written down with its forecast, so nobody learns whether it was right. This is a hypothesis from the founder's brief. [CUSTOMER_DISCOVERY.md](CUSTOMER_DISCOVERY.md) is the plan to test it.

## For whom

First: product managers at software companies of about 10 to 200 people, who present a prioritization choice at least once a month. Later: founders, growth leads, and analysts who build the case.

## Jobs

1. When I have several options and one team, help me pick one I can defend.
2. When I present, help me answer "what if you are wrong?"
3. When it ships, help me see whether my forecast was any good.

## Must hold true

| # | Requirement | Checked by |
| --- | --- | --- |
| 1 | A visitor gets a comparison from one sentence, without an account | Browser journey, steps 1 to 3 |
| 2 | Every recommendation shows evidence, assumptions, trade-offs, risks, gaps and next steps | Evaluation set |
| 3 | No evidence means no confident verdict | Evaluation set |
| 4 | Numbers come from formulas, and text shows where it came from | Unit tests, labels in the app |
| 5 | All core work continues with AI off or used up | Browser failure tests |
| 6 | Work survives a refresh, and can be exported, restored and deleted | Browser tests |
| 7 | Approving freezes the forecast, and results are compared with it | Journey, steps 12 to 18 |
| 8 | Nothing is sent to AI without consent | Browser tests |
| 9 | Sample data never mixes with real work | Browser tests |
| 10 | Total running cost is $0 | [Zero-cost architecture](ZERO_COST_ARCHITECTURE.md) |
| 11 | WCAG 2.2 AA | Automated checks on 47 pages. Manual screen reader test still needed |

## Not in this version

Live team workspaces, automatic competitor monitoring, two-way sync with other tools, mobile apps, and anything paid.
