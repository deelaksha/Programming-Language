# Architecture

```
┌──────────── browser ────────────┐        ┌──────── web app (Next.js 14) ────────┐       ┌──── execution VM ────┐
│ lessons, labs, playground        │        │ static pages, generated catalog      │       │ Caddy :443           │
│ simulator (lib/cinterp) runs     │──GET──▶│ GET /api/run  → backend health       │       │ exec-service :8787   │
│   here, no server needed         │        │ POST /api/run → validate, forward ───┼─HTTPS▶│  token, rate limits  │
│ progress + prefs: localStorage   │◀─JSON──│   (Bearer token never sent to users) │       │  docker run --rm     │
│ recorded runs: /recorded/*.gz    │        └──────────────────────────────────────┘       │   b2h-sandbox image  │
└──────────────────────────────────┘                                                       └──────────────────────┘
```

## Execution modes and how the UI labels them

| Label | Meaning | Source of the data |
|---|---|---|
| Simulated execution · illustrative addresses | the in-browser interpreter (`lib/cinterp`) | computed in the browser; C semantics checked against gcc by the tests |
| Real execution available | the execution service answers its health check | gcc 12.2 + gdb 13.1 + strace in a fresh container, live |
| Recorded execution · date | live execution is unavailable and the lesson program is unmodified | a genuine sandbox run captured by `npm run record:runs`, replayed |
| Execution service unavailable | no service, or it is down; the reason is shown | nothing is invented: edited code cannot run |
| Educational hardware model / Educational model | labs about digital electronics, CPU architecture, device drivers and ASICs / SONiC | teaching models, not captures from devices |

`GET /api/run` returns `{ available, backend: 'remote' | 'local' | 'none', reason }`; the result is cached for
15 seconds on the server and fetched once per page in the browser (`lib/real/health-client.ts`).

## Components

| Concern | Files |
|---|---|
| Backend selection, health, forwarding | `lib/real/runner.ts`, `app/api/run/route.ts` |
| Sandbox runner (shared by the service and local development) | `exec-service/runner.mjs` |
| Execution service | `exec-service/server.mjs`, `exec-service/DEPLOY.md`, systemd unit, Caddy example |
| Sandbox image | `sandbox/Dockerfile`, `sandbox/run.sh`, `sandbox/tracer.py` |
| Trace → snapshots, heap blocks, mappings | `lib/real/adapt.ts` |
| Recorded runs | `scripts/record-runs.ts`, `public/recorded/`, `lib/real/recorded.ts`, `tests/recordings.test.ts` |
| Workspace (embedded and focus modes) | `components/stepper/CStepper.tsx`, `lib/ui-prefs.ts` |
| Lesson and lab catalogue (small, for navigation) | `content/catalog-build.ts` → `content/catalog.data.ts` (generated) |
| Labs page | `app/labs`, `components/LabsView.tsx` |
| Lesson audit | `scripts/audit.ts` → `docs/LESSON-AUDIT.md`; browser data from `tests/e2e/sweep.mjs` |

## Cancellation path

Stop in the workspace aborts the browser's `fetch`; Next passes the abort to its `fetch` to the service
(`req.signal`); the service sees the connection close and runs `docker rm -f` on the container. Tested in
`tests/exec-service.test.ts` and in the browser (no container left after Stop).

## Performance notes

- Lesson bodies are code-split per route; the sidebar, search, dashboard and labs page use the generated catalogue
  (first load: lesson pages 267 kB, dashboard 156 kB, labs page 155 kB).
- Module labs load on demand (`components/labs/index.tsx`).
- Recordings are gzip files (153 lessons, 2.6 MB on disk) fetched only when a learner replays one.
