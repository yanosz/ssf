# ebay-sell

Small Electron app for one person (Jan) to sell old personal stuff on eBay Germany (ebay.de)
with minimum effort. Goal is getting rid of things at a minimal tolerable price, not maximizing profit.

Requirements, architecture and tech decisions live in `docs/reqs.txt`. Read it before any work.
Keep that file the single source of truth: when a decision is made in conversation, record it there
(use the existing `Id / Type / Name` format, append new Ids, never renumber).

## Conventions

- Language: code, comments, commit messages and docs in English. Generated eBay content
  (titles, descriptions) in German.
- Git: work directly on `main`. Small commits after each coherent step, Conventional Commits
  (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`).
- Tests: unit tests (Vitest) for core logic only: pricing, shipping tier mapping, data model,
  AI response parsing, eBay payload building. No E2E tests for the Electron UI.
- Development happens on Linux, the app targets macOS. Everything must build and test on Linux.
  macOS-only behaviour (packaging, system browser, file system paths) stays behind small adapters.
- Secrets (Anthropic API key, eBay OAuth credentials) never go into the repo. Use `.env` (ignored)
  or the OS keychain. Never log them.
- eBay API calls run against the sandbox until a listing flow has been verified end to end.
- Do not add npm dependencies beyond the stack in `docs/reqs.txt` without a short note why.

## Commands

Not scaffolded yet. Once the project exists, the standard commands are expected to be:
`pnpm install`, `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm build`. Update this section when they exist.
