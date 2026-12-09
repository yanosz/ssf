# SSF - sell. stuff. fast.

Electron app to sell old personal stuff on eBay Germany with minimum effort (repo id
`ebay-sell`). What the app must do and why: `docs/reqs.txt`. Working conventions: `CLAUDE.md`.

## Run

```sh
pnpm install
./run           # the app against the real ebay.de; output goes to log.txt
./run sandbox   # against the eBay sandbox (same as pnpm dev)
pnpm check      # lint + typecheck + unit tests
pnpm build:mac  # package for macOS (talks to the real ebay.de)
```

## Setup, once

1. **Keys.** Copy `.env.example` to `.env` and fill in the Anthropic key and the eBay keyset
   (the comments there say where to get them). The packaged app takes the same keys under
   Einstellungen > Schlüssel and keeps them in the keychain. If a key is missing, the app
   starts in Einstellungen and says which one and where to find it.
2. **eBay login.** Einstellungen > "Bei eBay anmelden…" (eBay's login in a window). With a
   passkey use "Im Browser anmelden (Passkey)…" and paste the address of eBay's confirmation
   page back. For the sandbox: `sh docs/spikes/ebay-auth.sh` (see the script header).
3. **PLZ and Ort** in Einstellungen; every listing carries them.
4. **Phone.** On the Bilder step click "Handy verbinden", scan the QR code with the iPhone
   camera and put the page on the home screen (Safari > Teilen > Zum Home-Bildschirm). iPhone
   and Mac must be in the same Wi-Fi. If macOS asks whether SSF (in development: Electron)
   may accept incoming connections, allow it.

Optional, all in Einstellungen:

- **Picture folder**: "iCloud-Fotos verwenden" shows the Photos library of the Mac (needs
  "Originale auf diesen Mac laden" in Photos > Einstellungen > iCloud), "Anderen Ordner
  wählen…" any other folder. Subfolders are included, new pictures appear while the app runs.
- **Kleinanzeigen**: "Bei Kleinanzeigen anmelden…".
- **finn.no**: "Bei finn.no anmelden…" (a code by e-mail and BankID, once, in the app's own
  window).

## Selling one thing

Angebote has a view per place to sell: ebay.de, Kleinanzeigen and finn.no. "Neues Angebot
für …" ("Ny annonse på finn.no") starts an offer for the place whose view is open. Click a column
header (Titel, Status, Geändert) to sort by it, again to reverse; "Status" next to the tabs
shows only the offers with one status.

On the phone page, "Foto aufnehmen" or "Aus Mediathek wählen" sends each picture straight to
the Mac; with an offer open on Bilder it is selected for that offer at once. Then the wizard:

1. **Bilder**: select what belongs to the offer, generously.
2. **Artikel**: the AI identifies the item (a barcode on a picture helps) and drafts title,
   description and bullet points. Correct it with a line of feedback, or hand it a product
   page with "Online nachschlagen".
3. **Kategorie & Merkmale**: the AI picks the eBay category and fills eBay's item specifics.
4. **Zustand**: eBay's condition value and your own words, which go into the listing verbatim.
5. **Preis**: comparable listings and a price proposal; auction with optional Sofort-Kaufen,
   or a fixed price that takes Preisvorschläge.
6. **Versand**: shipping options (DHL, Hermes, pickup) and the day you can get to the post
   office.
7. **Zusammenfassung**: the pictures the AI put together for eBay and everything else that
   goes out. "Bei eBay anlegen" creates the listing scheduled 21 days ahead; review it on
   eBay, then "Jetzt online stellen" or "Verwerfen". A listing you deleted on ebay.de shows
   as "Bei eBay gelöscht"; create it again with "Bei eBay anlegen" or "Jetzt online
   stellen".

A fixed-price listing keeps the handling time of the day it was created, however long it
runs. "Bearbeitungszeiten" in the ebay.de view lists the running ones with the time eBay
has and the one that fits now: per offer its own post-office day, or for all at once a day
you click in the calendar, or "Ohne Datum" the business days you need to get to the post
office. Tick what should change and click "… Bearbeitungszeiten bei eBay ändern".

After every draft, category and specifics, the pictures and a text review run by themselves
in the background; the footer says what runs. The text review shows in its button in
Artikel: "Textprüfung ansehen" opens its proposal once it is ready; a click while it runs
opens it as soon as it is done. When the next step still needs an AI call, "Weiter" names it
and starts it. "↻ … neu" in the footer repeats a step's AI calls.

Things that cannot be shipped go to Kleinanzeigen instead. An offer started with "Neues
Angebot für Kleinanzeigen" has a shorter wizard: Bilder, Artikel, Zustand (the four
conditions of Kleinanzeigen), Preis (one price, offered as "VB") and Zusammenfassung. "Bei
Kleinanzeigen einstellen …" there opens their form in a window, fills it as pickup only and
leaves the click on "Anzeige aufgeben" to you. An eBay offer has the same button on its
Zusammenfassung.

Things for Norway go to finn.no. An offer started with "Ny annonse på finn.no" is Norwegian
throughout, the ad and the app's pages: Bilder, Artikkel, Tilstand (FINN's five conditions),
Pris (an estimate in kr without comparable ads; "Må hentes" or Fiks ferdig with a package
size) and Oppsummering. "Legg ut på finn.no …" there opens FINN's form in a window as a
draft of yours and fills its three pages as you get to them: pictures, text, price and
Tilstand, the category from FINN's own assistant, the package size, and "Basis" (the free
ad). You check each page, click "Gå videre", and order the ad yourself on the last one.
The window names what it could not set (the brand, for one).

## AI models

Which model does what is set in `ai-models.json` in the repo root, one entry per task, not in
the app. The file is read on every AI call, so an edit counts at once; a packaged app carries
the file as it was when it was built.

| Task       | Does                                 | Default                |
| ---------- | ------------------------------------ | ---------------------- |
| `draft`    | identification and text, every round | `claude-opus-5-5-fast` |
| `details`  | eBay category and item specifics     | `claude-opus-5-5`      |
| `price`    | the price proposal                   | `claude-opus-5-5-fast` |
| `pictures` | the set of pictures for eBay         | `claude-opus-5-5`      |
| `review`   | "Text prüfen lassen"                 | `claude-opus-5-5`      |

Allowed: `claude-opus-5-5`, `claude-opus-5-5-fast` (the same model in fast mode, at twice the
price), `claude-sonnet-5-5`, `claude-haiku-5-5`. Why these defaults: `docs/reqs.txt` Id 37.

## Test pictures

`test-pictures/` holds photos of a tricky item (a Skylar speed skating suit) for trying the
identification: point the picture folder at it in Einstellungen.
