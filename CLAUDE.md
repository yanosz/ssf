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
  states success or failure in plain German. Check every new control against that before
  calling it done.
- AI quality goes before speed (Id 37): no weaker model, lower effort or shorter prompt unless a
  comparison on real offers shows the answers are as good.

## Conventions

- Language: code, comments, commit messages and docs in English. UI text and generated eBay
  content (titles, descriptions) in German.
- Git: work directly on `main`. Small commits after each coherent step, Conventional Commits
  (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`). Push only when Jan says "push".
- Tests: unit tests (Vitest) for core logic only: pricing, shipping tier mapping, data model,
  AI prompts and response parsing, eBay payload building. No E2E tests for the Electron UI.
- The app targets macOS and must also build, test and run from source on Linux. macOS-only
  behaviour (HEIC, capture dates, barcode reading, Photos library, packaging) stays behind the
  small adapters in `src/main/platform`.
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
  time), picture geometry, listing text and checks, wizard step rules.
- `src/main`: Electron main process. `ipc.ts` only registers the handlers. `ai/` makes the
  Anthropic calls: `client.ts` is the one request helper, `tasks.ts` runs what a wizard step asks
  for (draft round, category and specifics, price, picture set, text review), the other files
  build one request each. `ebay/` holds the eBay calls (`env.ts` sandbox or production and keys,
  login, REST lookups, Trading API listing). `pictures/` scans (`library.ts`), turns and renders
  pictures; `phone/` is the upload server; `platform/` the macOS adapters; `store.ts` and
  `config.ts` are the files in the data folder.
- `src/preload`: exposes the IPC contract as `window.api`.
- `src/renderer/src`: React. `wizard/` has one component per step plus `Wizard.tsx` (step bar,
  footer, background AI calls via `hooks/useAiCalls.ts` and `hooks/useTextReview.ts`).
- `docs/spikes`: dated notes and shell snippets from API explorations.

## Commands

- `pnpm install` - install dependencies (downloads Electron)
- `pnpm dev` - run the app with hot reload, against the eBay sandbox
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
- To try something yourself, start a second instance with its own data folder (a copy of his,
  or an empty one), never on his data folder: `pnpm exec electron-vite build`, then
  `pnpm exec electron . --user-data-dir=<folder>`. It cannot have the phone upload port, which
  his instance holds; the app says so and works without it. Stop it by its PID, not with pkill.
- Against production, lookups are harmless, but "Bei eBay anlegen", "Jetzt online stellen" and
  "Verwerfen" act on his real account: only Jan clicks those. VerifyAddItem validates a listing
  without creating anything.
- To see a window: macOS may deny screen recording to the shell (`screencapture`). Earlier
  sessions drove and inspected the second instance over the DevTools protocol; otherwise ask Jan
  what he sees.

## On the Linux dev box

- pnpm is installed in `~/.local/bin` (not on the default PATH of non-interactive shells).
- It is a graphical ThinLinc session (X display `:10`, `DISPLAY` is set in the shell); `pnpm dev`
  opens a real window there. To verify UI changes: run `pnpm dev` in the background, wait for the
  window with `xdotool search --name '^SSF'`, capture it with `import -window <id> shot.png` and
  look at the image. Stop with `pkill -f "electron-vit[e] dev"; pkill -f "pnpm/electro[n]@"` (the
  brackets keep pkill from matching its own shell; the second pattern is needed because killing
  the dev wrapper leaves the Electron process and its window alive). Never put the start command
  and the pkill in the same shell command, pkill then matches that shell.
- If HTTPS loads inside Electron hang (research window blank, `net.fetch` timeouts) while curl
  works, the OpenSC smartcard module registered in `~/.pki/nssdb/pkcs11.txt` is blocking
  Chromium's certificate verifier. Workaround:
  `HOME=<empty dir> XDG_CONFIG_HOME=$HOME/.config pnpm exec electron-vite dev --watch`
  (fake HOME skips the NSS database, real XDG_CONFIG_HOME keeps the app's data).
