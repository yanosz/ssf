# AI latency per model, effort and speed (2026-12-02, docs/reqs.txt Id 37)

Question: how long does each AI call of the wizard take on Opus 5.5, Opus 5.5 in fast mode,
Sonnet 5.5 and Haiku 5.5, with which effort, and is the answer as good? Measured with curl
against the real API, with the app's own prompts and schemas, on four real offers: Casalux LED
bars (5 pictures), Workzone jigsaw (5), Joma trisuit (7), SNES bundle (16).

## How to run

1. Pick a working folder outside the repo (`SPIKE_DIR`); offers and pictures never go into the
   repo. Per offer put there `offer-<id8>.json` (copy of `<userData>/offers/<id>.json`, `<id8>` =
   the first 8 characters of its id) and `img-<id8>/00.jpg, 01.jpg, …`: the offer's pictures
   in its order as the app sends them, upright JPEG, longest side 1024 px.
2. Write the request bodies (draft and picture set; the bodies of the small text calls were
   written the same way from the code in src/main/ai/*.ts):

   ```sh
   SPIKE_DIR=<dir> SPIKE_OFFERS=<id8>,<id8> pnpm exec vitest run \
     --config docs/spikes/ai-latency.vitest.config.mts
   ```

   The text review's body comes from `text-review-dump.test.ts` (same config, add the filter
   `text-review`; `SPIKE_TAG=<tag>` names the body `review-<id8>-<tag>`, to compare prompts).

3. Time one request per variant (`ANTHROPIC_API_KEY` in the environment, e.g. from `.env`):

   ```sh
   SPIKE_DIR=<dir> sh docs/spikes/ai-latency.sh draft-<id8> opus-medium-fast
   ```

   Variants: `<opus|sonnet|haiku>-<low|medium|high>`, plus `-fast` (fast mode,
   `"speed": "fast"`, Opus 5.5 only) or `-nothink` (Sonnet: `thinking: between_tools`, Haiku:
   `thinking: disabled`). The answer stays in `<dir>/res/` for reading. `usage.speed` in it says
   whether fast mode was used.

## Results (seconds, min-max over the offers, one or two runs each)

| Call (effort)                      | Opus      | Opus fast | Sonnet  | Haiku   |
| ---------------------------------- | --------- | --------- | ------- | ------- |
| Draft (medium), 5-7 pictures       | 11.6-18.2 | 4.5-7.5   | 8.0-8.8 | 12.1    |
| Draft (medium), 16 pictures        | 31.0      | 12.6-15.9 | 14.8    | –       |
| Picture set (medium), 5-7 pictures | 5.6-13.0  | 4.3-10.2  | 3.8-4.7 | 11.8    |
| Picture set (medium), 16 pictures  | 39.1      | 17.5      | 11.7    | –       |
| Category pick (low)                | 2.0-3.3   | 1.3-1.9   | 2.0-2.3 | 2.4-2.8 |
| Specifics fill (low)               | 2.0-3.6   | 1.6-2.6   | 1.8-4.3 | 2.6-3.3 |
| Price (low)                        | 3.6-4.5   | 2.0-3.3   | 2.9-3.1 | 2.7-3.1 |
| Text review (medium)               | 18.2-19.0 | –         | 6.1-6.4 | –       |

Thinking off (Sonnet `between_tools`, Haiku `disabled`) made no reliable difference for the
small calls (1.6-6.0 s). Input tokens: draft 8,515 (5 pictures) to 19,944 (16), picture set
9,867-21,298, category 1,426-1,588, specifics 2,119-8,281, price 1,657-1,794, review
4,779-4,942. The raw lines (request, variant, seconds, input, output tokens) were kept with the
measurement, not in the repo.

Quality, judged by reading the answers: Sonnet's drafts missed the speed skating suit, put the
trisuit's zipper on the back, dropped the jigsaw's model number PT120701 from the title and
estimated the LED bars at 50x17x8 cm (the box says 32.5 cm). Sonnet turned 5 of 16 bundle
pictures and 2 of 7 trisuit pictures wrong; Opus's turns were right. Haiku, and Sonnet without
thinking, picked another category for the LED bars. Hence: Opus everywhere, fast mode where I
wait (draft, price), standard speed in the background (category, specifics, pictures), review
on Sonnet. eBay calls: category suggestions about 0.5 s, specifics of a category 0.5-0.9 s, a
Browse search about 0.8 s.
