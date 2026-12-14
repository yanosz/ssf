# Spike: eBay API for creating listings (2026-10-27)

Reading note: this is a dated log, kept for the calls and eBay's answers. Where it ended up:
the app lists with the Trading API (section "Trading API for listing creation"), not the
Inventory API, and uses no business policies and no account setup (docs/reqs.txt Ids 9, 10).

Question: can the app create a _draft_ on eBay via the Sell Listing API (`createItemDraft`) and open
it in the browser for review on ebay.de?

## Result: no. Use the Inventory API and publish from the app.

Evidence, gathered with curl against developer.ebay.com:

- `https://developer.ebay.com/api-docs/sell/listing/...` (overview and `createItemDraft`) -> HTTP 404.
- `https://developer.ebay.com/develop/api/spec/listing_api.json` -> HTTP 404, while
  `inventory_api.json`, `browse_api.json`, `marketing_api.json` -> HTTP 200.
- Third-party connector docs describe the Listing API as "limited release, beta, available only to
  select developers approved by eBay business units". It was never a public API for individuals.
- eBay developer forums: there is no general API that creates Seller Hub drafts. Trading API
  `AddItem` and Inventory API offers both go live on publish.

So a private developer account cannot create eBay drafts. The closest fit is the Inventory API:

| Need (reqs.txt)               | Inventory API 1.18.8                                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Marketplace ebay.de           | `marketplaceId: EBAY_DE` (in MarketplaceEnum)                                                                                |
| Auction, start price          | `format: AUCTION`, `pricingSummary.auctionStartPrice`                                                                        |
| Sofort-Kaufen on auction      | not in Inventory API offers (see open points)                                                                                |
| Duration chosen by user       | `listingDuration`: DAYS_1, 3, 5, 7, 10 (enum also has 21, 30 for special categories; GTC for fixed price)                    |
| Scheduled start               | `listingStartDate` (UTC)                                                                                                     |
| Best offer                    | `listingPolicies.bestOfferTerms`                                                                                             |
| Pickup, shipping, no returns  | business policies: fulfillment (local pickup + DHL services), payment, return (no returns) via Account API, referenced by id |
| Fee preview before going live | `POST /offer/get_listing_fees`                                                                                               |
| Go live                       | `POST /offer/{offerId}/publish` -> returns `listingId`                                                                       |
| Item location                 | `merchantLocationKey` -> one inventory location (my address) created once                                                    |

Flow: `createOrReplaceInventoryItem(sku)` (pictures as URLs, condition, aspects) ->
`createOffer` (unpublished, fully editable, this is our "draft") -> `getListingFees` ->
user confirms in the app's Summary step -> `publishOffer` -> open
`https://www.ebay.de/itm/{listingId}` in the system browser. Changes after publish are done on
ebay.de or via `updateOffer`.

Consequence for the wizard: the review step in the app is the real review. Publishing makes the
listing live immediately. Pictures must be reachable by URL (eBay picture URL; upload via the
Trading API `UploadSiteHostedPictures` or Media API, to be checked in the next spike).

## Price comparison (Browse API)

- `GET /buy/browse/v1/item_summary/search?q=...&filter=conditionIds:{...}&sort=price`
  with header `X-EBAY-C-MARKETPLACE-ID: EBAY_DE`. Scope `https://api.ebay.com/oauth/api_scope`
  via client-credentials token (no user login).
- `sort=price` orders by item price plus shipping, not by `price` alone. Each summary carries
  `shippingOptions[].shippingCost` (`{value, currency}`, `0.00` for free shipping), with or
  without a delivery location in `X-EBAY-C-ENDUSERCTX` (checked in production, 2026-12-01).
- Returns _active_ listings only. Sold prices need the Marketplace Insights API, which is limited
  release. So "comps" = cheapest active listings in the same condition.

## Auth

- OAuth 2.0 authorization code flow, user token with scope
  `https://api.ebay.com/oauth/api_scope/sell.inventory` (plus `sell.account` for policies).
- Refresh token lifetime 18 months; store in OS keychain.
- Sandbox: `https://api.sandbox.ebay.com`, `https://auth.sandbox.ebay.com`.

## Listing flow executed end to end in the sandbox (2026-10-28)

