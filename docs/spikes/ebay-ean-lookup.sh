#!/usr/bin/env sh
# What does ebay.de know about a product number (EAN/UPC)? Reads the production keys from .env
# (never prints them) and uses the application token, no user login.
#
#   sh docs/spikes/ebay-ean-lookup.sh 4061459079890
#
# Findings 2026-11-29 with the EAN of an ALDI own-brand lamp (Casalux):
# - Browse API search with q=<EAN> finds the listings that mention the number (2 hits, with
#   title and price). This is what the app uses (Id 31).
# - The same search with the gtin=<EAN> filter finds nothing: sellers rarely set the field.
# - Free product databases know nothing about it: api.upcitemdb.com (trial, total 0) and
#   opengtindb.org (error 5 with the public test id).
set -eu
cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a
EAN="${1:?usage: ebay-ean-lookup.sh <EAN>}"
TOKEN=$(curl -s -X POST https://api.ebay.com/identity/v1/oauth2/token \
  -u "$EBAY_PROD_CLIENT_ID:$EBAY_PROD_CLIENT_SECRET" \
  --data-urlencode grant_type=client_credentials \
  --data-urlencode 'scope=https://api.ebay.com/oauth/api_scope' |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')
for param in q gtin; do
  echo "--- item_summary/search?$param=$EAN"
  curl -s -G https://api.ebay.com/buy/browse/v1/item_summary/search \
    --data-urlencode "$param=$EAN" --data-urlencode limit=5 \
    -H "Authorization: Bearer $TOKEN" -H 'X-EBAY-C-MARKETPLACE-ID: EBAY_DE' |
    python3 -c '
import json,sys
d=json.load(sys.stdin)
print("total:", d.get("total"))
for i in d.get("itemSummaries", []): print(" -", i["title"], "|", i.get("price", {}).get("value"), i.get("price", {}).get("currency"))'
done
