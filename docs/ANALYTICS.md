# Analytics

**North Star: weekly product decisions completed and shared.** It counts the moment a decision helps someone else, not visits.

## What is collected

The browser sends an event name. The server adds one to that name's total for the day. There is no user, session, device, page address or content, so individual behaviour and retention **cannot** be measured from it. That is on purpose.

Nothing is sent from sample workspaces, when counting is off in Settings, or when the browser sends Do Not Track. The Worker refuses any name that is not on its list.

| Group | Events |
| --- | --- |
| Arrive | `landing_page_viewed`, `playground_started`, `playground_completed`, `tool_used` |
| Start | `first_session_started`, `first_session_activated`, `workspace_created`, `onboarding_completed` |
| Decide | `decision_created`, `decision_analysis_completed`, `boardroom_started`, `boardroom_completed`, `simulation_completed`, `decision_approved` |
| Learn from customers | `feedback_uploaded`, `insight_generated`, `opportunity_created` |
| Deliver | `prd_generated`, `experiment_created`, `report_exported`, `report_shared` |
| Close the loop | `outcome_recorded`, `ai_feedback_submitted` |

## What to watch

| Question | Measure |
| --- | --- |
| Do people get value the first time? | `first_session_activated` over `first_session_started` |
| Does analysis lead to a decision? | `decision_approved` over `decision_created` |
| Is it used with others? | `report_exported` plus `report_shared` over `decision_approved` |
| Do people come back to check? | `outcome_recorded` over `decision_approved`, some weeks later |
| Is AI worth its quota? | Neurons for each approved decision |

These are ratios of totals, not of people. One keen user can move them while numbers are small.

Two dashboards are kept apart. **Usage and Limits** shows a person their own activity, from their browser. **Founder dashboard** shows site totals, to administrators only.
