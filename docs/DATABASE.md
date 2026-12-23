# Data

There are two stores. Work lives in the browser. The server keeps only what it must.

## In the browser

IndexedDB through Dexie, in `src/db`. All 33 workspace tables have `id`, `wsId`, `createdAt` and `updatedAt`. Two more tables hold the workspaces and saved AI answers.

```mermaid
erDiagram
  WORKSPACE ||--o{ PROJECT : has
  WORKSPACE ||--o{ FEEDBACK : has
  WORKSPACE ||--o{ DECISION : has
  FEEDBACK }o--|| THEME : "grouped in"
  THEME ||--o{ OPPORTUNITY : becomes
  PROJECT ||--o{ DECISION : groups
  OPPORTUNITY ||--o{ DECISION : "leads to"
  DECISION ||--o{ EVIDENCE : "is backed by"
  FEEDBACK ||--o{ EVIDENCE : "is quoted in"
  DECISION ||--o{ DECISION_VERSION : keeps
  DECISION ||--o{ ASSESSMENT : "is reviewed in"
  DECISION ||--o{ SIMULATION : "is tested in"
  DECISION ||--o{ APPROVAL : "is voted on in"
  DECISION ||--o{ PRD : produces
  PRD ||--o{ PRD_VERSION : keeps
  DECISION ||--o{ ROADMAP_ITEM : schedules
  DECISION ||--o{ EXPERIMENT : tests
  DECISION ||--o{ LAUNCH : ships
  DECISION ||--o| OUTCOME : "is measured by"
  METRIC ||--o{ OBSERVATION : records
  DOCUMENT ||--o{ CHUNK : "is split into"
  COMPETITOR ||--o{ INSIGHT : has
  CONVERSATION ||--o{ MESSAGE : has
```

- **Integrity.** Writes go through helpers in `src/db/index.ts` that set the workspace, times and history. IndexedDB has no foreign keys, so deletes that cascade are written in code, in one transaction.
- **Frozen forecasts.** Approving copies the forecast into the outcome record. Later edits do not change it.
- **Samples.** Sample workspaces have `kind: 'demo'`. They are marked in the app and in exports, and never counted in site statistics.
- **Migrations.** Add a new `this.version(n)` with an upgrade function. Never edit an old one.
- **Backup.** JSON with a format version, checked with Zod on restore. Every record gets a new id, so a restore cannot overwrite existing work. Connection tokens are not included.
- **Limits.** The browser decides how much space there is, and may clear it. The app shows usage and can ask for protected storage.

## On the server

D1, in `migrations/0001_init.sql`. Every query uses bound parameters.

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : has
  USERS ||--o{ BACKUPS : owns
  USERS ||--o{ SHARES : owns
  SHARES ||--o{ REVIEWS : receives
  USERS ||--o{ REVIEWS : writes
```

| Table | Holds | Kept |
| --- | --- | --- |
| `settings` | AI switch, daily salt | The salt is deleted the next active day |
| `ai_days` | Neurons, requests and failures for the site | Kept, no identity |
| `ai_people` | Neurons for each hashed visitor or user | Deleted the next active day |
| `events` | Name, day, count | 400 days |
| `users`, `sessions` | Profile, hash of the session key | Until deletion, or 30 days for sessions |
| `backups` | Copies people upload | Until deleted. 5 a person |
| `shares`, `reviews` | Shared reports, hash of the link key | Until expiry or revocation |

Cleanup runs in the background on the first AI request of a day. Expired sessions and links are refused straight away in any case.

For a server backup, run `npx wrangler d1 export betwise-ai --remote --output backup.sql`. The file holds personal data, so store it safely.
