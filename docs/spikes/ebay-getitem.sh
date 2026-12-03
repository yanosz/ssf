#!/usr/bin/env sh
# GetItem for one listing (read-only): ListingStatus, QuantitySold, start and end.
#
#   EBAY_ACCESS_TOKEN=... sh docs/spikes/ebay-getitem.sh <item id> [sandbox|production]
#
# The token is a user access token of that environment (sandbox: EBAY_SANDBOX_ACCESS_TOKEN
# from docs/spikes/ebay-auth.sh). It is never printed.
# Answers seen in production, 2026-12-03 (docs/reqs.txt Id 9):
#   deleted by hand on ebay.de  Ack Failure, ErrorCode 17 "Artikel kann nicht aufgerufen werden."
#   ended without a sale        Ack Success, ListingStatus Completed, QuantitySold 0
#   running                     Ack Success, ListingStatus Active
set -eu
host=https://api.sandbox.ebay.com
[ "${2:-sandbox}" = production ] && host=https://api.ebay.com
curl -s "$host/ws/api.dll" \
  -H "X-EBAY-API-IAF-TOKEN: $EBAY_ACCESS_TOKEN" -H 'X-EBAY-API-SITEID: 77' \
  -H 'X-EBAY-API-COMPATIBILITY-LEVEL: 1365' -H 'X-EBAY-API-CALL-NAME: GetItem' \
  -H 'Content-Type: text/xml' \
  --data "<?xml version=\"1.0\" encoding=\"utf-8\"?><GetItemRequest xmlns=\"urn:ebay:apis:eBLBaseComponents\"><ItemID>$1</ItemID><OutputSelector>ListingStatus</OutputSelector><OutputSelector>QuantitySold</OutputSelector><OutputSelector>StartTime</OutputSelector><OutputSelector>EndTime</OutputSelector></GetItemRequest>"
echo
