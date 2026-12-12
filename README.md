# SSF - sell. stuff. fast.

**Prototype** - AI-generated client to sell stuff on eBay Germany (Kleinanzeigen, finn.no) with heavy AI integration

SSF is designed to create offers as fast and smoothly as possible.

Take pictures with your phone, uploaded instantly, and a wizard-like workflow creates an offer:

1. Select relevant photos (e.g. multiple ones for sets)
2. AI creates title and description based on picture content. AI reviews the description to make it an attractive offer
3. AI suggests category
4. AI suggests price
5. AI optimizes pictures (e.g. cropping, color, brightness, etc.)
6. AI uploads and creates offers (Note: ebay.de offers are created for real - for kleinanzeigen.de / finn.no you need to click "ok" in the app's browser window)

The prototype needs:
- An Anthropic API key
- A respective platform account (ebay.de, kleinanzeigen.de, finn.no)
- For eBay Germany: a developer account for the API.

Purpose of this prototype
- Check to what extent AI could speed up the process, and help me sell a lot of old stuff very fast
- Discover what UX results from AI-generated code, and how to have the AI provide a reasonable UX in my case
- Evaluate how much money needs to be spent on AI API tokens for the different tasks.
- Check what screens / information need to be presented to the users to enable accountability for the offer

Prototype warning: Use at your own risk. This software is meant to be an experiment.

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
2. **Phone.** On the Bilder step click "Handy verbinden", scan the QR code with the iPhone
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


## AI models

Which model does what is set in `ai-models.json` in the repo root, one entry per task, not in
the app. The file is read on every AI call, so an edit counts at once; a packaged app carries
the file as it was when it was built.

| Task       | Does                                 | Default                |
| ---------- | ------------------------------------ | ---------------------- |
| `draft`    | identification and text, every round | `claude-opus-5-5`      |
| `details`  | eBay category and item specifics     | `claude-opus-5-5`      |
| `price`    | the price proposal                   | `claude-opus-5-5`      |
| `pictures` | the set of pictures for eBay         | `claude-opus-5-5`      |
| `review`   | "Text prüfen lassen"                 | `claude-opus-5-5`      |

Allowed: `claude-opus-5-5`, `claude-opus-5-5-fast` (the same model in fast mode, at twice the
price), `claude-sonnet-5-5`, `claude-haiku-5-5`, and OpenAI's `gpt-6.3-astra` and `gpt-6.2-sol`
for comparison. Why these defaults: `docs/reqs.txt` Id 37.

To try an OpenAI model for a task, put `OPENAI_API_KEY` into `.env` (or Einstellungen >
Schlüssel) and name the model in `ai-models.json`, e.g. `"review": "gpt-6.2-sol"`. The cost
counter uses that model's prices. A side-by-side run on recorded requests:
`docs/spikes/openai-compare.md`.

## Test pictures

`test-pictures/` holds photos of a tricky item (a Skylar speed skating suit) for trying the
identification: point the picture folder at it in Einstellungen.
