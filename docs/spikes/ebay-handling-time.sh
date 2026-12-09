#!/usr/bin/env sh
# Handling time (DispatchTimeMax) of a listing that is on eBay (docs/reqs.txt Id 41).
#
#   EBAY_ACCESS_TOKEN=... sh docs/spikes/ebay-handling-time.sh get <item id> [sandbox|production]
#   EBAY_ACCESS_TOKEN=... sh docs/spikes/ebay-handling-time.sh set <item id> <days> [sandbox|production] [verify]
#
# The token is a user access token of that environment (sandbox: EBAY_SANDBOX_ACCESS_TOKEN from
# docs/spikes/ebay-auth.sh). It is never printed.
# "set" sends the handling time together with the shipping options eBay has for the listing
# now: with the handling time alone ReviseItem answered Success and changed nothing (sandbox,
# 2026-12-09, see docs/spikes/ebay-api.md). It then reads the value back. "verify" adds
# VerifyOnly: eBay checks the request and changes nothing.
# "set" against production changes a real listing: only Jan runs that.
set -eu
cmd=${1:-}; item=${2:-}
[ -n "$cmd" ] && [ -n "$item" ] || { sed -n '2,13p' "$0"; exit 1; }
call() { # <CallName> <xml>
  curl -s "$host/ws/api.dll" \
    -H "X-EBAY-API-IAF-TOKEN: $EBAY_ACCESS_TOKEN" -H 'X-EBAY-API-SITEID: 77' \
    -H 'X-EBAY-API-COMPATIBILITY-LEVEL: 1365' -H "X-EBAY-API-CALL-NAME: $1" \
    -H 'Content-Type: text/xml' --data "$2"
}
NS='xmlns="urn:ebay:apis:eBLBaseComponents"'
get_item() {
  call GetItem "<?xml version=\"1.0\" encoding=\"utf-8\"?><GetItemRequest $NS><ItemID>$item</ItemID><DetailLevel>ReturnAll</DetailLevel></GetItemRequest>"
}
# From a GetItem answer: "show" prints what matters, "shipping" the ShippingDetails to send back.
pick() {
  python3 -c '
import sys, re
x = sys.stdin.read()
one = lambda t: (re.search("<%s[^>]*>([^<]*)</%s>" % (t, t), x) or [None, ""])[1]
options = re.findall("<ShippingServiceOptions>(.*?)</ShippingServiceOptions>", x, re.S)
field = lambda o, t: (re.search("<%s[^>]*>([^<]*)</%s>" % (t, t), o) or [None, ""])[1]
if sys.argv[1] == "show":
    print("Ack", one("Ack"), "| status", one("ListingStatus"), "| type", one("ListingType"),
          "| bids", one("BidCount"), "| ends", one("EndTime"))
    for m in re.findall("<LongMessage>([^<]*)</LongMessage>", x): print("  eBay:", m)
    print("handling time (business days):", one("DispatchTimeMax"))
    for o in options: print("  ", field(o, "ShippingService"), field(o, "ShippingServiceCost"))
else:
    print("<ShippingDetails><ShippingType>%s</ShippingType>%s</ShippingDetails>" % (one("ShippingType"), "".join(
        "<ShippingServiceOptions><ShippingServicePriority>%s</ShippingServicePriority><ShippingService>%s</ShippingService><ShippingServiceCost>%s</ShippingServiceCost></ShippingServiceOptions>"
        % (field(o, "ShippingServicePriority"), field(o, "ShippingService"), field(o, "ShippingServiceCost")) for o in options)))
' "$1"
}
case "$cmd" in
  get)
    host=https://api.sandbox.ebay.com; [ "${3:-sandbox}" = production ] && host=https://api.ebay.com
    get_item | pick show
    ;;
  set)
    days=${3:?days}
    host=https://api.sandbox.ebay.com; [ "${4:-sandbox}" = production ] && host=https://api.ebay.com
    only=''; [ "${5:-}" = verify ] && only='<VerifyOnly>true</VerifyOnly>'
    shipping=$(get_item | pick shipping)
    call ReviseItem "<?xml version=\"1.0\" encoding=\"utf-8\"?><ReviseItemRequest $NS>$only<ErrorLanguage>de_DE</ErrorLanguage><Item><ItemID>$item</ItemID><DispatchTimeMax>$days</DispatchTimeMax>$shipping</Item></ReviseItemRequest>" |
      python3 -c '
import sys, re
x = sys.stdin.read()
print("ReviseItem Ack", (re.search("<Ack>([^<]*)", x) or [None, "?"])[1])
for code, sev in re.findall("<ErrorCode>([^<]*)</ErrorCode>[^<]*<SeverityCode>([^<]*)", x): print("  ", sev, code)
for m in re.findall("<ShortMessage>([^<]*)", x): print("  eBay:", m)'
    get_item | pick show
    ;;
  *) sed -n '2,13p' "$0"; exit 1 ;;
esac
