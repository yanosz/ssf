# SSF - sell. stuff. fast.

Electron app to sell old personal stuff on eBay Germany with minimum effort (repo id `ebay-sell`).
Requirements and decisions: `docs/reqs.txt`. Working conventions: `CLAUDE.md`.

Setup: copy `.env.example` to `.env` and fill in the Anthropic and eBay keys.

```sh
pnpm install
pnpm dev        # run the app
pnpm test       # unit tests (Vitest)
pnpm check      # lint + typecheck + test
pnpm build:mac  # package for macOS
```
