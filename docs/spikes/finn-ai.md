# The AI side of a finn.no offer, on four real things (spike 2026-12-06)

Question (docs/reqs.txt Ids 37, 40): do the Norwegian draft, text review and NOK price give ads
I would post on FINN, with the same facts as the German drafts of the same things, before they
count? Four real offers of mine, read-only copies: the Castore Red Bull Racing hoodie (6
pictures, the first thing that goes to finn.no), the Joma triathlon suit (7), the Workzone
jigsaw (5), the SNES bundle (16).

## How it was run

- Pictures as the app sends them: upright (EXIF orientation applied to the pixels; 20 of the 34
  originals carry an orientation other than 1), longest side 1024 px, JPEG 80, with `sips`.
- Bodies written by `finn-ai-dump.test.ts` exactly as the app builds them (prompt, schema,
  conversation), sent with `ai-latency.sh` and the models and efforts of `ai-models.json`: draft
  `opus-medium-fast`, review `opus-medium`, price `opus-low-fast`, picture set `opus-medium`.

  ```sh
  SPIKE_DIR=<dir> SPIKE_OFFERS=<id8>,… [SPIKE_TAG=v2] pnpm exec vitest run \
    --config docs/spikes/ai-latency.vitest.config.mts finn-ai
  SPIKE_DIR=<dir> sh docs/spikes/ai-latency.sh finn-draft-<id8> opus-medium-fast
  jq -r '.content[] | select(.type=="text") | .text' <dir>/res/finn-draft-<id8>.….json \
    > <dir>/finn-draft1-<id8>.json        # the answer, input to the next round
  ```

  Per offer `finn-<id8>.json` says what I would enter for finn.no: the Tilstand, my condition
  text and my corrections in Norwegian (the German ones of the same offer, translated). The
  dump then writes each correction round once the round before has its answer, and the review,
  price and picture set from `finn-final-<id8>.json` (the last round's answer).

- Each thing: first draft from the pictures, the corrections, then the review of the last draft,
  the price (twice) and the picture set.
- The triathlon suit's German draft took the model from a shop page through the research
  window. That shop answers curl with Cloudflare's 403, so the page round could not be replayed;
  its facts went in as a first correction instead ("Det er en Joma Elite XI triatlondrakt, art.nr.
  103484.700, royalblå.").
- None of the four has a barcode, so the Norwegian barcode prompt was not sent (unit tests only).

Seconds (input tokens): draft 2.0-8.0 (8,000-20,600), review 14-31 (3,600-4,100), price 1.3-1.9
(1,700-2,300), picture set 5-28 (9,900-21,400). Like the German calls (ai-latency.md); the
Norwegian answers are not longer.

## What a finn.no offer's calls do

- Draft: `FINN_DRAFT_SYSTEM_PROMPT` and `FinnDraftSchema` (src/shared/ai/finnDraft.ts), written
  for FINN: a short natural title (brand, what it is, model, size, at most one or two decisive
  facts, at most 80 characters), capitals only where spelling needs them, no search words for
  other things, no e-mail, links or other marketplaces, everything to me in Norwegian. The
  schema has no eBay category path, search terms or item specifics; `itemDraftFromFinn` fills
  them with empty values, so the stored round has the usual shape. Size and weight are asked "as
  packed" (clothes folded), for the package size. Correction, product page, "anew" and the barcode
  are Norwegian turns of their own (`FINN_DRAFT_TURNS`); the eBay listings of a barcode are given
  without prices, for identification only.
- Review: `FINN_REVIEW_SYSTEM_PROMPT` (src/shared/ai/finnReview.ts): my criteria as in the German
  review, FINN's ad rules 9.2, 9.3, 12 and 13 verbatim in place of eBay's guidance, note and
  comments in Norwegian. `normalizeReview(…, 'nb')` drops the Norwegian fixed lines, also each
  sentence of "Privat salg. Selges som den er." on its own.
- Price: `FINN_PRICE_SYSTEM_PROMPT` and `NokPriceSchema` (src/shared/ai/finnPrice.ts): no comps,
  says so, lower end of what it sells for in Norway, whole NOK at an asking amount (`askingNok`
  rounds again in code), the smallest of FINN's package sizes it fits packed, or null.
- Picture set: the German prompt as tuned (Id 24); for a finn.no offer the user turn says the
  pictures are for finn.no and asks for `part` and `label` in Norwegian. Hero label and the
  reason a picture is left out come from `src/shared/messages.ts` in the offer's language.

## Changed after seeing the answers

1. The first prompt asked for everything seen of the condition in one "Tilstand:" bullet. The
   SNES draft put every box defect there, which my condition text then replaces in the ad. Now
   defects stand in bullets of their own and the last bullet is a short "Tilstand: …" summary.
2. The next wording said the app puts my condition text into that bullet; the jigsaw draft then
   returned an empty "Tilstand: ". The draft prompt no longer says it, and `itemDraftFromFinn`
   drops an empty "Tilstand:".
3. Price: the hoodie got Liten Pluss because the draft estimated it folded at 35 x 30 x 6 cm. The
   prompt now says the sizes are estimates and soft things fold or roll; hoodie and trisuit then
   got Liten in both runs, jigsaw (a box) stayed Liten Pluss, the SNES bundle Medium.
4. Examples in the prompts that matched a test thing ("str. XL", "med 2 kontrollere og 8 spill",
   "Kontrollere") were replaced by neutral ones, so the runs do not just echo the prompt.
5. On FINN the Tilstand is a field of its own shown with the ad, chosen in the step after the
   draft; the first hoodie title said "lite brukt" while I chose "Som ny" (the review caught it).
   The draft prompt now says title and sentence state no overall condition ("ubrukt", "lite
   brukt", "som ny", "pent brukt"), and "ubrukt" is no longer an example of a title fact; defects
   stay in their bullets and the condition in the "Tilstand:" bullet. The review prompt says the
   sentence states none either and a title that does goes into "comments". Re-run (draft rounds
   and review) for the hoodie and the triathlon suit, the two whose titles had "lite brukt":
   - Hoodie: "Castore Oracle Red Bull Racing hettegenser str. XL" (both rounds); draft sentence
     "Hettegenser fra Castore med Oracle Red Bull Racing-logo i str. XL, laget i strekkbart
     nylon/elastan med glidelåslommer."; review sentence "Strekkbar hettegenser i teamets
     offisielle design, for Formel 1-fans som vil vise hvem de heier på."; my correction "Lite
     brukt, ingen feil eller mangler" went into "Tilstand: lite brukt, ingen feil eller mangler".
   - Triathlon suit: "Joma friidrettsdrakt blå str. L", then "Joma Elite XI triatlondrakt royalblå
     str. L"; draft sentence "Royalblå Joma Elite XI triatlondrakt i str. L, uten ermer, med kort
     glidelås foran og ventilerende perforert rygg."; review sentence "Ermeløs heldrakt med korte
     bein, laget for å svømme, sykle og løpe i samme drakt."; "Tilstand: lite brukt, jeg har ikke
     sett noen feil".
     Both reviews still flag "lite brukt" in the Tilstand bullet against the Tilstand chosen on
     FINN: right, since that bullet is what my condition text replaces.

## Results

Prices against the German market value of the same offer (1 EUR ≈ 11.5 NOK):

| Thing          | NOK (2 runs) | German         | Package     |
| -------------- | ------------ | -------------- | ----------- |
| Hoodie         | 450, 500     | 40 EUR ≈ 460   | Liten       |
| Triathlon suit | 250, 250     | 20 EUR ≈ 230   | Liten       |
| Jigsaw         | 200, 200     | 25 EUR ≈ 290   | Liten Pluss |
| SNES bundle    | 2500, 2500   | 230 EUR ≈ 2645 | Medium      |

FINN's own assistant suggested 450 kr for the hoodie pictures (finn-form.md). Every reasoning
says that it had no comparable ads.

Same thing, same facts: all four were identified as in German, round for round (the trisuit
first as a "friidrettsdrakt", as the German first round said "Leichtathletik-Einteiler"; with the
model given it is the Elite XI). Differences: the hoodie's German draft names the article number
WP07414, the Norwegian one does not; the zip pockets were missing in one Norwegian run and there in
the next. The jigsaw's Norwegian draft adds "230 V" to the cable, which I did
not find on the box's back. Titles are natural, 43 to 70 characters, no keyword strings, no
capitals beyond names and abbreviations. No e-mail, link or marketplace anywhere. The reviews kept every
defect, kept the "Tilstand:" bullet as it was, dropped what my condition text says, and their
comments caught real points (Tilstand on FINN against "lite brukt" in the text, a jigsaw marked
"Helt ny" with a torn box, an untested SNES marked "Må fikses").

Weaknesses seen: occasional Norwegian slips of the model ("tål tørketrommel" in a first round,
"rask salg" in one price reasoning, "Myk håndtaksgrep"); "ton-i-ton" for the logo is worth a
look. The review sentence may add a mild context of use ("både på tribunen og i hverdagen"),
which Id 36 allows.

The texts as they came back; Jan reads Norwegian and judges them himself. The title and the
draft are the last round's; the sentence and bullets after "Review" are what taking the review over
puts in.

### Castore Red Bull Racing hoodie (`cf81d0fd`)

Entered: Tilstand "Som ny - Ikke synlig brukt", condition text "", corrections: "Lite brukt, ingen feil eller mangler.".

Title (50 characters): **Castore Oracle Red Bull Racing hettegenser str. XL**

Identification: Hettegenser fra Castore med Oracle Red Bull Racing-logo (Formel 1), mørk marineblå, str. XL, 75 % nylon og 25 % elastan.

Draft sentence: Hettegenser fra Castore med Oracle Red Bull Racing-logo i str. XL, laget i strekkbart nylon/elastan med glidelåslommer.

Draft bullets:

- Merke: Castore
- Offisiell Oracle Red Bull Racing-genser (Formel 1, F1)
- Størrelse: XL (UK/EUR/USA XL, Asia 2XL)
- Farge: mørk marineblå/navy
- Materiale: 75 % nylon, 25 % elastan
- Hette med snøring
- Ton-i-ton Oracle Red Bull Racing-logo på brystet med røde detaljer
- Castore-logo på brystet
- Logo på ermet
- Glidelåslommer i sidene
- Vask på 30 °C
- Ingen feil eller mangler
- Tilstand: lite brukt, ingen feil eller mangler

Questions: none

Review, sentence: Strekkbar hettegenser i teamets offisielle design, for Formel 1-fans som vil vise hvem de heier på.

Review, bullets:

- Størrelse: XL (UK/EUR/USA XL, Asia 2XL)
- Farge: mørk marineblå
- Offisiell teamgenser: ton-i-ton teamlogo med røde detaljer på brystet
- Castore-logo på brystet, logo på ermet
- Hette med snøring, glidelåslommer i sidene
- 75 % nylon, 25 % elastan
- Tilstand: lite brukt, ingen feil eller mangler

Review, note: Beskrivelsen gjentok overskriften og listet egenskaper, så den sier nå hvem genseren passer for. Jeg har strøket merket fordi det står i overskriften, og fjernet vaskeanvisningen og det doble punktet om feil og mangler. Logopunktene og hette med lommer er slått sammen.

Review, comments:

- Tilstandspunktet sier «lite brukt», mens tilstanden på FINN er «Som ny - Ikke synlig brukt». Velg det som stemmer, så de ikke motsier hverandre.
- Kjøpere vil ofte spørre om brystvidde og lengde, fordi XL varierer mellom merker. Mål gjerne opp og legg det til.
- Et nærbilde av logoene og et bilde av lappen med størrelse og materiale gjør annonsen tryggere for kjøpere.

Price (made from the earlier draft of the same thing, before rule 5 below): **450 kr**, package size **liten** (second run: 500 kr, liten). German market value 40 EUR, about 460 NOK.

Reasoning: Jeg har ingen sammenlignbare annonser, så anslaget bygger på at slike Castore/Red Bull Racing-hettegensere koster rundt 1000–1400 kr nye, og at lagklær fra tidligere sesonger selges for en god del mindre brukt. 450 kr er et salgbart nivå for et plagg i som ny-tilstand. En brettet hettegenser på under 0,5 kg får lett plass i Liten (35 x 25 x 12 cm).

### Joma triathlon suit (`30ba119b`)

Entered: Tilstand "Pent brukt - I god stand", condition text "Lite brukt", corrections: "Det er en Joma Elite XI triatlondrakt, art.nr. 103484.700, royalblå." / "Lite brukt. Jeg ser ingen feil, men vil ikke love det uttrykkelig.".

Title (43 characters): **Joma Elite XI triatlondrakt royalblå str. L**

Identification: Joma Elite XI triatlondrakt (heldrakt uten ermer), royalblå, str. L, art.nr. 103484.700.

Review, sentence: Ermeløs heldrakt med korte bein, laget for å svømme, sykle og løpe i samme drakt.

Review, bullets:

- Art.nr. 103484.700
- Heldrakt uten ermer, med korte bein
- Str. L (CEE L, UK L, USA L, MEX G, BRA G)
- Royalblå med hvite Joma-logoer
- Kort glidelås foran ved halsen, perforert rygg for ventilasjon
- Ca. 80 % polyester, 20 % spandex/elastan, tettsittende stretch
- Tilstand: lite brukt, jeg har ikke sett noen feil

Review, note: Strøket merke og modell fordi de står i overskriften. Slått sammen materialpunktene og glidelås og ventilasjon, og strøket «Laget i Kina». Beskrivelsen sier nå hva drakten brukes til, i stedet for å gjenta overskriften og egenskapene.

Review, comments:

- Tilstanden på FINN er «Pent brukt», mens teksten sier «lite brukt». Velg det som stemmer best, så kjøperen ikke blir usikker.
- Kjøpere vil sannsynligvis spørre om drakten har innebygd pute for sykling, og hvor tykk den er.
- Mål som brystvidde og lengde, eller din egen høyde og vekt, gjør det lettere å vurdere passformen.
- Bilder av ryggen og vaskelappen kan svare på spørsmål før de blir stilt.

Price (made from the earlier draft of the same thing, before rule 5 below): **250 kr**, package size **liten** (second run: 250 kr, liten). German market value 20 EUR, about 230 NOK.

Reasoning: Joma Elite XI er en rimelig triatlondrakt med nypris rundt 600–800 kr, og brukte tridrakter i et smalt marked selges typisk for en brøkdel av nyprisen, så 250 kr gir god sjanse for raskt salg. Jeg har ingen sammenlignbare annonser, så anslaget bygger bare på kjennskap til varen, nyprisen og bruktmarkedet i Norge. Drakten er lett og myk og kan brettes, så den får god plass i en Liten pakke.

### Workzone jigsaw (`f92e4c70`)

Entered: Tilstand "Helt ny - Uåpnet/med lapp", condition text "", no correction.

Title (64 characters): **Workzone stikksag 800 W med laser og 3 sagblader, i originaleske**

Identification: Workzone pendelstikksag 800 W (modell PT120701, art.nr. 91117) med laser og arbeidslys, i originaleske – bare esken vises på bildene, ikke selve maskinen.

Review, sentence: Pendelstikksag for rette og skrå kutt, der laser og arbeidslys gjør snittlinjen lett å følge.

Review, bullets:

- Modell PT120701 (art.nr. 91117)
- Pendelslag i 3 trinn pluss 0-stilling
- Variabelt turtall med forhåndsinnstilling
- Arbeidslys i tillegg til laser
- Verktøyløst bladbytte
- Gjæringskutt opptil 45° begge veier, fotplate i aluminium
- Kabel 3 m, 230 V
- 3 sagblader (laget i Tyskland)
- Parallellanlegg
- 1 adapter for støvsuger/sponavsug
- Bruksanvisning på tysk
- Esken har slitte kanter og hjørner og et revnet lokk
- Tilstand: esken er slitt, innholdet ikke vist på bildene

Review, note: Jeg har strøket merke, effekt, type og originaleske fordi overskriften sier det, og fjernet fyll som softgrip og «for nøyaktig saging». Tilkoblingen for støvsuger er slått sammen med adapteren, og aluminiumsplaten står sammen med gjæringskuttet.

Review, comments:

- FINN-tilstanden «Helt ny – Uåpnet/med lapp» passer dårlig med et revnet lokk og et innhold som ikke vises. Er esken faktisk uåpnet, og er sagen ubrukt?
- Når bare esken vises, vil kjøpere lure på om alt er der. Et bilde av selve sagen og tilbehøret gjør annonsen tryggere.
- Punktet om den slitte esken og «Tilstand:»-punktet sier delvis det samme. Når du skriver tilstandsteksten, kan det ene punktet strykes.
- Tilstandsteksten mangler ennå. Skriv hva som gjelder for selve maskinen, for eksempel ubrukt eller prøvd.

Price: **200 kr**, package size **litenPluss** (second run: 200 kr, litenPluss). German market value 25 EUR, about 288 NOK.

Reasoning: Workzone er Aldis rimelige lavprismerke, og en slik stikksag kostet ny trolig rundt 300–400 kr. Jeg har ingen sammenlignbare annonser, så anslaget bygger bare på nyprisen og bruktmarkedet i Norge. Den slitte esken med revnet lokk, at maskinen ikke vises på bildene og den tyske bruksanvisningen trekker ned, så 200 kr bør gi raskt salg. Esken på ca. 38 x 29 x 10 cm er for lang for Liten, men passer i Liten Pluss og veier godt under 5 kg.

### SNES bundle (16 pictures) (`74ef8524`)

Entered: Tilstand "Må fikses - Noen mangler/ødelagte deler", condition text "Ikke testet. Uten strømadapter. Det som vises på bildene, følger med.", corrections: "Funnet i kjelleren, uten strømadapter, ikke testet. Ikke skriv 2x spill med originaleske – unngå gjentakelser. Ikke nevn originaleske. Det som vises på bildene, følger med.".

Title (70 characters): **Super Nintendo (SNES) PAL med 2 kontrollere, 8 spill og Super Game Boy**

Identification: Super Nintendo Entertainment System (SNES, PAL) med 2 originale kontrollere, kabler, Super Game Boy og 8 spill, flere i tyske utgaver.

Review, sentence: Et startsett med SNES-klassikere som Super Mario Kart og Donkey Kong Country, for den som vil spille eller samle på europeiske utgaver.

Review, bullets:

- Konsoll: europeisk PAL-modell
- 2 originale SNES-kontrollere
- Antennekabel (RF-kabel)
- Konsollens bruksanvisning (tysk), forbrukerinformasjon og Nintendo 64-reklamehefte
- Super Game Boy for å spille Game Boy-spill på SNES
- Spill: FIFA Soccer 96, manualen har pennepåskrift på forsiden
- Spill: Donkey Kong Country (Super Classic Serie)
- Spill: Donkey Kong Country 3: Dixie Kong's Double Trouble (Super Classic Serie)
- Spill: Disney's Aladdin
- Spill: Asterix, med ekstra hefte
- Spill: Das Dschungelbuch / Jungelboken, uten manual
- Spill: Super Mario Kart, uten manual
- Spill: Super Mario World, uten eske, manualen har bretter og slitasje
- Alle spill er PAL-versjoner, flere med tysk tekst
- Har stått lagret i kjeller
- Eskene har slitte kanter og hjørner
- Avrevne flekker på eskeforsiden til Donkey Kong Country 3 og Aladdin
- Gamle prislapper på eskene til Asterix, Das Dschungelbuch og Donkey Kong Country
- Rift langs toppkanten på Super Mario Kart-esken
- Tilstand: brukt og ikke testet, konsoll og kassetter ser pene ut, eskene har tydelige bruksspor

Review, note: Beskrivelsen gjentar ikke lenger overskriften, og «ikke testet» og «uten strømadapter» er strøket fordi tilstandsteksten din allerede sier det. Manualinfoen og skadene på manualene står nå ved hvert spill, og forlagsnavnene er tatt ut som fyll.

Review, comments:

- Tilstanden på FINN er «Må fikses – noen mangler/ødelagte deler», men det eneste som nevnes er strømadapteren, og konsoll og kassetter skal se pene ut. Er noe faktisk ødelagt? Hvis ikke, passer kanskje en annen tilstand bedre.
- Kjøpere vil trolig spørre hvilken strømadapter som passer. Det kan du svare på i meldinger, eller nevne i tilstandsteksten hvis du vet det.
- Følger det noen Game Boy-spill med til Super Game Boy, eller bare adapteren?
- Nærbilder av skadene på eskene (avrevne flekker, riften på Super Mario Kart-esken) og av hver kassett gjør det lettere for samlere å bestemme seg.

Price: **2500 kr**, package size **medium** (second run: 2500 kr, medium). German market value 230 EUR, about 2645 NOK.

Reasoning: Jeg har ingen sammenlignbare annonser, så anslaget bygger på kjennskap til det norske bruktmarkedet for SNES: konsoll med to originale kontrollere, åtte spill med esker (blant annet Super Mario Kart, Donkey Kong Country og DKC3) og Super Game Boy går ofte for godt over 2500 kr. Prisen er trukket ned fordi pakken ikke er testet og mangler strømadapter, og fordi eskene er slitte, så det skal selge raskt. Pakket ligger settet på rundt 45 x 35 x 20 cm, som er for stort for Liten Pluss (50 x 35 x 20) med god emballasje rundt konsoll og esker, så Medium er den trygge minste størrelsen.
