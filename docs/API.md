# API

Same origin only. There are no CORS headers. Every write except `/api/events` needs the header `x-betwise: 1`. Errors are `{ "code", "message" }`, and the message is safe to show.

| Method and path | Who | Does |
| --- | --- | --- |
| `GET /api/status` | Anyone | Is cloud AI on, quota left, which features are set up |
| `POST /api/ai` | Anyone, limited | `{task, ask, data, roles, stream}`. Returns `{data, tokens}`, or a text stream |
| `POST /api/events` | Anyone | `{name}` from a fixed list. Adds one to a daily total |
| `GET /api/me` | Anyone | Current user and configured providers |
| `GET /api/auth/:provider` and `/callback` | Anyone | OAuth sign-in with state and PKCE |
| `POST /api/auth/logout` | Signed in | Ends the session |
| `DELETE /api/account` | Signed in | Deletes profile, sessions, backups, links and reviews |
| `GET`, `PUT /api/backups` | Signed in | List, or add and replace |
| `GET`, `DELETE /api/backups/:id` | Owner | Read or delete one |
| `POST /api/shares` | Signed in | `{title, body, days}`. Returns the link key once |
| `DELETE /api/shares/:id` | Owner | Revokes |
| `GET /api/shares/view/:token` | Anyone with the link | The report and its reviews |
| `POST /api/shares/view/:token/review` | Signed in, with the link | `{vote, note}`. One a person |
| `GET /api/admin/stats` | Admin | Totals for the founder dashboard |
| `POST /api/admin/ai` | Admin | `{enabled}`. Cloud AI switch |

**AI tasks:** `decision`, `board`, `boardAgent`, `boardSummary`, `classify`, `ask`, `document`, `rewrite`. Data is limited to 12,000 characters.

| Status | Codes |
| --- | --- |
| 400, 413 | `invalid` |
| 401, 403 | `signed-out`, `forbidden` |
| 404, 409 | `not-found`, `full` |
| 429 | `quota` (wait until midnight UTC), `rate` (wait a minute) |
| 502, 503, 504 | `invalid` output, `unavailable`, `timeout` |
