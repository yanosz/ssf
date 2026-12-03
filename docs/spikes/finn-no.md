# finn.no: what can be known without a login (spike 2026-12-03)

Read with curl from the dev box, logged out. Nothing was posted. The ad form itself is behind
the login and has not been seen yet: that is the next spike (`finn-form.md`, with my account,
nothing submitted), in the way of `kleinanzeigen-form.md`.

```sh
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
get() { curl -sS -L -A "$UA" -H 'Accept-Language: nb-NO,nb;q=0.9' -w '%{http_code} %{url_effective}\n' -o "$2" "$1"; }
get https://www.finn.no/api/ api.html                              # 200, who gets the API
get https://www.finn.no/create-item/start start.html               # 200 after a redirect to /auth/login
get https://www.finn.no/vilkar/brukervilkar-finn terms.html        # 200
get https://www.finn.no/vilkar/annonseregler-for-finn rules.html   # 200
get https://www.finn.no/robots.txt robots.txt                      # 200
```

`hjelpesenter.finn.no` answers curl with 403 (bot protection, like eBay's sign-in): read the
help pages in a browser.

## No API for private sellers

`https://www.finn.no/api/`: "available to advertisers and business partners (e.g. real-estate
agents, car dealers, job advertisers)"; needed are a business relationship and an API key. "We
currently do not provide access to non-business parties". So, as with Kleinanzeigen: the app
fills FINN's own form in a window and I publish it myself.

## Where an ad starts

- "Ny annonse" in the header links to `https://www.finn.no/create-item/start`. Logged out it
  redirects to `https://www.finn.no/auth/login?redirectUrl=…` (app `login-webapp`, callback
  `/auth/loginCallback`); the account is a Vend account (FINN is part of Vend, formerly
  Schibsted Marketplaces).
- `/recommerce/create`, `/recommerce/forsale/create`, `/nyannonse`, `/fiksferdig` are 404.
- A published Torget ad is `https://www.finn.no/recommerce/forsale/item/<FINN-kode>`; the
  FINN-kode is a number (seen: 482269880) and is printed on the page ("FINN-kode: …").

## What a Torget ad consists of (one public ad page)

Category path (Torget > Sport og friluftsliv > Sykkelsport > Sykler), pictures, title, "Til
salgs", price in kr, "Tilstand: Pent brukt - I god stand", category attributes (here
"Sykkeltype: Elsykler", "Kjønn: Unisex"), free description, postal code and place ("4480
Kvinesdal"). The other Tilstand values, the limits (title, description, pictures), the category
suggestion and the shipping choice ("Fiks ferdig") have to be read off the form.

## Rules that shape the feature

Terms of use (`brukervilkar-finn`, read 2026-12-03):

- 6: "Bruk av automatiserte tjenester (roboter, spidere, indeksering m.m.) samt andre
  fremgangsmåter for systematisk eller regelmessig kopi av innholdet i FINNs kanaler er heller
  ikke tillatt uten eksplisitt skriftlig samtykke fra FINN." Copying is allowed for private use
  only. `robots.txt` opens with "Crawling FINN.no is prohibited unless you have written
  permission."
  - So: no comps fetched from finn.no by the app. Filling in my own ad, one per click of mine,
    published by me, collects nothing. The rest of risk is the same as with Kleinanzeigen: FINN
    removes ads and blocks accounts on its own judgement (15, 17).
- 7: use in a business needs a partner agreement. Not my case.

Ad rules (`annonseregler-for-finn`):

- 9.3 language: "Vi tillater annonser på norsk, svensk, dansk og engelsk […] Det er lurt å
  skrive på norsk siden de fleste søker på norsk. Unngå å bruke store bokstaver i overskriften,
  utover normal grammatisk bruk." German is not allowed, so the ad text must be Norwegian.
- 9.2: no e-mail addresses in title, description or pictures.
- 10: one ad per thing, in one category; a stopped ad is activated again, not created anew.
  So "einstellen" twice for the same offer must ask first.
- 12: no search words for other things; good keywords in the description are welcome. The eBay
  title rule "strongest selling points as keywords" must not become keyword stuffing.
- 13: no references to FINN's competitors (no "also on eBay" in the text).
- 14: the price must be real; "Hvis du er usikker på hva du kan forvente, lar du prisfeltet
  være tomt" (an empty price is allowed outside real estate and motor).

## Not known yet (needs the login)

- The form: its address after the start page, whether it starts with the pictures and proposes
  title and category from them, fields, ids, limits, how typed text is taken (React?), the
  Tilstand values, the category attributes, cookie banner.
- Shipping: "Fiks ferdig" (shipping and payment through FINN) against "må hentes"; what the form
  asks for (parcel size, carrier).
- What a private Torget ad costs, if anything.
- The page after publishing and where it carries the FINN-kode.
- Whether the login (Vend account, possibly BankID or a passkey) works in an Electron window.
