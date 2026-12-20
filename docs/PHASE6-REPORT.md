# Phase 6 report: learner experience and execution hosting

Status on 2026-12-20. This round followed the "Enhance the existing website" specification (sections 1–17).
Nothing was rebuilt from scratch: all 300 lessons, 220 labs, routes and stored progress are unchanged
underneath. Sections are marked done, partly done, or not done.

## Execution (§7)

| Item | State |
|---|---|
| Execution service with auth, rate limits, health, cancellation, cleanup | done (Phase 5), now with **two hosting options** |
| Option A: VM with Docker, a fresh container per run | tested: 11/11 service tests, including the new isolation and fork-bomb tests |
| Option B: **single image** for hosts without Docker (`exec-service/Dockerfile`, bubblewrap per run, `fly.toml.example`) | built and tested in a local container: the run, compile-error, isolation (no network, no token, no service files, no Docker socket, uid 10001) and endless-loop tests pass. **Not yet run on a real host.** This machine's AppArmor blocks user namespaces, so the local test container had to be privileged |
| Live execution on the public site | **not working yet: needs deployment.** Someone with an account must create the host and set `B2H_EXEC_URL` and `B2H_EXEC_TOKEN` in Vercel. Until then the site says *Execution service unavailable* |
| Unavailable state | the status and reason are shown; recorded runs are replayed for unmodified lesson programs; edited code is refused with the reason, and the learner can open **Run it on your own computer** (the exact gcc flags and gdb commands, plus Copy program) |
| Execution types kept distinct | Simulated execution · Recorded execution (with its date) · Real execution available (live gcc + gdb) · Execution service unavailable · Educational (hardware) model |

Bug found while testing: the gdb tracer ran `handle SIGINT stop noprint pass`, and gdb's `noprint` implies
`nostop`. As a result, the watchdog's SIGINT killed the student's program, so **every endless loop ended with
"gdb: No registers."** instead of a timeout. The watchdog now uses SIGSTOP. The signal lessons were re-recorded and
still run to exit 0.

## Learner experience

| Section | Done | Not done |
|---|---|---|
| §1 Design system | Dark palette from the spec as tokens (`--bg #0B1120`, `--surface #151D2B`, `--text #E5E7EB`, `--text-2 #94A3B8`, plus `--viz`, `--internal` and `--practice` roles); body text 16.5 px; a distinct accent per learning path (both themes) on the sidebar, dashboard, milestones and path cards | No full visual pass over every component to remove nested cards |
| §2 Dashboard | First-visit onboarding with the 6 goals and the daily time; a roadmap per goal; Continue learning (with the reason), Today's plan (fits the daily minutes: due reviews, one weak concept, a chain of lessons, a lab), Recommended laboratory, Learning milestones, Concepts to revise, Recently studied, time left. The full curriculum is collapsed. **The new recommendation algorithm** uses the goal, completed prerequisites (it pulls a missing prerequisite forward even from another module), lessons already started, and mastery | — |
| §3 Sidebar | In-progress state (half dot) next to completed and bookmarked; path accents. It already scrolled to the active lesson, opened its module, wrapped titles to two lines, and kept its adjustable width | Compact sidebar mode; collapsing whole paths |
| §4 Guided mode | One stage at a time (default for the complete-beginner goal; a Guided / Full page switch on every lesson): Why it matters → Understand → Visualize → Code → Internals (deeper detail collapsed) → Practice → Debug → Quiz → Summary. Stages stay mounted, so moving between them loses nothing; each has its own address (`#debug`). Every lesson shows an estimated duration | The spec's separate *Predict* stage. Lessons have no content for it; predictions are inside Practice and the Quiz |
| §5 Content | New terms are expandable definitions at their first mention in Understand | The audit of all 300 lessons for explanation quality, and new examples, diagrams and misconceptions per concept. This is content-writing work |
| §6 Visualizations | Unchanged (the existing lab frame already has step controls, speed, full screen and step explanations) | New SONiC, networking and kernel flow visualizations |
| §8 Workspace | gcc compile errors get a plain-language explanation (19 rules; the common ones are tested against real gcc output in both locales, and unknown errors get none); the unavailable state shows local instructions | A layout redesign; simpler default examples |
| §9 Labs page | Recommended for you (unlocked labs on your roadmap), estimated time, a prominent **Open lab** button, a better empty state | Visual previews per lab; written instructions and completion criteria for each of the 220 labs |
| §10 Assessment | Mastery is separate from completion (`lib/learner.ts`); first-attempt accuracy, hint use and practical tries are recorded; after a wrong answer the quiz links back to the lesson's explanation, lab and program | New question types (code completion, diagram, explanation) and multiple test cases per practical. Questions store one explanation, not one per wrong option, so no "likely misunderstanding" text is shown, rather than inventing it |
| §11 System map | `/map` (15 layers, electricity → SONiC, with progress) and a *Where this fits* panel on every lesson highlighting its layer | — |
| §12 Networking and hardware labs | — | Not started |
| §13 Revision | Review page: questions missed the first time (retry), your notes; dashboard: weak concepts. **Export / import** of progress, bookmarks and notes: import merges and never overwrites. Existing browser progress loads unchanged | Module-level mastery tests; milestone projects |
| §14 Responsive and accessible | The sweep now runs at **360, 390, 768, 1024, 1440 and 1920 px** and also checks the dashboard, labs, map, review, playground and curriculum pages | Screen-reader walkthrough |
| §15 Performance | Unchanged (lessons are split per route; labs load on demand). The dashboard is 163 kB first load | — |

## Tests

- `npm test`: **1179 pass, 0 fail.** New since Phase 5:
  - learner model (6): goals, prerequisite safety over 60 simulated steps per goal, mastery, plan, milestones
  - gcc explanations (17)
  - execution-service isolation and fork bomb (3)
- Execution service, Docker mode: 11/11. Bubblewrap image: 7/7 applicable (the other 4 tests need container
  access or are destructive).
- Browser: 1836 page loads (6 pages + every ready lesson at 360, 390, 768, 1024, 1440 and 1920 px, labs stepped at 1024 px): 0 failures
- Browser flows checked by script:
  - onboarding → goal → dashboard
  - guided mode: stage pager, deep links, switching to Full page
  - wrong answer → links back to the explanation
  - Where this fits → map
  - Review page with missed questions and notes
  - dashboard with progress at 360, 768 and 1440 px, in the dark and light themes
  - no console errors in any of these

## What is needed from you

1. **Host the execution service** (`exec-service/DEPLOY.md`): option A on a small VM, or option B on a
   microVM host such as Fly.io. Then run its verification test against it.
2. Set `B2H_EXEC_URL` and `B2H_EXEC_TOKEN` in Vercel and redeploy.

## Remaining work, largest first

- Content quality across 300 lessons (§5): richer examples, diagrams and misconception notes per concept.
- New assessment types and multi-case practical tests (§10).
- Networking, kernel, driver, ASIC and SONiC lab upgrades with real field values and troubleshooting scenarios
  (§6, §12).
- Lab previews and per-lab instructions and completion criteria (§9).
- Compact sidebar, path-level collapse (§3); module mastery tests (§13); capstones.
