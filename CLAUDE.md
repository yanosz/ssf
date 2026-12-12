# SSF (sell. stuff. fast.)

Small Electron app for one person (Jan) to sell old personal stuff on eBay Germany (ebay.de)
with minimum effort. Goal is getting rid of things at a minimal tolerable price, not maximizing
profit. Product name is SSF; repo, package, app id and the data folder of the development build
keep the technical id `ebay-sell` (docs/reqs.txt Id 20).

## Requirements

`docs/reqs.txt` is the single source of truth for what the app must do and why. Read it before
any work.

- It states what holds now. When a decision is made in conversation, change the text of the Id
  it belongs to, or append a new Id (`Id / Type / Name` format, never renumber). Do not append
  "[changed …]" notes, histories or verification logs to an Id.
- What was measured, tried and verified goes into the commit message; a longer investigation
  into `docs/spikes/`. What has not been tried in real use goes into Id 17 and comes out again
  once it has.
- Requirements and code change in the same commit, so they never disagree.
- `README.md` is for using the app (Id 18). Update it when setup, commands or the wizard change.

## Guiding principles

- KISS (keep it simple, stupid) and YAGNI (you ain't gonna need it). This is a simple app for
  personal selling. Every piece of complexity must relate to the overarching goal: selling a lot
  of old stuff with superb UX, i.e. minimum effort for Jan. If it does not, leave it out.
- Usability comes first (Ids 22, 25). Every action shows progress, leads to its result and
  states success or failure in plain words, in the language of the place (see Conventions). Check every new control against that before
  calling it done.
- AI quality goes before speed (Id 37): no weaker model, lower effort or shorter prompt unless a
  comparison on real offers shows the answers are as good.

## Conventions

- Language: code, comments, commit messages and docs in English. UI text and generated content
  (titles, descriptions) in the language of the place to sell, never mixed: German for ebay.de
  and Kleinanzeigen, Norwegian (Bokmål) for everything about finn.no (Ids 3, 40). What belongs
  to no place (header, Einstellungen) is German.
- Git: work directly on `main`. Small commits after each coherent step, Conventional Commits
  (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`). Push only when Jan says "push".
- Tests: unit tests (Vitest) for core logic only: pricing, shipping tier mapping, data model,
  AI prompts and response parsing, eBay payload building. No E2E tests for the Electron UI.
- The app targets macOS. What only macOS can do (HEIC, capture dates, barcode reading, Photos
  library) stays behind the small adapters in `src/main/platform`.
- Secrets (Anthropic API key, eBay OAuth credentials) never go into the repo. Use `.env` (ignored,
  variables documented in `.env.example`) or the OS keychain. Never log them. When adding a
  variable, add it to `.env.example` too.
- `pnpm dev` runs eBay API calls against the sandbox (default, or `EBAY_ENV` in `.env`). `./run`
  and the packaged app run against production, i.e. real ebay.de listings (Id 15).
- Do not add npm dependencies beyond the stack in `docs/reqs.txt` Id 2 without a short note
  there why.
- During development, explore and verify external APIs (eBay, Anthropic, DHL) with `curl` from the
  shell, not with built-in fetch tools or ad-hoc scripts. Save useful calls as shell snippets under
  `docs/spikes/`. This is about the dev workflow only; the app itself uses normal HTTP clients.
  eBay's sign-in pages reject curl (HTTP 403) on any network: test those in a browser.

## Layout

- `src/shared`: pure logic shared by main and renderer, imported as `@shared/*`. This is where
  unit-tested code lives: `types.ts` (Offer, AppConfig), `api.ts` (the IPC contract), `ai/`
  (prompts, schemas, answer cleanup, models and cost, what an AI answer changes in an offer),
  `ebay/` (listing XML, item specifics, categories), `shipping/` (price tables, tiers, handling
  time), picture geometry, listing text and checks, wizard step rules per platform, the views of
  the offer list (`platform.ts`), the rows of Bearbeitungszeiten (`handlingUpdate.ts`), the
  rules of the debug bridge (`debugBridge.ts`).
- `src/main`: Electron main process. `ipc.ts` only registers the handlers. `ai/` makes the
  Anthropic calls: `client.ts` is the one request helper, `tasks.ts` runs what a wizard step asks
  for (draft round, category and specifics, price, picture set, text review), the other files
  build one request each. `ebay/` holds the eBay calls (`env.ts` sandbox or production and keys,
  login, REST lookups, Trading API listing, handling time of running listings). `pictures/` scans
  (`library.ts`), turns and renders pictures; `phone/` is the upload server; `platform/` the
  macOS adapters; `store.ts` and `config.ts` are the files in the data folder;
  `debug/bridge.ts` is the debug bridge (Id 42).
- `src/preload`: exposes the IPC contract as `window.api`.
- `src/renderer/src`: React. `wizard/` has one component per step plus `Wizard.tsx` (step bar,
  footer, background AI calls via `hooks/useAiCalls.ts` and `hooks/useTextReview.ts`).
- `ai-models.json`: which model does which AI task (Id 37), read on every AI call.
- `docs/spikes`: dated notes and shell snippets from API explorations.

## Commands

- `pnpm install` - install dependencies (downloads Electron)
- `pnpm dev` - run the app with hot reload, against the eBay sandbox
- `./debug [sandbox|production] | status | stop` - debug run, an agent answers the API calls
  (see "On Jan's Mac")
- `./run [production|sandbox]` - how Jan starts the app; all output (main process console) is
  appended to `log.txt` in the repo root, each run after a line "=== SSF started <date time> ...".
  "Check log" means read the last run there (tail from the last start line).
- `pnpm test` / `pnpm test:watch` - Vitest unit tests (`src/**/*.test.ts`)
- `pnpm lint`, `pnpm typecheck`, `pnpm format`
- `pnpm check` - lint + typecheck + test; run before every commit
- `pnpm build:mac` - package for macOS

## On Jan's Mac

- Jan usually has the app running from this checkout (`./run`), with his real data in
  `~/Library/Application Support/ebay-sell` and his real eBay account. Never kill or restart his
  instance. Renderer edits hot-reload into it; main-process edits need a restart, so tell him.
- Agents may act on his real account and data (listings, offers, settings): the items are
  cheap and getting rid of them is the goal (Id 1). Secrets stay out of files and logs.
- To try something while his instance runs, start a second instance with its own data folder
  (a copy of his, or an empty one): `pnpm exec electron-vite build`, then
  `pnpm exec electron . --user-data-dir=<folder>`. It cannot have the phone upload port, which
  his instance holds; the app says so and works without it. Stop it by its PID, not with pkill.
- Debug run (Id 42), where an agent answers the app's AI and eBay calls instead of the APIs:
  `./debug [sandbox|production]` builds and starts SSF in the background on the machine's normal
  data folder (so not while his instance runs: it says so and quits), with the bridge folder
  `debug-run/bridge` (a symlink to this start's `debug-run/runs/<date_time>/`; old runs are
  kept for review), log `debug-run/log.txt`, DevTools port 9223 for the window and inspector
  port 9230 for the main process (`SSF_DEBUG_PORT`, `SSF_INSPECT_PORT`). Each call waits as
  `debug-run/bridge/pending/<name>.json`, which names its answer file (`answerTo`) and the
  accepted answers; AI pictures lie next to it as files in `done/`. Write the answer to a
  temporary name in `answers/` and `mv` it to `answerTo`; answered exchanges move to `done/`.
  An answer may add `"notes"` (text or list) for the later review: what was unclear in the
  prompt, a schema that forced an awkward answer, missing context, a redundant call.
  The start refresh asks first: one token call, then one GetItem per running listing.
  `./debug status` names the run folder and lists the pending calls, `./debug stop` ends the run. Drive the window over
  the DevTools protocol (Node's global WebSocket; `window.confirm` blocks, replace it first).
- To see a window: macOS may deny screen recording to the shell (`screencapture`). Earlier
  sessions drove and inspected the second instance over the DevTools protocol; otherwise ask Jan
  what he sees.
