# Spike: eBay API for creating listings (2026-10-27)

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
- Returns _active_ listings only. Sold prices need the Marketplace Insights API, which is limited
  release. So "comps" = cheapest active listings in the same condition.

## Auth

- OAuth 2.0 authorization code flow, user token with scope
  `https://api.ebay.com/oauth/api_scope/sell.inventory` (plus `sell.account` for policies).
- Refresh token lifetime 18 months; store in OS keychain.
- Sandbox: `https://api.sandbox.ebay.com`, `https://auth.sandbox.ebay.com`.

## curl snippets (sandbox)

```sh
# 1. application token (client credentials), for Browse API
curl -s -X POST https://api.sandbox.ebay.com/identity/v1/oauth2/token \
  -u "$EBAY_CLIENT_ID:$EBAY_CLIENT_SECRET" \
  -d 'grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope'

# 2. user consent URL (open in browser), then exchange the code
echo "https://auth.sandbox.ebay.com/oauth2/authorize?client_id=$EBAY_CLIENT_ID&response_type=code&redirect_uri=$EBAY_RUNAME&scope=https://api.ebay.com/oauth/api_scope/sell.inventory%20https://api.ebay.com/oauth/api_scope/sell.account"
curl -s -X POST https://api.sandbox.ebay.com/identity/v1/oauth2/token \
  -u "$EBAY_CLIENT_ID:$EBAY_CLIENT_SECRET" \
  -d "grant_type=authorization_code&code=$CODE&redirect_uri=$EBAY_RUNAME"

# 3. comps on ebay.de
curl -s "https://api.sandbox.ebay.com/buy/browse/v1/item_summary/search?q=Bosch%20Akkuschrauber&filter=conditionIds:%7B3000%7D&sort=price&limit=10" \
  -H "Authorization: Bearer $APP_TOKEN" -H "X-EBAY-C-MARKETPLACE-ID: EBAY_DE"

# 4. create offer (unpublished)
curl -s -X POST https://api.sandbox.ebay.com/sell/inventory/v1/offer \
  -H "Authorization: Bearer $USER_TOKEN" -H "Content-Type: application/json" \
  -H "Content-Language: de-DE" -d @offer.json

# 5. fees, then publish
curl -s -X POST https://api.sandbox.ebay.com/sell/inventory/v1/offer/get_listing_fees \
  -H "Authorization: Bearer $USER_TOKEN" -H "Content-Type: application/json" -d "{\"offers\":[{\"offerId\":\"$OFFER_ID\"}]}"
curl -s -X POST "https://api.sandbox.ebay.com/sell/inventory/v1/offer/$OFFER_ID/publish" \
  -H "Authorization: Bearer $USER_TOKEN"
```

Not executed yet: needs an eBay developer account with sandbox keys (see open points in reqs.txt).

## Open points

- Sofort-Kaufen on auctions: not a field in Inventory API offers. Check whether it is available via
  the Trading API only; if so, decide auction-only vs. Trading API.
- Picture upload path (Media API vs. Trading API `UploadSiteHostedPictures`).
- Confirm business policies are enabled for the private seller account (Inventory API requires them).