Done with the test user's token (see `ebay-auth.sh`). Result: a scheduled 7-day auction,
listing id 110591468083, start 2026-10-29T11:47Z, not visible to the Browse API before the start.

Findings that change the plan:

- **Business policies**: a fresh account is "not eligible for Business Policy" (error 20403).
  `POST /sell/account/v1/program/opt_in {"programType":"SELLING_POLICY_MANAGEMENT"}` fixes it
  instantly. Payment policy (empty, managed payments) and return policy (`returnsAccepted:false`)
  are trivial.
- **DHL in a fulfillment policy is rejected** in the sandbox ("Please select a valid shipping
  service") for every `DE_DHL*` code, although `GeteBayDetails` lists them as valid for selling.
  `DE_HermesPaket` and a pickup-only policy (`localPickup:true`, no shipping options) work.
  DHL services have `DimensionsRequired=true`; possibly the policy API cannot carry that. To be
  re-checked in production; fallback is to create/edit the policy once by hand on ebay.de and let
  the app just reference policy ids.
- **Fee preview** (`get_listing_fees`) rejects auctions: "nur FixedPriceItem und
  StoresFixedPrice". Dropped (KISS; Jan sees the fees on ebay.de before the auction starts).
- **Auction offers** must not contain `availableQuantity` (error 25762).
- **Conditions are category specific**: `get_item_condition_policies` for 184655 allows only
  1000 Neu, 1500 Neu: Sonstige, 3000 Gebraucht, 7000 defekt. In the Inventory API 3000 is
  `USED_EXCELLENT`; `USED_GOOD` (5000) was rejected. The app must read the allowed conditions per
  category and offer only those.
- **Required aspects**: publish fails with "Das Artikelmerkmal Batterie inklusive fehlt".
  `get_item_aspects_for_category` lists required ones (here: Marke, Batterie inklusive, Spannung)
  with allowed values. The AI must fill required aspects; the app validates before publishing.
  Production, 2026-11-29: category 185 (Software > Web & Desktop Publishing) has 19 aspects,
  48 kB with `Accept-Language: de-DE`; required Marke (609 values) and Produktart (79), both
  FREE_TEXT, so the values are examples. Values may contain commas ("Apple Mac OS X 10.5,
  Leopard"). Built in the app, see docs/reqs.txt Id 5.
- **listingStartDate limits** (tested 2026-10-28): a date in the past is rejected when creating
  the offer (error 25752 "listingStartDate provided is invalid"); publish with a start more than
  21 days ahead fails (error 25016 "zu weit in der Zukunft"); 21 days works (listing
  110591468100). So a listing that "never goes online" is impossible; the longest parking time
  is three weeks.
- **publish needs a body**: `POST .../publish` without `-d ''` gets HTTP 411 from the edge.
- **Category suggestions**: `get_category_suggestions?q=Akkuschrauber` (tree 77 = ebay.de)
  returns good leaf categories; usable to map the AI's category proposal to an id.
- **Browse API comps** work with the app token (4 sandbox results for "Akkuschrauber").
- `sellerRegistrationCompleted:false` on the test user did not block publishing.
- Published offer: `status PUBLISHED`, `listing.listingStatus ACTIVE` even though the start is in
  the future; Trading API `GetItem` shows `StartTime` tomorrow. Visibility in Seller Hub
  "Geplant" and editability there: to be confirmed by Jan on www.sandbox.ebay.de.

Sandbox objects created: location `home`, policies 6263833000 (payment), 6263834000 (return),
6263835000 (Hermes), 6263836000 (pickup only), inventory item `SSF-SPIKE-001`, offer 11981886010.

## Trading API for listing creation (2026-10-28)

The Inventory API has no Sofort-Kaufen for auctions (PricingSummary: auctionStartPrice,
auctionReservePrice, price for fixed price only). Jan always lists auction + Sofort-Kaufen, so the
listing is created with the Trading API. Verified with `VerifyAddItem` (validates, creates
nothing) against the sandbox, both `Ack=Success`:

- Chinese (auction) listing, `StartPrice` 9, `BuyItNowPrice` 19, `ListingDuration` Days_7,
  `ScheduleTime` +2 days, `ConditionID` 3000, `ItemSpecifics`, `PictureDetails/PictureURL`,
  `SellerProfiles` with payment + return policy ids.
- Same with inline `ShippingDetails` (`DE_DHLPaket` 7.69 EUR + `DE_Pickup` 0 EUR, ShippingType
  Flat) and `DispatchTimeMax` 5 instead of a shipping policy: accepted, so the DHL policy problem
  is moot.
- `GeteBayDetails DispatchTimeMaxDetails` for site 77: 0, 1, 2, 3, 4, 5, 6, 7, 10, 15, 20, 30
  (and an odd 40).

Rules to remember: BuyItNowPrice must be at least 30 % above StartPrice; description is HTML,
XML-escaped inside the request; the OAuth user token goes into `X-EBAY-API-IAF-TOKEN`.

## curl snippets (sandbox)

Tokens: `sh docs/spikes/ebay-auth.sh` (url / code / refresh / whoami); `A="Authorization: Bearer $EBAY_SANDBOX_ACCESS_TOKEN"`.

```sh
# application token (client credentials), for Browse and Taxonomy APIs
curl -s -X POST https://api.sandbox.ebay.com/identity/v1/oauth2/token \
  -u "$EBAY_SANDBOX_CLIENT_ID:$EBAY_SANDBOX_CLIENT_SECRET" \
  -d 'grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope'

# comps on ebay.de (active listings only)
curl -s "https://api.sandbox.ebay.com/buy/browse/v1/item_summary/search?q=Akkuschrauber&sort=price&limit=10" \
  -H "Authorization: Bearer $APP_TOKEN" -H "X-EBAY-C-MARKETPLACE-ID: EBAY_DE"

# category id, allowed conditions, required aspects
curl -s "https://api.sandbox.ebay.com/commerce/taxonomy/v1/category_tree/77/get_category_suggestions?q=Akkuschrauber" -H "Authorization: Bearer $APP_TOKEN"
curl -s "https://api.sandbox.ebay.com/sell/metadata/v1/marketplace/EBAY_DE/get_item_condition_policies?filter=categoryIds:%7B184655%7D" -H "$A"
curl -s "https://api.sandbox.ebay.com/commerce/taxonomy/v1/category_tree/77/get_item_aspects_for_category?category_id=184655" -H "Authorization: Bearer $APP_TOKEN"

# one-time account setup
curl -s -X POST https://api.sandbox.ebay.com/sell/account/v1/program/opt_in -H "$A" -H "Content-Type: application/json" -d '{"programType":"SELLING_POLICY_MANAGEMENT"}'
curl -s -X POST https://api.sandbox.ebay.com/sell/inventory/v1/location/home -H "$A" -H "Content-Type: application/json" \
  -d '{"location":{"address":{"addressLine1":"Musterstraße 1","city":"Berlin","postalCode":"10115","country":"DE"}},"locationTypes":["WAREHOUSE"],"name":"Zuhause","merchantLocationStatus":"ENABLED"}'
curl -s -X POST https://api.sandbox.ebay.com/sell/account/v1/payment_policy -H "$A" -H "Content-Type: application/json" \
  -d '{"name":"SSF Zahlung","marketplaceId":"EBAY_DE","categoryTypes":[{"name":"ALL_EXCLUDING_MOTORS_VEHICLES"}]}'
curl -s -X POST https://api.sandbox.ebay.com/sell/account/v1/return_policy -H "$A" -H "Content-Type: application/json" \
  -d '{"name":"SSF keine Rücknahme","marketplaceId":"EBAY_DE","categoryTypes":[{"name":"ALL_EXCLUDING_MOTORS_VEHICLES"}],"returnsAccepted":false}'
curl -s -X POST https://api.sandbox.ebay.com/sell/account/v1/fulfillment_policy -H "$A" -H "Content-Type: application/json" \
  -d '{"name":"SSF Abholung","marketplaceId":"EBAY_DE","categoryTypes":[{"name":"ALL_EXCLUDING_MOTORS_VEHICLES"}],"handlingTime":{"value":3,"unit":"DAY"},"localPickup":true,"shippingOptions":[]}'

# inventory item (PUT replaces the whole item), then scheduled auction offer, then publish
curl -s -X PUT https://api.sandbox.ebay.com/sell/inventory/v1/inventory_item/SSF-SPIKE-001 -H "$A" -H "Content-Type: application/json" -H "Content-Language: de-DE" \
  -d '{"availability":{"shipToLocationAvailability":{"quantity":1}},"condition":"USED_EXCELLENT","conditionDescription":"Akku hält noch ca. 30 Minuten.","product":{"title":"Bosch IXO Akkuschrauber mit Ladegerät, gebraucht","description":"<p>...</p>","aspects":{"Marke":["Bosch"],"Batterie inklusive":["Ja"],"Spannung":["3,6 V"]},"imageUrls":["https://picsum.photos/seed/ssf/800/600.jpg"]},"packageWeightAndSize":{"dimensions":{"height":10,"length":25,"width":20,"unit":"CENTIMETER"},"weight":{"value":1,"unit":"KILOGRAM"}}}'
curl -s -X POST https://api.sandbox.ebay.com/sell/inventory/v1/offer -H "$A" -H "Content-Type: application/json" -H "Content-Language: de-DE" \
  -d '{"sku":"SSF-SPIKE-001","marketplaceId":"EBAY_DE","format":"AUCTION","listingDuration":"DAYS_7","listingStartDate":"2026-10-29T11:47:00.000Z","categoryId":"184655","merchantLocationKey":"home","pricingSummary":{"auctionStartPrice":{"value":"9.00","currency":"EUR"}},"listingPolicies":{"fulfillmentPolicyId":"6263835000","paymentPolicyId":"6263833000","returnPolicyId":"6263834000"},"listingDescription":"<p>...</p>"}'
curl -s -X POST "https://api.sandbox.ebay.com/sell/inventory/v1/offer/$OFFER_ID/publish" -H "$A" -H "Content-Type: application/json" -d ''
curl -s "https://api.sandbox.ebay.com/sell/inventory/v1/offer/$OFFER_ID" -H "$A"

# Trading API (XML) still useful for: shipping service list, GetItem with StartTime
curl -s -X POST https://api.sandbox.ebay.com/ws/api.dll -H "X-EBAY-API-IAF-TOKEN: $EBAY_SANDBOX_ACCESS_TOKEN" \
  -H "X-EBAY-API-SITEID: 77" -H "X-EBAY-API-COMPATIBILITY-LEVEL: 1365" -H "X-EBAY-API-CALL-NAME: GeteBayDetails" -H "Content-Type: text/xml" \
  -d '<?xml version="1.0" encoding="utf-8"?><GeteBayDetailsRequest xmlns="urn:ebay:apis:eBLBaseComponents"><DetailName>ShippingServiceDetails</DetailName></GeteBayDetailsRequest>'
```

## Open points

- DHL shipping service in a fulfillment policy (rejected in sandbox, see above).
- Sofort-Kaufen on auctions: not a field in Inventory API offers. Check whether it is available via
  the Trading API only; if so, decide auction-only vs. Trading API.
- Picture upload path (Media API vs. Trading API `UploadSiteHostedPictures`); the spike used a
  public placeholder URL.
- Confirm on www.sandbox.ebay.de that the scheduled listing is shown under "Geplant" and editable.

## Preisvorschlag / Best Offer (2026-11-30)

Which categories allow it (application token, no user login):

```sh
curl -s --compressed "https://api.ebay.com/sell/metadata/v1/marketplace/EBAY_DE/get_negotiated_price_policies" \
  -H "Authorization: Bearer $APP_TOKEN" -H "Accept-Encoding: gzip"
```

A category that allows it is listed with `bestOfferAutoAcceptEnabled`, `bestOfferAutoDeclineEnabled`
and `bestOfferCounterEnabled`: 14,917 entries for ebay.de, 95 of them with all three `false`.

In the Trading API `AddItem`:

```xml
<BestOfferDetails><BestOfferEnabled>true</BestOfferEnabled></BestOfferDetails>
<ListingDetails><MinimumBestOfferPrice>5.00</MinimumBestOfferPrice></ListingDetails>
```

`VerifyAddItem` on ebay.de: an auction (`Chinese`) with `BuyItNowPrice` and `BestOfferEnabled` fails
with error 21919483; without `BuyItNowPrice` it passes. `MinimumBestOfferPrice` (declined by eBay
below it) is accepted at and above the start price. That was the first design (auction with
Preisvorschlag); since 2026-12-01 Preisvorschlag is a fixed-price listing, see below and
docs/reqs.txt Id 34.

## Fixed price with Preisvorschlag (2026-12-01)

Question: can my private account list a fixed-price item with Best Offer on ebay.de, with which
duration, with the scheduled start, and what are the rules for the minimum? All in production.

Listing durations per format and category (application token). The Trading call
`GetCategoryFeatures` is gone (HTTP 410, empty body); the Metadata API has the answer:

```sh
curl -s --compressed "https://api.ebay.com/sell/metadata/v1/marketplace/EBAY_DE/get_listing_type_policies?filter=categoryIds:%7B617%7C183448%7D" \
  -H "Authorization: Bearer $APP_TOKEN" -H "Accept-Encoding: gzip"
```

Without the filter: 14,917 categories, every one with `FIXED_PRICE_ITEM: ["GTC"]` and
`AUCTION: ["DAYS_3","DAYS_5","DAYS_7","DAYS_10"]`. (`Days_1` is not in that list, but VerifyAddItem
takes a one-day auction without a warning.) `get_negotiated_price_policies` for five of my
categories: auto accept, auto decline and counter offers all enabled.

The listing, validated with `VerifyAddItem` (creates nothing; never `AddItem` for a test). The
body is what the app builds (`buildAddItemXml` in src/shared/ebay/addItem.ts) for the I Robot DVD
offer, category 617; `$TOKEN` is the OAuth user access token:

```sh
curl -s -X POST https://api.ebay.com/ws/api.dll -H "X-EBAY-API-IAF-TOKEN: $TOKEN" \
  -H "X-EBAY-API-SITEID: 77" -H "X-EBAY-API-COMPATIBILITY-LEVEL: 1365" \
  -H "X-EBAY-API-CALL-NAME: VerifyAddItem" -H "Content-Type: text/xml" --data-binary @verify.xml
```

```xml
<StartPrice>3.00</StartPrice>
<BestOfferDetails><BestOfferEnabled>true</BestOfferEnabled></BestOfferDetails>
<ListingDetails><MinimumBestOfferPrice>1.00</MinimumBestOfferPrice></ListingDetails>
<ListingType>FixedPriceItem</ListingType><Quantity>1</Quantity>
<ListingDuration>GTC</ListingDuration>
<ScheduleTime>2026-12-22T10:51:00.000Z</ScheduleTime>
```

| Variant                                              | Answer                                                                                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| as above (price 3, minimum 1, scheduled +21 days)    | `Ack=Warning`: 21917236 (payouts may be held) and 21920376 "Verkaufsprovision erlassen", the same two as for an auction; InsertionFee 0.50 EUR |
| without `ScheduleTime`                               | same                                                                                                                                           |
| without `ListingDetails` (no minimum)                | same: the minimum is optional                                                                                                                  |
| minimum 3.00 (= price) or 5.00 (above)               | `Failure`, error 22003 "Der Betrag für die automatische Ablehnung darf nicht größer oder gleich dem Betrag des Sofort-Kaufen-Preises sein."    |
| `ListingDuration` Days_10 or Days_30                 | passes with warning 21920214 "Als Dauer wird bei Festpreisangeboten nur „Bis auf Widerruf“ unterstützt"; eBay sets GTC itself                  |
| without `Quantity`                                   | passes; the app sends 1 anyway                                                                                                                 |
| plus `<BestOfferAutoAcceptPrice>2.50</…>`            | passes (in `ListingDetails`); not used by the app                                                                                              |
| without `BestOfferDetails` (plain fixed price)       | passes                                                                                                                                         |
| the Lego mask (183448), the trisuit (2918)           | pass (the trisuit with the extra warning 21920277, item specifics renamed)                                                                     |
| auction, start 1, Sofort-Kaufen 3, Days_10 or Days_1 | passes, InsertionFee 0.50 EUR as before                                                                                                        |

So `AddItem` takes `FixedPriceItem`; `AddFixedPriceItem` is not needed for a single item. eBay's
help page for sellers (https://www.ebay.de/help/selling/listings/selling-buy-now/preisvorschlge-fr-verkufer?id=4144,
read 2026-12-01): Preisvorschlag belongs to the "Festpreisformat" with an optional "Mindestbetrag"
and an optional amount for automatic acceptance; I have 24 hours to answer a proposal; not
available on auctions with a Sofort-Kaufen price; most buyers need not pay at once when proposing.

What an existing listing is (read-only), used to check what the Lego offer was on eBay:

```sh
curl -s -X POST https://api.ebay.com/ws/api.dll -H "X-EBAY-API-IAF-TOKEN: $TOKEN" \
  -H "X-EBAY-API-SITEID: 77" -H "X-EBAY-API-COMPATIBILITY-LEVEL: 1365" \
  -H "X-EBAY-API-CALL-NAME: GetItem" -H "Content-Type: text/xml" \
  -d '<?xml version="1.0" encoding="utf-8"?><GetItemRequest xmlns="urn:ebay:apis:eBLBaseComponents"><ItemID>147705075636</ItemID></GetItemRequest>'
```

Answer: `ListingType` Chinese, `StartPrice` 5.0, `BuyItNowPrice` 20.0, no `BestOfferEnabled`,
`ListingStatus` Completed, `EndingReason` NotAvailable.

Not done: a real fixed-price listing (`AddItem`), so the Preisvorschlag button on ebay.de and an
incoming proposal are unseen.

## Handling time of a listing that is on eBay (2026-12-09)

Question (docs/reqs.txt Id 41): can the app change `DispatchTimeMax` of a listing after it was
created? Sandbox, site 77, three listings made with `AddItem` the way the app makes them (inline
`ShippingDetails` with `DE_DHLPaket` 7.69 and `DE_Pickup`, `DispatchTimeMax` 5): a scheduled
auction (start in 3 days), a running auction with Sofort-Kaufen (3 days), a running fixed price
with Preisvorschlag. Calls: `docs/spikes/ebay-handling-time.sh`.

| call                                                                     | answer                                                                     |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `GetItem` with `OutputSelector` DispatchTimeMax, EndTime, BidCount, …    | all three, the scheduled one too: `DispatchTimeMax` 5                      |
| `ReviseItem`, `Item` = `ItemID` + `DispatchTimeMax` only                 | `Ack` Success, no warning, and **nothing changes**: `GetItem` still says 5 |
| the same with 8, a value ebay.de does not allow                          | `Ack` Success as well, still 5: the field is not even looked at            |
| `ReviseItem`, `ItemID` + `DispatchTimeMax` + the whole `ShippingDetails` | changed, read back with `GetItem`; shipping services and prices unchanged  |
| … on the scheduled auction (5 -> 2)                                      | changed; `StartTime` stays                                                 |
| … on the running auction without bids, shorter (1) and longer (10)       | both changed                                                               |
| … on the running fixed price: 2, 0, 3                                    | changed                                                                    |
| … with 8                                                                 | `Failure`, error 23102 "Ungültige Bearbeitungszeit"                        |
| … with `<VerifyOnly>true</VerifyOnly>`                                   | `Ack` as for the real call, nothing changes                                |

So: send the handling time together with the shipping options, and read the value back with
`GetItem`, because `Success` alone proves nothing. `ShippingDetails` rebuilt from `GetItem`'s
answer (`ShippingType`, and per option priority, service, cost) is accepted.

The sandbox user is in eBay's Rahmenbedingungen programme (every call warns 21919456, and each
`ReviseItem` that works maps the shipping to a new policy, warning 21920361 "Pauschal:
DE_DHLPaket EUR 7,69, 2 Unternehmen"). There the handling time lives in the shipping policy,
which may be why the field alone is ignored. Jan's real account is out of the programme (Id 10):
whether the field alone would do there is not known, and not needed with the rule above.

Not tried: an auction with bids (needs a second sandbox user) and an auction in its last 12
hours; eBay restricts revising in both cases (title, description, duration are named in its
documentation, the handling time is not). Nothing in production.

The three listings were ended with `EndItem` afterwards.
