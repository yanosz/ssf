# OpenAI against Opus on recorded requests (Ids 33, 37)

Run 2026-12-12 18:29 UTC by docs/spikes/openai-compare.test.ts on the debug run's recordings
(debug-run/runs). Models: claude-opus-5-5, gpt-6.3-astra, gpt-6.2-sol. Every request ran once per model, all calls at the
same time (seconds include the network and are a single sample). Cost at the list prices in
src/shared/ai/models.ts (OpenAI read 2026-12-12). Input tokens are the whole prompt.
The column "recorded" is what the debug run's agent (Claude Code in the shell, Id 42)
answered when the request was recorded: a reference, not an API answer.

**A handful of requests is no verdict on quality.** Id 37 asks for a comparison on real
offers before a task changes model; these answers are for Jan to read side by side.

## Summary

| Request | Model | Seconds | Input tokens | Output tokens | USD | Answer |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 2026-12-12_18-47-18/0021-ai-draft.json | claude-opus-5-5 | 0.6 |  |  |  | Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."} |
| 2026-12-12_18-47-18/0021-ai-draft.json | gpt-6.3-astra | 9.1 | 2540 | 548 | 0.0422 | ok |
| 2026-12-12_18-47-18/0021-ai-draft.json | gpt-6.2-sol | 7.6 | 2604 | 576 | 0.0110 | ok |
| 2026-12-12_18-47-18/0026-ai-review.json | claude-opus-5-5 | 0.5 |  |  |  | Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."} |
| 2026-12-12_18-47-18/0026-ai-review.json | gpt-6.3-astra | 4.5 | 2018 | 166 | 0.0228 | ok |
| 2026-12-12_18-47-18/0026-ai-review.json | gpt-6.2-sol | 3.5 | 2035 | 194 | 0.0060 | ok |
| 2026-12-12_18-47-18/0027-ai-pictures.json | claude-opus-5-5 | 0.5 |  |  |  | Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."} |
| 2026-12-12_18-47-18/0027-ai-pictures.json | gpt-6.3-astra | 3.7 | 2814 | 114 | 0.0271 | ok |
| 2026-12-12_18-47-18/0027-ai-pictures.json | gpt-6.2-sol | 3.7 | 3022 | 175 | 0.0078 | ok |
| 2026-12-12_19-04-55/0021-ai-review.json | claude-opus-5-5 | 0.5 |  |  |  | Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."} |
| 2026-12-12_19-04-55/0021-ai-review.json | gpt-6.3-astra | 4.7 | 2280 | 211 | 0.0267 | ok |
| 2026-12-12_19-04-55/0021-ai-review.json | gpt-6.2-sol | 5.9 | 2297 | 370 | 0.0083 | ok |

## 2026-12-12_18-47-18/0021-ai-draft.json

Task `draft`, effort medium, max 8000 tokens, 3 message(s), 1 picture(s), schema ItemDraftSchema.

Last message: Erstelle den Entwurf bitte noch einmal neu, aus denselben Fotos und nach denselben Regeln. Frühere Korrekturen des Verkäufers gelten weiter.

