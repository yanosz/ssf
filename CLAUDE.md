# SSF (sell. stuff. fast.)

Small Electron app for one person (Jan) to sell old personal stuff on eBay Germany (ebay.de)
with minimum effort. Goal is getting rid of things at a minimal tolerable price, not maximizing profit.
Product name is SSF (docs/reqs.txt Id 20); repo, package and app id keep the technical id
`ebay-sell`.

Requirements, architecture and tech decisions live in `docs/reqs.txt`. Read it before any work.
If `docs/handover-macos.md` exists and this session runs on the Mac, read it next: it lists what
was built on Linux and still has to be verified on macOS.
Keep that file the single source of truth: when a decision is made in conversation, record it there
(use the existing `Id / Type / Name` format, append new Ids, never renumber).

## Guiding principles

- KISS (keep it simple, stupid) and YAGNI (you ain't gonna need it). This is a simple app for
  personal selling. Every piece of complexity must relate to the overarching goal: selling a lot
  of old stuff with superb UX, i.e. minimum effort for Jan. If it does not, leave it out.

## Conventions

- Language: code, comments, commit messages and docs in English. Generated eBay content
  (titles, descriptions) in German.
- Git: work directly on `main`. Small commits after each coherent step, Conventional Commits
  (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`).
- Tests: unit tests (Vitest) for core logic only: pricing, shipping tier mapping, data model,
  AI response parsing, eBay payload building. No E2E tests for the Electron UI.
- Development happens on Linux, the app targets macOS. Everything must build and test on Linux.
  macOS-only behaviour (packaging, system browser, file system paths) stays behind small adapters.
- The dev machine is a graphical ThinLinc session (IDE on X display `:10`, `DISPLAY` is set in the
  shell). `pnpm dev` opens a real window there. To verify UI changes: run `pnpm dev` in the
  background, wait for the window with `xdotool search --name '^SSF'`, capture it with
  `import -window <id> shot.png` and look at the image. Stop with `pkill -f "electron-vit[e] dev"; pkill -f "pnpm/electro[n]@"` (the brackets keep pkill
  from matching its own shell; the second pattern is needed because killing the dev wrapper leaves
  the Electron process and its window alive). Never put the start command and the pkill in the
  same shell command, pkill then matches that shell.
- If HTTPS loads inside Electron hang (research window blank, `net.fetch` timeouts) while curl
  works, the OpenSC smartcard module registered in `~/.pki/nssdb/pkcs11.txt` is blocking
  Chromium's certificate verifier. Workaround for development:
  `HOME=<empty dir> XDG_CONFIG_HOME=$HOME/.config pnpm exec electron-vite dev --watch`
  (fake HOME skips the NSS database, real XDG_CONFIG_HOME keeps the app's data).
- Secrets (Anthropic API key, eBay OAuth credentials) never go into the repo. Use `.env` (ignored,
  variables documented in `.env.example`) or the OS keychain. Never log them. When adding a
  variable, add it to `.env.example` too.
- In development eBay API calls run against the sandbox (default, or `EBAY_ENV` in `.env`). The
  packaged app defaults to production, i.e. real ebay.de listings (docs/reqs.txt Id 15).
- Do not add npm dependencies beyond the stack in `docs/reqs.txt` without a short note why.
- During development, explore and verify external APIs (eBay, Anthropic, DHL) with `curl` from the
  shell, not with built-in fetch tools or ad-hoc scripts. Save useful calls as shell snippets under
  `docs/spikes/`. This is about the dev workflow only; the app itself uses normal HTTP clients.
- Scaffold layout: `src/main` (Electron main), `src/preload`, `src/renderer/src` (React),
  `src/shared` (pure logic shared by main and renderer, imported as `@shared/*`; this is where
  unit-tested code lives).

## Commands

pnpm is installed in `~/.local/bin` (not on the default PATH of non-interactive shells).

- `pnpm install` - install dependencies (downloads Electron)
- `pnpm dev` - run the app with hot reload
- `./run [production|sandbox]` - how Jan starts the app; all output (main process console) is
  appended to `log.txt` in the repo root, each run after a line "=== SSF started <date time> ...".
  "Check log" means read the last run there (tail from the last start line).
- `pnpm test` / `pnpm test:watch` - Vitest unit tests (`src/**/*.test.ts`)
- `pnpm lint`, `pnpm typecheck`, `pnpm format`
- `pnpm check` - lint + typecheck + test; run before every commit
- `pnpm build:mac` - package for macOS (only meaningful on a Mac)
