#!/usr/bin/env sh
# eBay sandbox user login spike. Reads keys from .env (never prints them).
#
#   sh docs/spikes/ebay-auth.sh url           # print the consent URL, open it in a browser,
#                                             # log in with a SANDBOX TEST USER, accept
#   sh docs/spikes/ebay-auth.sh code '<code>' # exchange the code (5 min valid) for tokens;
#                                             # paste the "code" query parameter of the page
#                                             # eBay redirects to (URL-decoded or not, both work)
#   sh docs/spikes/ebay-auth.sh refresh       # get a fresh access token from the stored refresh token
#   sh docs/spikes/ebay-auth.sh whoami        # call the sandbox with the access token (privileges)
#
# Tokens are written to .env.tokens (git-ignored): EBAY_SANDBOX_REFRESH_TOKEN, EBAY_SANDBOX_ACCESS_TOKEN.
set -eu
cd "$(dirname "$0")/../.."
set -a; . ./.env; [ -f .env.tokens ] && . ./.env.tokens; set +a

API=https://api.sandbox.ebay.com
AUTH=https://auth.sandbox.ebay.com
SCOPES='https://api.ebay.com/oauth/api_scope https://api.ebay.com/oauth/api_scope/sell.inventory https://api.ebay.com/oauth/api_scope/sell.account'
urlencode() { printf '%s' "$1" | sed 's/:/%3A/g; s#/#%2F#g; s/ /%20/g; s/\^/%5E/g; s/#/%23/g; s/=/%3D/g'; }

save_tokens() {
  python3 -c '
import json,sys
t=json.load(sys.stdin)
if "error" in t: print(json.dumps(t)); sys.exit(1)
lines=["EBAY_SANDBOX_ACCESS_TOKEN="+t["access_token"]]
if "refresh_token" in t: lines.append("EBAY_SANDBOX_REFRESH_TOKEN="+t["refresh_token"])
else:
    import os; r=os.environ.get("EBAY_SANDBOX_REFRESH_TOKEN")
    if r: lines.append("EBAY_SANDBOX_REFRESH_TOKEN="+r)
open(".env.tokens","w").write("\n".join(lines)+"\n")
print("ok: access token valid %ss%s" % (t["expires_in"], ", refresh token valid %ss (18 months)" % t["refresh_token_expires_in"] if "refresh_token" in t else ""))
'
}

case "${1:-}" in
  url)
    echo "$AUTH/oauth2/authorize?client_id=$EBAY_SANDBOX_CLIENT_ID&response_type=code&redirect_uri=$EBAY_SANDBOX_RUNAME&scope=$(urlencode "$SCOPES")"
    ;;
  code)
    CODE=$(printf '%s' "$2" | python3 -c 'import sys,urllib.parse;print(urllib.parse.unquote(sys.stdin.read().strip()))')
    curl -s -X POST "$API/identity/v1/oauth2/token" -u "$EBAY_SANDBOX_CLIENT_ID:$EBAY_SANDBOX_CLIENT_SECRET" \
      --data-urlencode grant_type=authorization_code --data-urlencode "code=$CODE" \
      --data-urlencode "redirect_uri=$EBAY_SANDBOX_RUNAME" | save_tokens
    ;;
  refresh)
    curl -s -X POST "$API/identity/v1/oauth2/token" -u "$EBAY_SANDBOX_CLIENT_ID:$EBAY_SANDBOX_CLIENT_SECRET" \
      --data-urlencode grant_type=refresh_token --data-urlencode "refresh_token=$EBAY_SANDBOX_REFRESH_TOKEN" \
      --data-urlencode "scope=$SCOPES" | save_tokens
    ;;
  whoami)
    curl -s "$API/sell/account/v1/privilege" -H "Authorization: Bearer $EBAY_SANDBOX_ACCESS_TOKEN"; echo
    ;;
  *) sed -n '2,14p' "$0"; exit 1 ;;
esac