| Field | claude-opus-5-5 | gpt-6.3-astra | gpt-6.2-sol | recorded |
| --- | --- | --- | --- | --- |
| identification |   | Märklin Fahrregler für analoge Modelleisenbahnen der Spur Z (mini-club) mit 11-V-Gleichspannungskennzeichnung und rotem Drehknopf. | Das ist ein analoger Märklin-Fahrregler für Modelleisenbahnen, wahrscheinlich für Spur Z; die genaue Artikelnummer ist auf dem Foto nicht erkennbar. | Märklin Fahrgerät 11 V (Runde 2 vom Agenten). |
| title |   | Märklin Spur Z mini-club Fahrregler 11V Gleichstrom analog Fahrgerät | Märklin Fahrregler 11 Volt Gleichstrom Analog Modellbahn mit Drehknopf | Märklin Fahrgerät 11 V Modellbahn Regler Spur Z Trafo weiß mit rotem Drehknopf |
| bullets |   | • Marke: Märklin<br>• Produktart: analoges Fahrgerät für Modelleisenbahnen<br>• Produktreihe: mini-club<br>• Spurweite: Z (6,5 mm)<br>• Spannungskennzeichnung: 11 V Gleichstrom<br>• Roter Drehregler zur Einstellung von Geschwindigkeit und Fahrtrichtung<br>• Beidseitige Reglerskala von 0 bis 200 mit mittiger Nullstellung<br>• Vier farblich gekennzeichnete Anschlussklemmen in Gelb, Grau, Schwarz und Rot<br>• Hellgraues Kunststoffgehäuse<br>• 1 × Märklin Fahrregler<br>• Leichte Gebrauchsspuren und vereinzelte kleine Flecken am Gehäuse | • Marke: Märklin<br>• Produkttyp: analoger Fahrregler für Modelleisenbahnen<br>• Spannungskennzeichnung: 11 V Gleichstrom<br>• Roter Drehknopf<br>• Skala von 0 in der Mitte bis 200 auf beiden Seiten<br>• Vier Anschlussbuchsen in Gelb, Grau, Schwarz und Rot<br>• Hellgraues Kunststoffgehäuse<br>• Leichte Gebrauchsspuren am Gehäuse, darunter ein kleiner dunkler Fleck links neben dem Logo | • Marke: Märklin<br>• Ausgang 11 V |
| description |   | Analoger Märklin Fahrregler für Spur Z mit 11-V-Gleichspannungskennzeichnung und Drehknopf für beide Fahrtrichtungen. | Analoger Märklin-Fahrregler für Modelleisenbahnen mit 11-V-Gleichstromkennzeichnung und Drehknopf mit mittiger Nullstellung. | Märklin Fahrgerät für die Modellbahn. |
| categoryPath |   | Spielzeug > Modelleisenbahn > Stromversorgung & Steuerung > Fahrregler & Transformatoren | Spielzeug > Modelleisenbahn > Steuerung & Zubehör > Trafos & Regler | Spielzeug > Modelleisenbahn > Spur Z > Trafos & Regler |
| categorySearchTerms |   | • Modellbahn Fahrregler<br>• Märklin Trafo<br>• Spur Z Fahrgerät<br>• Modellbahn Steuerung | • Märklin Fahrregler<br>• Modellbahn Fahrgerät<br>• Analoger Fahrregler | • Märklin Fahrgerät<br>• Spur Z Regler |
| aspects |   | • {"name":"Marke","value":"Märklin"}<br>• {"name":"Produktart","value":"Fahrregler"}<br>• {"name":"Spur","value":"Z"}<br>• {"name":"Spurweite","value":"6,5 mm"}<br>• {"name":"Produktreihe","value":"mini-club"}<br>• {"name":"Steuerung","value":"Analog"}<br>• {"name":"Stromart","value":"Gleichstrom"}<br>• {"name":"Spannung","value":"11 V"}<br>• {"name":"Farbe","value":"Hellgrau, Rot"}<br>• {"name":"Material","value":"Kunststoff"} | • {"name":"Marke","value":"Märklin"}<br>• {"name":"Produktart","value":"Fahrregler"}<br>• {"name":"Steuerung","value":"Analog"}<br>• {"name":"Spannungskennzeichnung","value":"11 V Gleichstrom"}<br>• {"name":"Farbe","value":"Hellgrau, Rot"}<br>• {"name":"Material","value":"Kunststoffgehäuse"} | • {"name":"Marke","value":"Märklin"} |
| dimensionsCm |   | {"length":13,"width":8,"height":5} | null | null |
| weightKg |   | 0.2 | null | null |
| confidence |   | medium | medium | high |
| questions |   | • Welche Artikelnummer steht auf der Unterseite des Fahrreglers? Ein Foto des Typenschilds würde die genaue Modellbestimmung ermöglichen.<br>• Ist das passende Netzteil dabei?<br>• Wurde der Fahrregler auf Funktion in beiden Fahrtrichtungen geprüft? | • Welche Artikelnummer steht auf der Unterseite oder Rückseite?<br>• Ist der Regler für Spur Z vorgesehen?<br>• Ist ein passendes Netzteil dabei?<br>• Wurde der Fahrregler auf Funktion geprüft? |   |

claude-opus-5-5: Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}

## 2026-12-12_18-47-18/0026-ai-review.json

Task `review`, effort medium, max 6000 tokens, 1 message(s), 0 picture(s), schema TextReviewSchema.

Last message: Artikel: Märklin Fahrgerät 11 V (Runde 2 vom Agenten).<br>Titel: Märklin Fahrgerät 11 V Modellbahn Regler Spur Z Trafo weiß mit rotem Drehknopf<br>eBay-Zustand: (noch nicht gewählt)<br>Zustandstext des Verkäufers: (noch keiner)<br>Artikelmerkmale (nur zur Orientierung, keine Quelle für neue Angaben): Marke: Märklin<br><br>Beschreibung:<br>Märklin Fahrgerät für die Modellbahn.<br><br>Stichpunkte (2):<br>- Marke: Märklin<br>- Ausgang 11 V<br><br>Prüfe Beschreibung und Stichpunkte und schlag die bessere Fassung vor.

