#!/bin/bash
# How long one AI request of the app takes per model, effort and speed (docs/reqs.txt Id 37).
# usage: SPIKE_DIR=<dir> sh docs/spikes/ai-latency.sh <request name> <variant> [run tag]
#   <request name>  a body in $SPIKE_DIR/req/<name>.json, written by ai-latency-dump.test.ts
#   <variant>       <model>-<effort>[-fast|-nothink], e.g. opus-medium, opus-medium-fast,
#                   sonnet-low, sonnet-low-nothink, haiku-low
# Prints one line: name variant seconds input_tokens output_tokens stop_reason [error].
# The answer is kept in $SPIKE_DIR/res/<name>.<variant>.<tag>.json to read it.
# Needs ANTHROPIC_API_KEY in the environment (never in the repo).
set -e
S=${SPIKE_DIR:?set SPIKE_DIR}; name=$1; variant=$2; tag=${3:-1}
mkdir -p "$S/res"
case $variant in
  opus-*) model=claude-opus-5-5 ;; sonnet-*) model=claude-sonnet-5-5 ;; haiku-*) model=claude-haiku-5-5 ;;
esac
case $variant in *-medium*) effort=medium ;; *-low*) effort=low ;; *-high*) effort=high ;; esac
extra='.'
case $variant in
  # fast mode: the same model, top-level parameter, no beta header on Opus 5.5
  *-fast) extra='.speed="fast"' ;;
  # thinking off: Sonnet 5.5 takes between_tools, Haiku 5.5 disabled
  sonnet-*-nothink) extra='.thinking={type:"between_tools"}' ;;
  haiku-*-nothink) extra='.thinking={type:"disabled"}' ;;
esac
out=$S/res/$name.$variant.$tag.json
t=$(jq -c ".model=\"$model\" | .output_config.effort=\"$effort\" | $extra" "$S/req/$name.json" |
  curl -s -o "$out" -w '%{time_total}' https://api.anthropic.com/v1/messages \
    -H "x-api-key: $ANTHROPIC_API_KEY" -H 'anthropic-version: 2023-06-01' \
    -H 'content-type: application/json' -d @-)
echo "$name $variant $t $(jq -r '[.usage.input_tokens, .usage.output_tokens, .stop_reason, (.error.message // "")] | @tsv' "$out" | tr '\t' ' ')"
