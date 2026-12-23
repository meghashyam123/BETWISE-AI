# Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages] --> E[Calculation engines]
    UI --> D[(IndexedDB)]
    UI --> L[Optional local model]
    SW[Offline copy] --- UI
  end
  UI -- "static files" --> A[Cloudflare static assets]
  UI -- "/api only" --> W[Worker]
  W --> Q[(D1: quota, accounts, links)]
  W --> AI[Workers AI]
```

## Three decisions that shape the rest

1. **The browser is the main computer.** Scoring, simulation, text grouping and exports run on the device. Another user costs almost nothing, and private work stays private.
2. **AI explains, formulas decide.** No number on screen comes from a model. Without AI, the same pages use rule-based text.
3. **Static files do not depend on the Worker.** Only `/api/*` runs code. If the Worker is over its limit, the site and the workspace still load.

## Layers

| Folder | Holds | Rule |
| --- | --- | --- |
| `src/engine` | Decision scoring, finance, simulation, statistics, text analysis | Pure functions. No React, storage or network |
| `src/lib` | Reports, assistant retrieval, files, outcomes | Combines engines and data |
| `src/db` | Tables, backups, sample companies | Every row carries a workspace id |
| `src/ai` | Chooses cloud, local or none | One entry point: `runAi` |
| `src/app`, `src/site`, `src/tools` | Workspace, public site, 20 tools | Pages reuse the engines |
| `shared` | AI task list, prompts, output schemas, event names | Used by browser and Worker |
| `worker` | API | Only place with secrets |

## AI requests

1. `resolveMode` picks cloud, local or neither from the chosen mode, the workspace's local-only flag and consent.
2. The browser sends a **task name and data**, never a prompt. The Worker builds the prompt, so the endpoint cannot be used as a free general model.
3. The Worker books the highest possible cost in D1, calls the model, then replaces the booking with real usage.
4. Replies are checked against a schema. Citations to evidence that does not exist are removed.
5. Results are stored in the person's own browser for a week, so repeating a request is free.

Failures are typed: `quota`, `rate`, `timeout`, `invalid`, `unavailable`, `consent`, `local-only`, `offline`. Each has its own message, and the calculated result always stays on screen.

## Rendering

`npm run build` makes the browser bundle, renders 44 public pages to HTML, then writes the service worker. The workspace gets an empty shell. `_redirects` sends `/app/*` to that shell, and unknown addresses get a real 404.

## Changes from the requested stack

| Requested | Used | Why |
| --- | --- | --- |
| TanStack Query | Dexie live queries | Data is local, and live queries already update every page. Server calls are few |
| Motion | CSS animations | The app has only small transitions. This saves download size, and reduced-motion is respected |
| shadcn/ui | Own components on Radix, in the same style | One file, `src/components/ui`, with the project's tokens |
| ONNX WebGPU build | ONNX CPU build | The WebGPU file is over Cloudflare's 25 MiB limit for one file |

## Scaling limits

See [ZERO_COST_ARCHITECTURE.md](ZERO_COST_ARCHITECTURE.md). The first limit reached is cloud AI. The second is Worker requests.