| Field | claude-opus-5-5 | gpt-6.3-astra | gpt-6.2-sol |
| --- | --- | --- | --- |
| description |   | Das Fahrgerät dient zur Steuerung von Modellbahnen der Spur Z. | Das Fahrgerät regelt die Geschwindigkeit von Modellzügen. |
| bullets |   | • Ausgangsspannung: 11 V | • Ausgangsspannung: 11 V |
| note |   | Die Beschreibung nennt jetzt den konkreten Einsatzzweck. Die Marke habe ich gestrichen, weil sie bereits im Titel und in den Artikelmerkmalen steht. | Die Beschreibung nennt jetzt den konkreten Einsatzzweck. Den Markenpunkt habe ich gestrichen, weil Märklin schon im Titel steht; die 11 V bleiben als Ausgangsspannung klar bezeichnet. |
| comments |   | • Hast du das Fahrgerät auf Funktion geprüft? Gib das Ergebnis oder den Hinweis „ungeprüft“ im Zustandstext an.<br>• Wähle noch den passenden eBay-Zustand und beschreibe vorhandene Gebrauchsspuren oder Mängel.<br>• Welche Kabel und Anschlüsse sind dabei?<br>• Eine Märklin-Artikelnummer und ein Foto des Typenschilds würden Käufern helfen, das genaue Modell zu erkennen. | • Wähle den passenden eBay-Zustand und gib an, ob du das Fahrgerät auf Funktion geprüft hast und ob es Mängel gibt.<br>• Prüfe am Typenschild, ob die Angaben „Spur Z“ und „Trafo“ im Titel stimmen, und ergänze die Modellnummer, falls sie ablesbar ist.<br>• Gib an, welche Kabel oder Netzteile beiliegen, falls welche zum Angebot gehören. |

claude-opus-5-5: Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}

## 2026-12-12_18-47-18/0027-ai-pictures.json

Task `pictures`, effort medium, max 8000 tokens, 1 message(s), 1 picture(s), schema PictureSetSchema.

Last message:  Hier sind 1 Fotos für ein Angebot (Bild 0 bis 0). Der Artikel: Märklin Fahrgerät 11 V Modellbahn Regler Spur Z Trafo weiß mit rotem Drehknopf. Stelle den Bildersatz für eBay zusammen.

| Field | claude-opus-5-5 | gpt-6.3-astra | gpt-6.2-sol |
| --- | --- | --- | --- |
| order |   | • 0 | • 0 |
| pictures |   | • {"index":0,"crop":{"x":0.26,"y":0.175,"width":0.57,"height":0.66},"rotate":"0","light":"ok","colorCast":"none","duplicateOf":null,"part":""} | • {"index":0,"crop":{"x":0.273,"y":0.184,"width":0.543,"height":0.639},"rotate":"0","light":"ok","colorCast":"none","duplicateOf":null,"part":""} |
| hero |   | null | null |
| details |   | • {"index":0,"crop":{"x":0.29,"y":0.187,"width":0.5,"height":0.115},"label":"Anschlüsse und Spannung"} | • {"index":0,"crop":{"x":0.314,"y":0.19,"width":0.45,"height":0.052},"label":"Anschlüsse und Spannung"} |

claude-opus-5-5: Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}

## 2026-12-12_19-04-55/0021-ai-review.json

Task `review`, effort medium, max 6000 tokens, 1 message(s), 0 picture(s), schema TextReviewSchema.

Last message: Artikel: Butlers Goooaliat Tisch-Kicker (Mini-Tischfußball für den Tisch), Maße 51 x 31 x 10,5 cm, neu im ungeöffneten Originalkarton.<br>Titel: Butlers Goooaliat Tischkicker 51x31 cm Neu OVP Mini Kicker Tischfußball<br>eBay-Zustand: Neu<br>Zustandstext des Verkäufers: (noch keiner)<br>Artikelmerkmale (nur zur Orientierung, keine Quelle für neue Angaben): Marke: Butlers; Modell: Goooaliat; Produktart: Tischkicker; Größe: 51 x 31 x 10,5 cm; Farbe: Braun, Grün; Spieleranzahl: 2; Empfohlenes Alter: Ab 3 Jahren; Herstellungsland und -region: China; EAN: 4035644833574<br><br>Beschreibung:<br>Neuer, unbenutzter Mini-Tis …

