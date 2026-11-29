# Kleinanzeigen: filling "Anzeige aufgeben" from an Electron window (spike 2026-11-29)

No API. Checked on the real site with a logged-in account; nothing was submitted.

## Window

- `session.fromPartition('persist:…')` with the user agent stripped of `Electron/…` and the app
  name (same as the eBay login window, `src/shared/userAgent.ts`).
- Load `https://www.kleinanzeigen.de/p-anzeige-aufgeben-schritt2.html`. Without a login it
  redirects to `login.kleinanzeigen.de/u/login/…`; after the login it comes back with
  `?login=success`. That return is the "logged in" signal.

## Form (React, ids were stable during the spike)

| What                                         | Element                                                                                                                                                                     | How                                                                                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title (max 65)                               | `#ad-title`                                                                                                                                                                 | focus, `webContents.insertText`, then blur: the blur triggers the category suggestion                                                                                        |
| Category                                     | `input[name="category-suggestions"]` (radio, value = category id)                                                                                                           | `.click()`; then the category's own fields appear (Art, Farbe, Zustand, Versand)                                                                                             |
| Description (plain text, max 4000)           | `#ad-description`                                                                                                                                                           | focus, `insertText`                                                                                                                                                          |
| Price                                        | `#ad-price-amount`                                                                                                                                                          | focus, `insertText`                                                                                                                                                          |
| Price type                                   | `#ad-price-type`, then `[role=option]` "Festpreis" / "VB" / "Zu verschenken"                                                                                                | `.click()` both; hidden `priceType` becomes `FIXED` / `NEGOTIABLE`                                                                                                           |
| Pictures (max 20, 12 MB each, JPEG/PNG/HEIC) | the only `input[type=file]`                                                                                                                                                 | `webContents.debugger`: `DOM.getDocument`, `DOM.querySelector`, `DOM.setFileInputFiles` with absolute paths; upload takes a few seconds, then hidden `adImages[n].url` exist |
| Pickup only                                  | `#ad-shipping-enabled-no`                                                                                                                                                   | `.click()`; "Direkt kaufen" and the shipping methods disappear                                                                                                               |
| Condition                                    | button with text "Zustand auswählen" opens a dialog (no `role=dialog`, it takes about a second) with radios `new` / `like_new` / `ok` / `alright`, then button "Bestätigen" | `.click()`                                                                                                                                                                   |
| PLZ, Ort, Name                               | `#ad-zip-code`, `#ad-city`, `#ad-name`                                                                                                                                      | prefilled from the account                                                                                                                                                   |
| Submit                                       | button "Anzeige aufgeben"                                                                                                                                                   | never by the app                                                                                                                                                             |

Setting `value` from script is not enough for the React fields; typed text via `insertText` is
taken. The field names of a category differ (`attributeMap[kueche_esszimmer.versand]` here), so
find them by id or label, not by name.

The cookie banner is `<dialog id="gdpr-banner" aria-modal="true">` with `#gdpr-banner-accept`
("Alle akzeptieren") and a link to decline, which goes to `/gdpr?redirectTo=…` and loads the
form again afterwards. It appeared 0.6 s after `did-finish-load` and takes the focus; typing
while it is open is lost.

A filled form sets `beforeunload`. Electron then cancels `window.close()` without any prompt,
which also blocks `app.quit()`; handle `will-prevent-unload` with `event.preventDefault()`.

`capturePage()` returns an old frame while the window is covered by another one; read the DOM
to check a result.
