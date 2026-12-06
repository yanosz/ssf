# finn.no: filling "Ny annonse" (Torget) from an Electron window (spike 2026-12-06)

Step 1 of docs/reqs.txt Id 40. Done on the real site with my login in a bare Electron window
(own profile folder, `partition: 'persist:finn'`, user agent not disguised:
`… Chrome/152.0.7977.167 Electron/44.9.3 Safari/537.36`), driven over the DevTools protocol.
Nothing was published. The test object was an empty draft of mine (FINN-kode 482271691), with
test text and the pictures of a hoodie; a second, empty draft (482427832) came from trying the
start page. Both are left in the account as drafts, and so is a third (482430535) that the
app's own window made in the end-to-end run below.

## Login

- `https://www.finn.no/create-item/start` redirects a logged-out window to
  `https://www.finn.no/auth/login`, then `https://login.vend.no/authn/email-login`: a code sent
  by e-mail, and for this account a full BankID round after it (`auth.bankid.no`,
  `app.bankid.no`, `login.bankid.no`, back over `login.vend.no/authn/api/auth/no/create-eid/complete`).
  All of it works in the Electron window. Back on `/create-item/start` is the "logged in" signal.
- The session survives a reload; whether it survives days is not seen yet.
- Without a login, `/create-item/start` answers `302` to
  `/auth/login?redirectUrl=https%3A%2F%2Fwww.finn.no%2Fcreate-item%2Fstart` (curl); with it, a
  `fetch` of the same address from the page ends on itself with `200`. So "the start page answers
  without a redirect" tells the login without opening a window (as for Kleinanzeigen).
- Not from the address the answer ends on: in Electron 44.9.3's main process
  `session.fromPartition('persist:finn').fetch(…)` gives `url: ''` and `redirected: false`, also
  after a redirect (a fresh, logged-out partition got `200` with the body of "Logg inn - FINN").
  With `{ redirect: 'manual' }` the logged-in session gets `200` and a logged-out one a rejected
  promise, "Redirect was cancelled" (`servesWithoutRedirect` in src/main/formWindow.ts).
- Cookie banner: none came up in the logged-in window (I had answered it during the login). A
  second, fresh and logged-out window on `https://www.finn.no/` showed it: Sourcepoint's
  layer, there 0.7 s after the page, covering the whole window:
  `<html class="sp-message-open">`, `div[id^="sp_message_container_"]` (the modal) around
  `iframe[id^="sp_message_iframe_"]` (title "Cookieinnstillinger", from `cmpv2.finn.no`), the
  body does not scroll. Its buttons are inside that iframe, so the page cannot click them
  anyway. "No banner" = `html` without the class `sp-message-open`. Vend's login pages show none.

## The pages are web components

FINN's pages are built from "podlets" and WARP components (`w-textfield`, `w-textarea`,
`w-select`, `w-radio`, `w-checkbox`, `w-button`, `w-modal`, `w-card`), each with an **open
shadow root**. `document.querySelector` finds the component, the real `input` / `select` /
`textarea` is in its `shadowRoot`. The form itself is React around them (`_R_…` ids from
`useId`: do not select by id). Find fields by the component's `label` / `aria-label`.

## Where an ad starts

- `/create-item/start` ("Lag ny annonse") lists "Dine siste utkast" (cards with
  `data-href="/recommerce/create/<FINN-kode>"`) and the kinds of ads. "Torget" is a card around
  `<form action="/create-item/start/podium-resource/ad-insertion-frontpage-private-podlet/api/create"
method="POST" data-recommerce-form><input type="hidden" name="adType" value="recommerce">`,
  inside the shadow root of `ad-insertion-frontpage-private-podlet-isolated`. A click on the
  card (`[data-recommerce-card]` in that shadow root) makes a new, empty draft and lands on
  `/recommerce/create/<new FINN-kode>` ("Opprett annonse") within a few seconds. Each click
  makes another draft.
- A draft is `https://www.finn.no/recommerce/create/<FINN-kode>`. The number exists from the
  first moment, in the address; it is the ad's number later (same range as published ads).
