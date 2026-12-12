#!/bin/bash
# OpenAI Responses API from the shell (docs/reqs.txt Id 33). Key from .env (OPENAI_API_KEY).
#   docs/spikes/openai-responses.sh models                 # model ids the key can use
#   docs/spikes/openai-responses.sh probe <model> <effort> <picture.jpg>
# probe: one picture, a strict schema with the features the app's schemas use (integer with
# min/max, enum, nullable object via anyOf, type array with null), caching off as in the app;
# prints status, usage (cache writes, reasoning tokens) and the answer.
set -e
cd "$(dirname "$0")/../.."
OPENAI_API_KEY=$(grep '^OPENAI_API_KEY=' .env | cut -d= -f2-)
api() { curl -s "https://api.openai.com/v1/$1" -H "Authorization: Bearer $OPENAI_API_KEY" "${@:2}"; }

case "$1" in
models)
  api models | python3 -c 'import json,sys; print("\n".join(sorted(m["id"] for m in json.load(sys.stdin)["data"])))'
  ;;
probe)
  body=$(mktemp)
  python3 - "$2" "$3" "$4" >"$body" <<'PY'
import base64, json, sys
model, effort, picture = sys.argv[1:4]
image = base64.b64encode(open(picture, 'rb').read()).decode()
schema = {
  'type': 'object',
  'properties': {
    'what': {'type': 'string'},
    'sockets': {'type': 'integer', 'minimum': -9007199254740991, 'maximum': 9007199254740991},
    'rotate': {'type': 'string', 'enum': ['0', '90', '180', '270']},
    'dims': {'anyOf': [{'type': 'object', 'properties': {'l': {'type': 'number'}},
                        'required': ['l'], 'additionalProperties': False}, {'type': 'null'}]},
    'weight': {'type': ['number', 'null']},
  },
  'required': ['what', 'sockets', 'rotate', 'dims', 'weight'],
  'additionalProperties': False,
}
print(json.dumps({
  'model': model, 'instructions': 'Antworte auf Deutsch.', 'max_output_tokens': 4000,
  'reasoning': {'effort': effort}, 'store': False, 'prompt_cache_options': {'mode': 'explicit'},
  'input': [{'role': 'user', 'content': [
    {'type': 'input_image', 'detail': 'high', 'image_url': 'data:image/jpeg;base64,' + image},
    {'type': 'input_text', 'text': 'Was ist das? Wie viele Buchsen?'}]}],
  'text': {'format': {'type': 'json_schema', 'name': 'probe', 'strict': True, 'schema': schema}},
}))
PY
  api responses -H 'Content-Type: application/json' -d @"$body" | python3 -c '
import json, sys
r = json.load(sys.stdin)
print(r.get("error") or "", r.get("status"), r.get("incomplete_details") or "")
print(json.dumps(r.get("usage")))
print(r.get("output_text") or [c for o in r.get("output", []) for c in o.get("content") or []])'
  rm -f "$body"
  ;;
*) echo "usage: $0 models | probe <model> <effort> <picture.jpg>"; exit 1 ;;
esac
