# SSF - sell. stuff. fast.

Electron app to sell old personal stuff on eBay Germany with minimum effort (repo id `ebay-sell`).
Requirements and decisions: `docs/reqs.txt`. Working conventions: `CLAUDE.md`.

Setup: copy `.env.example` to `.env` and fill in the Anthropic and eBay keys. In the app, pick
the folder your iPhone pictures are uploaded to (Einstellungen). Subfolders are included, so the
iCloud Photos `originals` folder or a camera-upload folder works; new pictures appear while the
app runs. eBay login for the sandbox: `sh docs/spikes/ebay-auth.sh` (see the script header).

```sh
pnpm install
pnpm dev        # run the app
pnpm test       # unit tests (Vitest)
pnpm check      # lint + typecheck + test
pnpm build:mac  # package for macOS
```