- **The draft saves itself**: after a reload, pictures, title, text, category, Tilstand and
  price were all there. So an offer can keep its FINN-kode from the first fill and open the same
  draft again instead of making a second one (FINN's rule 10: one ad per thing).

## Page 1: `/recommerce/create/<FINN-kode>` ("Torget")

| What                                    | Element                                                                                              | How                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pictures                                | `form input[type=file]` (light DOM, `multiple`; JPEG, PNG, GIF, WebP, JXL, HEIC, HEIF, AVIF)         | `DOM.setFileInputFiles`; seven pictures of 350 to 570 kB were up within a second or two (`[data-testid=image-grid] li img` with a `images.finncdn.no` address). The first is "Hovedbilde". Each has a `w-button` "Slett bilde n". 24 pictures in one draft were taken (17 of them in one go); the form names no limit. |
| FINN's own assistant                    | `w-button#oneshot-suggest-draft-button` "Foreslå et utkast" (needs 3 pictures)                       | see below                                                                                                                                                                                                                                                                                                              |
| Category                                | `w-select[aria-label=Hovedkategori]`, then `Underkategori`, then `Produktkategori` appear one by one | set the inner `select.value`, dispatch `input` and `change` (`bubbles`, `composed`); the next select is there after about a second                                                                                                                                                                                     |
| Tilstand                                | `w-select` "Tilstand", there once a subcategory is chosen                                            | same; values `1` Helt ny - Uåpnet/med lapp, `2` Som ny - Ikke synlig brukt, `3` Pent brukt - I god stand, `4` Godt brukt - Synlig brukt, `5` Må fikses - Noen mangler/ødelagte deler                                                                                                                                   |
| Category fields                         | further `w-select` (seen: Type; Størrelse, Sport, Passform) and `w-combobox` (Merke)                 | differ per category                                                                                                                                                                                                                                                                                                    |
| Title (max 80: "Maks 80 tegn" above it) | `w-textfield[name=title]` ("Annonseoverskrift"), inner `input`                                       | focus the inner input, `select()`, typed text (`Input.insertText` = `webContents.insertText`), blur; the component's `value` follows                                                                                                                                                                                   |
| Description                             | `w-textarea` ("Beskrivelse"), inner `textarea`                                                       | same; plain text, line breaks and "•" are kept; 30 000 characters were taken without a complaint, no limit found                                                                                                                                                                                                       |
| Selge / Gi bort                         | `w-radio[name=trade_type]`, values `SELL` (preselected), `GIVEAWAY`                                  | left alone                                                                                                                                                                                                                                                                                                             |
| Price                                   | `w-textfield` "Pris" (`type=number`, suffix "kr")                                                    | typed text                                                                                                                                                                                                                                                                                                             |
| Postnummer                              | `w-textfield` "Postnummer"                                                                           | prefilled from the account, the place is shown under it                                                                                                                                                                                                                                                                |
| Preview                                 | `w-button` "Se forhåndsvisning"                                                                      | not tried                                                                                                                                                                                                                                                                                                              |
| Next page                               | `w-button[type=submit]` "Gå videre"                                                                  | goes to page 2; it does not publish                                                                                                                                                                                                                                                                                    |

Validation shows as a line above the buttons ("Du må rette opp Kategori og ett annet felt før du
kan fortsette.") and as `help-text` / `invalid` on the component.

Main categories (`value=name`): 76 Antikviteter og kunst, 77 Dyr og utstyr, 93 Elektronikk og
hvitevarer, 68 Foreldre og barn, 86 Fritid, hobby og underholdning, 67 Hage, oppussing og hus,
71 Klær, kosmetikk og tilbehør, 78 Møbler og interiør, 91 Næringsvirksomhet, 69 Sport og
friluftsliv, 90 Utstyr til bil, båt og MC. The lower levels load when the level above is chosen.

### FINN's assistant: the only place the form proposes a category

There is no category suggestion from the title (as Kleinanzeigen has). "Foreslå et utkast" opens
`w-modal.oneshot-modal` ("Oppretter utkastet ditt", "Sjekker bildene…", "Finner riktig
produkt…") and after 7 to 10 s lists its suggestions, each with a ticked `w-checkbox` whose
`aria-label` is "<what>: <value>", and a button "Legg til i annonsen". For the hoodie pictures:

```
Overskrift: Castore Oracle Red Bull Racing treningstrøye XL marineblå
Beskrivelse: Castore Oracle Red Bull Racing treningstrøye i XL, marineblå. 75 % nylon og 25 % elastan, langermet med kort glidelås i halsen.
Pris: 450 kr
Kategori: Sport og friluftsliv > Sportsklær og sko > Unisex
Størrelse: XL
Sport: Fitness
```

Unticking a suggestion (click the `input` in the checkbox's shadow root) and "Legg til i
annonsen" applies only what is still ticked: with Overskrift, Beskrivelse and Pris unticked the
three category selects, Størrelse and Sport were set and my title, text, price and Tilstand
stayed. Merke and Passform stayed empty. The button is gone after one use ("Brukt på annonsen
din") and back after a reload of the page.

So the app can type its own title, text and price and take category and category fields from
FINN, and FINN's price for the thing can be read off the suggestion list.

Seen again on 2026-12-06 while building src/main/finn.ts (draft 482427832, the same seven hoodie
pictures, the category cleared each time by setting `Hovedkategori` to `0` and reloading, which
brings the button back):

- The suggestions came after 4.5 to 5.5 s, and not the same each time: once "Sport og
  friluftsliv / Sportsklær og sko / Unisex" with Størrelse and Sport, once a category under "Klær,
  kosmetikk og tilbehør" with Farge, Størrelse (a `w-combobox` there) and Materiale. Merke and
  Passform stayed empty both times.
- After "Legg til i annonsen" the category selects are set at once, but the modal's inner
  `dialog` stays open about 0.3 s after `w-modal.show` turned false, with focus in the modal
  header. Until it is closed no field of the form takes the focus, and text typed then is lost.
  Wait for `!m.show && !m.shadowRoot.querySelector('dialog').open`.
- The modal's close button is `w-button[part=close]` ("Lukk") in the shadow root of its
  `w-modal-header`; the element also has a `close()` method.
- A loaded draft has its pictures, category and fields in the page at once (server-rendered,
  already at `readyState` "interactive").
- Typed title, text and price and a Tilstand set in its select were all there after a reload.
- "Gå videre" went on with Merke and Passform empty: they are not required.

## Page 2: `/recommerce/delivery/<FINN-kode>?editMode=false` ("Sending og overlevering")

`form#tjt-delivery-form`. "Fiks ferdig frakt og betaling": "Du betaler ingenting", the buyer pays
the shipping, the money is held until the buyer has the thing.

- "Velg pakkestørrelse": six `w-radio[name=package-size]`, each named by the `h3` its
  `aria-labelledby` points to; click the `input` in its shadow root. The hidden `packageSize`
  follows (seen: `SMALL_PLUS`).

  | Choice                   | Up to | Size (cm)      |
  | ------------------------ | ----- | -------------- |
  | Liten                    | 5 kg  | 35 x 25 x 12   |
  | Liten Pluss              | 5 kg  | 50 x 35 x 20   |
  | Medium                   | 10 kg | 120 x 60 x 60  |
  | Stor                     | 20 kg | 120 x 60 x 60  |
  | Ekstra stor              | 35 kg | 120 x 60 x 60  |
  | Jeg kan ikke sende varen | -     | no Fiks ferdig |

- With a size chosen, more appears: "Hvordan vil du selge varen din?" (`w-radio[name=selling-options]`:
  "Direkte kjøp og motta bud", recommended and preselected: the buyer can buy at once at my
  price plus shipping, or bid; "Kun motta bud"), "Hvem sender varen?" (Fullt navn,
  Telefonnummer), "Hvor skal varen sendes fra?" (Gatenavn, Husnummer as `w-combobox`), a
  checkbox "Husk meg til neste gang", and the line that going on accepts the terms of Fiks
  ferdig. Name, phone and address were empty on first use: mine to fill, once.
- With "Jeg kan ikke sende varen" none of that shows.
- The name and address fields are `w-textfield` / `w-combobox` in `#tjt-delivery-form` with the
  labels "Fullt navn", "Telefonnummer", "Gatenavn", "Husnummer"; they are there about at once
  after a size is clicked.
- Pages 1, 2 and 3 follow each other as full page loads (Electron's `did-navigate`), not
  in-page navigations.
- "Gå videre" (`w-button[type=submit][form=tjt-delivery-form]`) and "Gå tilbake". "Gå videre"
  with "Jeg kan ikke sende varen" (my own click) went to page 3 and published nothing.

## Page 3: `/recommerce/choose-products?adId=<FINN-kode>&funnel=recommerce` ("Velg produkter")

"Nesten ferdig! Velg den pakken som passer best for deg.": three `w-radio`, each in a `label`
inside a `w-card`, none chosen at first ("Ingenting er valgt", "Totalbeløp 0 kr"):

| Package | Price  | What                                                            |
| ------- | ------ | --------------------------------------------------------------- |
| Basis   | Gratis | "Vanlig annonse", 365 days, notice to people who watch for such |
| Pluss   | 19 kr  | plus top of the result list for 7 days                          |
| Premium | 29 kr  | plus more room among recommended ads                            |

So a private Torget ad costs nothing. The button under them is "Gå til betaling"; with it the
ad is ordered, i.e. published. Not clicked. With "Basis" ticked (Totalbeløp 0 kr) the same
button reads "Publiser annonsen" (seen in a test window, not clicked).

These `w-radio` have no input in their shadow root (only `part=control`): each sits hidden in a
`label` with the package's name as `h3`, next to a `w-button` "Mer informasjon om …". A
`.click()` on the `w-radio` of the label whose `h3` is "Basis" ticks it; "Totalbeløp" stays
"0 kr" (tried on both test drafts).

## What the app can do with this

- One draft per offer: make it with a click on the Torget card of the start page, keep the
  FINN-kode from the address it lands on, open `/recommerce/create/<FINN-kode>` for every
  later fill.
- Page 1: pictures, then FINN's assistant for category and category fields only (Overskrift,
  Beskrivelse, Pris unticked), then title, text, price, Tilstand typed by the app. With fewer
  than three pictures there is no assistant: the category is mine to choose.
- Pages 2 and 3 come when I click "Gå videre" myself; the app can set its part as each loads
  (the package size or "Jeg kan ikke sende varen"; "Basis").
- The cookie banner: wait until `html` has no `sp-message-open`, as with Kleinanzeigen.

## Seen in the app (end-to-end run, 2026-12-06)

The built app as a test instance on the spike's profile (logged-in `persist:finn`), driven over
the DevTools protocol; nothing was published:

- The login window lands on the start page and closes itself.
- "Legg ut på finn.no" clicked the Torget card; FINN made draft 482430535, the offer kept its
  FINN-kode and the app's view showed it.
- Page 1 filled: 7 pictures, category and Størrelse from the assistant, title, text with the
  fixed lines, price, Tilstand.
- After my own "Gå videre": page 2 got "Liten" resp. "Jeg kan ikke sende varen", page 3
  "Basis".
- A second fill from the app opened the same draft, kept pictures and category and replaced the
  text.
- The `finn:` lines of every address the window went to are in the log.
- The logged-in check from the main process answered false for a logged-in session: it read
  `response.url`, which `session.fetch` leaves empty (see Login); fixed since.

## Not seen yet

- "Publiser annonsen" with Basis: whether there is one more page, the page after publishing and
  whether its address carries the FINN-kode. To be read off the first real ad.
- Fiks ferdig beyond the choice of a size: name, phone and address filled, "Husk meg til neste
  gang" on a second ad.
- `/recommerce/create/<FINN-kode>` for an ad that is online (the `editMode` in the addresses
  suggests the same pages edit it).
- "Se forhåndsvisning", a session after days, the banner coming up inside the form.

## How it was driven

A bare Electron main script opening the window with `--remote-debugging-port`, and a Node
script speaking the DevTools protocol over its WebSocket: `Runtime.evaluate` for reading and
clicking, `Input.insertText` for typed text, `DOM.setFileInputFiles` for the pictures,
`Emulation.setFocusEmulationEnabled` so the page acts as focused. In the app the same are
`webContents.executeJavaScript`, `webContents.insertText` and `webContents.debugger`
(src/main/kleinanzeigen.ts). The page fillings of src/main/finn.ts were tried the same way: the
module loaded through Vite's `ssrLoadModule` with a stand-in for `electron` whose `WebContents`
sends `executeJavaScript`, `insertText` and `debugger.sendCommand` over the protocol to this
window. Reaching into a component:

```js
const field = (label) =>
  [...document.querySelectorAll('form w-textfield, form w-textarea, form w-select')].find(
    (el) => (el.getAttribute('label') ?? el.getAttribute('aria-label')) === label
  )
field('Tilstand').shadowRoot.querySelector('select') // the real control
```
