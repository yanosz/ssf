# SSF - sell. stuff. fast.

Electron app to sell old personal stuff on eBay Germany with minimum effort (repo id `ebay-sell`).
Requirements and decisions: `docs/reqs.txt`. Working conventions: `CLAUDE.md`.

Setup: copy `.env.example` to `.env` and fill in the Anthropic and eBay keys (the app reads
`.env` from the project folder in development; the packaged app takes the same keys under
Einstellungen > Schlüssel and keeps them in the keychain; if a key is missing the app asks for it
there on start and says where to find it). Then in Einstellungen: "Bei eBay anmelden…" (eBay's
login in a window, once; with a passkey use "Im Browser anmelden (Passkey)…" and paste the
address of eBay's confirmation page back), enter PLZ and Ort, and optionally the URL of a
LanguageTool server for spellchecking (click a wavy-underlined word for suggestions).

Pictures from the iPhone: in the Bilder step click "Handy verbinden" and scan the QR code with
the iPhone camera once, then put the page on the home screen (Safari > Teilen > Zum
Home-Bildschirm). iPhone and Mac must be in the same Wi-Fi. On the page, "Foto aufnehmen" or
"Aus Mediathek wählen" sends each picture straight to the Mac (port 47853, stored in
`phone-uploads` in the app's data folder); with an offer open on the Bilder step it is selected
for that offer at once. With the macOS firewall on, macOS may ask on the first start whether SSF
(in development: Electron) may accept incoming connections: allow it, otherwise the phone cannot
connect. Not yet tried with a real iPhone (docs/reqs.txt Id 29).

Optionally SSF also shows a picture folder on the Mac (Einstellungen > Bilder):
"iCloud-Fotos verwenden" takes the Photos library of the Mac (needs iCloud Photos with
"Originale auf diesen Mac laden" in Photos > Einstellungen > iCloud); "Anderen Ordner wählen…"
takes any other folder the iPhone pictures are uploaded to. Subfolders are included; new pictures
appear while the app runs. `pnpm dev` talks to the eBay sandbox unless `EBAY_ENV=production` is set (`./run` does that); the packaged app
(`pnpm build:mac`) talks to the real ebay.de. eBay login for the sandbox: `sh docs/spikes/ebay-auth.sh` (see the script header).

```sh
pnpm install
pnpm dev        # run the app
./run           # run the app against the real ebay.de (./run sandbox = pnpm dev)
pnpm test       # unit tests (Vitest)
pnpm check      # lint + typecheck + test
pnpm build:mac  # package for macOS
```

Wizard steps: Bilder (select pictures generously, click order = picture order) -> Artikel (the
app reads a product barcode off the pictures if there is one and looks the EAN up on eBay; the AI
identifies the item and drafts title, bullet points and description; correct it with free-text
feedback, or look the item up in the research window and hand the product page to the AI; "Text
prüfen lassen" has the AI propose a tighter description and bullet points, which replace yours
only on "Übernehmen") -> Kategorie & Merkmale (the AI picks the eBay category and fills eBay's
item specifics) -> Zustand -> Preis (auction with optional Sofort-Kaufen, or a fixed price that
takes Preisvorschläge) -> Versand ->
Zusammenfassung (the AI proposes the set of pictures for eBay: cut to the article, upright,
without look-alikes; "Bei eBay anlegen" creates the listing scheduled 21 days ahead; review it
on eBay, then "Jetzt online stellen" or "Verwerfen"). After every draft (the first one, each
correction, a page taken over from the research window) the category and item specifics, the set
of pictures and the text review start by themselves in the background, side by side; the footer
says what runs ("Im Hintergrund: …"), and their steps are ready when you get there. When the next
step still needs an AI call that is not running, "Weiter" names it, moves on and starts it (e.g.
"Weiter: Entwurf erstellen lassen", "Weiter: Preis vorschlagen lassen").

AI models: which model does what is set in the settings file, not in the wizard. On macOS it is
`~/Library/Application Support/ebay-sell/config.json` (where `./run` and `pnpm dev` keep their
data; a packaged app from `pnpm build:mac` uses `…/Application Support/SSF/`), key `models`, one entry per task: `draft` (identification,
title and text, every correction round), `details` (eBay category and item specifics), `price`
(the price proposal), `pictures` (the set of pictures for eBay) and `review` ("Text prüfen
lassen"). Allowed values: `claude-opus-5-5`, `claude-opus-5-5-fast` (the same model in fast
mode, faster at twice the price), `claude-sonnet-5-5`, `claude-haiku-5-5`. A missing or unknown
value is the default (draft and price `claude-opus-5-5-fast`, details and pictures
`claude-opus-5-5`, review `claude-sonnet-5-5`; why: docs/reqs.txt Id 37). The file is read on
every AI call, so an edit counts from the next call on; the app writes the five values into it
on start.

Things that cannot be shipped go to Kleinanzeigen instead: "Bei Kleinanzeigen einstellen …" in
the Zusammenfassung opens Kleinanzeigen's own form in a window (log in there once), fills it
from the offer as pickup only, and leaves the final click on "Anzeige aufgeben" to you.

`test-pictures/` holds real photos of a tricky item for trying the identification step: point
the picture folder at it in Einstellungen. It is a Skylar speed skating suit (Eisschnelllauf),
which the AI does not recognise from the pictures alone.
