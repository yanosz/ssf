# Handover to the macOS session (2026-11-28)

Written by the Claude Code session on the Linux dev box for a session on Jan's Mac. That session
has no memory of the Linux one; this file carries what the repo does not already say. Read
`CLAUDE.md` and `docs/reqs.txt` first, then this. Delete this file once its open points are done.

## Where things stand

Jan is doing the first end-user test on the Mac. Everything is pushed; `main` is at the commit
that adds this file, on both remotes (`ovh`, the upstream, and `origin` on GitHub, kept in sync).

Built on Linux on 2026-11-27/28 from Jan's first findings on the Mac:

| Commit    | What                                                                                                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `71cb988` | Einstellungen explains the picture folder, "iCloud-Fotos verwenden" picks the Photos library `originals` folder, scan result or error is shown, picture pane shows the newest 200 |
| `18b2f09` | Missing API keys are asked for at the top of Einstellungen, with a hint and link per key                                                                                          |
| `3013311` | Packaged app defaults to eBay production, `pnpm dev` to the sandbox (reqs Id 15)                                                                                                  |
| `b5469c1` | Light theme, one palette in `src/renderer/src/assets/base.css`                                                                                                                    |
| `6ea3d33` | `./run` starts from source against production, `./run sandbox` against the sandbox                                                                                                |

## What Jan is doing right now

Getting the eBay production keys. eBay demanded the "marketplace account deletion" step; Jan
applies for the exemption ("Not persisting eBay data"), which is correct: SSF has no server and
stores no data of other eBay users. Then, in order:

1. Copy Client ID and Client Secret of the Production keyset, create the RuName under "User
   Tokens" (same procedure as for the sandbox, see the comments in `.env.example` and
   `docs/spikes/ebay-api.md`).
2. Enter them in `.env` (`EBAY_PROD_*`) or in Einstellungen > Schlüssel. `.env` is not in the
   repo, so the Mac needs its own copy; never commit or log the values.
3. Start with `./run`, then "Bei eBay anmelden…" with the real account (the sandbox login does
   not carry over) and "eBay einrichten" once.
4. First real listing: it is created scheduled 21 days ahead and reviewed on eBay before "Jetzt
   online stellen". Check the DHL / Warensendung prices against deutschepost.de once.

## Never run on a Mac yet: verify these first

All of this was tested on Linux only, partly with a fake Photos library. Check each on the Mac
and fix what does not hold.

- **"iCloud-Fotos verwenden"**: does it find the library in `~/Pictures` (on a German system it
  is `Fotos-Mediathek.photoslibrary`), and can the app read `originals`? macOS guards the Photos
  library; expect a permission prompt, or EPERM. The app then shows the text from
  `scanErrorText` in `src/shared/pictures.ts`, which names Systemeinstellungen > Datenschutz &
  Sicherheit > Fotos / Festplattenvollzugriff. Check that this text matches what macOS really
  needs. Started from a terminal, the permission belongs to the terminal app, not SSF.
- **Originals present?** Photos must have "Originale auf diesen Mac laden" set, otherwise
  `originals` is mostly empty and the app says so.
- **"Anderen Ordner wählen…"** uses `treatPackageAsDirectory`: can the library be opened in the
  dialog?
- **Picture pane with a real camera roll**: scan time for thousands of files, thumbnails for 200
  HEIC pictures (each one a `sips` call, `src/main/platform/heic.ts`), live updates through the
  recursive `fs.watch` when a new iPhone picture arrives.
- **Packaged app** (`pnpm build:mac`): starts in production without `EBAY_ENV` (no "Umgebung:
  eBay Sandbox (Test)" line in Einstellungen), keys from Einstellungen > Schlüssel land in the
  keychain (safeStorage), the `NSPhotoLibraryUsageDescription` in `electron-builder.yml` is
  enough for the Photos prompt.
- **"Seite öffnen"** links in Einstellungen > Schlüssel open the system browser (never clicked
  in testing).
- **Light theme** on the wizard pages from Artikel onwards and in the research window; only the
  offer list, Einstellungen and the Bilder step were looked at.

## Working on the Mac

- The UI verification recipe in `CLAUDE.md` (ThinLinc, `xdotool`, `import`) and the OpenSC TLS
  workaround are for the Linux box. On the Mac, run `pnpm dev` or `./run` and look at the window
  (`screencapture`), or ask Jan what he sees.
- Development against production spends real money on nothing until a listing is created, but
  every AI round costs (cap 5 USD per offer, reqs Id 23). Do not click through Artikel just to
  look at a page.

## Things Jan has said that the repo does not record

- **UX is the top priority (reqs Id 22, Id 25).** Every action must show progress, lead to its
  result and state success or failure in plain German. Jan called a button that silently
  reverted "a trivial violation of a bunch of Nielsen UX heuristics". Check every new control
  against that before calling it done.
- **eBay sign-in pages reject curl** (HTTP 403) on any network. Test them in a real browser;
  never conclude a network block from curl.
- **LanguageTool server** for the spellcheck (Id 27): `https://lt.oslo.jluehr.de`, v6.8, valid
  certificate when addressed by hostname. Never weaken TLS verification for it.
- **Pushing**: only when Jan says "push"; then to both remotes.
- **KISS / YAGNI** as in `CLAUDE.md`: Jan sells private stuff, SSF creates auctions and nothing
  else.