| Field | claude-opus-5-5 | gpt-6.3-astra | gpt-6.2-sol | recorded |
| --- | --- | --- | --- | --- |
| description |   | Der kompakte Kicker eignet sich für schnelle Tischfußballpartien am Wohn- oder Esstisch. | Der kleine Kicker eignet sich für eine schnelle Partie Tischfußball zwischendurch. | Kleiner Tischkicker für schnelle Partien zu zweit am Schreibtisch oder Couchtisch, auch gut als Geschenk. |
| bullets |   | • Maße: 51 x 31 x 10,5 cm<br>• Gehäuse in Holzoptik, grünes Spielfeld (laut Verpackung)<br>• Rote und gelbe Figuren, je Team 1 Torwart und 5 Feldspieler<br>• 1 Spielball und Spielstandanzeige laut Verpackung<br>• Zustand: neu und unbenutzt, Originalkarton ungeöffnet<br>• Leichte Lagerspuren am Originalkarton<br>• Nicht für Kinder unter 3 Jahren geeignet | • Maße: 51 x 31 x 10,5 cm<br>• Holzoptik und grünes Spielfeld laut Verpackung<br>• Rote und gelbe Figuren, je Team 1 Torwart und 5 Feldspieler<br>• 1 Spielball laut Verpackung<br>• Spielstandanzeige laut Verpackung<br>• Leichte Lagerspuren am Originalkarton<br>• Zustand: neu und unbenutzt, Originalkarton ungeöffnet<br>• Nicht geeignet für Kinder unter 3 Jahren | • Maße: 51 x 31 x 10,5 cm<br>• Gehäuse in Holzoptik, grünes Spielfeld (laut Verpackung)<br>• Je Team 1 Torwart und 5 Feldspieler, rote und gelbe Figuren (laut Verpackung)<br>• Mit Spielball und Spielstandanzeige (laut Verpackung)<br>• Zustand: neu und unbenutzt, Originalkarton ungeöffnet<br>• Karton mit leichten Lagerspuren<br>• Nicht geeignet für Kinder unter 3 Jahren |
| note |   | Die Beschreibung stellt den Spielspaß auf kleinem Raum in den Vordergrund. Marke, Modell und Produktart habe ich gestrichen, weil sie im Titel stehen. Die Lagerspuren am Karton stehen jetzt gut sichtbar in einem eigenen Stichpunkt. | Die Beschreibung sagt jetzt, wofür sich der Kicker eignet. Marke und Modell stehen schon im Titel; die Lagerspuren stehen jetzt gut sichtbar in den Stichpunkten. | Marke, Modell und Art gestrichen, weil sie im Titel stehen. Die Beschreibung sagt jetzt, wofür der Kicker taugt; die Lagerspuren am Karton stehen als eigener Punkt, weil es noch keinen Zustandstext gibt. |
| comments |   | • Zeig die Lagerspuren am Karton möglichst auf einem Detailfoto. | • Zeig auf einem Foto des ungeöffneten Kartons die Lagerspuren und auf einem weiteren die Verpackungsangaben zum Inhalt. | • Modellname prüfen: Titel und Merkmale sagen „Goooaliat“, der alte Stichpunkt „Goooaliat Football Table“.<br>• Ein Bild der Lagerspuren am Karton würde Rückfragen ersparen. |

claude-opus-5-5: Fehler: Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."}

## Notes on this run (by hand; a rerun replaces this file)

- Opus did not answer: the Anthropic API refused every call with "credit balance is too low"
  (2026-12-12, 18:30 UTC); the app's own AI calls fail the same way until credits are added.
  Rerun the command at the top of docs/spikes/openai-compare.test.ts then to fill the Opus
  column. Until then the Opus reference is docs/spikes/ai-latency.md (other offers, more
  pictures): draft (medium, 5-7 pictures) 11.6-18.2 s, picture set 5.6-13.0 s, text review
  18.2-19.0 s.
- The column "recorded" is a placeholder the debug-run agent wrote while testing (e.g.
  "Runde 2 vom Agenten"); the review of 0026 and the picture set were deliberately left
  unanswered there. It is no quality reference.
- The requests are small (one picture, short texts): 2,000-3,000 input tokens. All OpenAI
  answers fit the schema on the first try (strict mode). Reasoning is adaptive: a curl probe
  (docs/spikes/openai-responses.sh) on the draft picture used 0 reasoning tokens at effort
  low and medium and 28 at high.
- In this run GPT-6.3 Astra cost 0.023-0.042 USD and GPT-6.2 Sol 0.006-0.011 USD per call.
