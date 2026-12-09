import type { StepAiTask } from '@shared/ai/due'
import { aiModelLabel } from '@shared/ai/models'
import { langOf, type Lang } from '@shared/lang'
import type { Offer, Platform } from '@shared/types'

/**
 * The texts of what German and Norwegian offers share (Id 40): the wizard's shell, Bilder,
 * Artikel, Zustand, the text review, the picture set, the AI calls' messages, the offer list's
 * views. One object per language of the same shape (TypeScript makes `nb` have every key of
 * `de`); texts with values in them are functions. What exists for one place only (the eBay
 * pages, the Kleinanzeigen summary, the finn.no price and summary pages) keeps its text inline,
 * in that place's language.
 */
const de = {
  /** The `lang` of the text fields, for the spellchecker (Id 27). */
  lang: 'de',
  /** Dates and numbers. */
  locale: 'de-DE',
  wizard: {
    platformTitle: 'Wofür dieses Angebot angelegt ist',
    /** What "Weiter" starts in the next step (Id 35). */
    start: {
      draft: 'Entwurf erstellen lassen',
      details: 'Kategorie und Merkmale vorschlagen lassen',
      price: 'Preis vorschlagen lassen',
      pictures: 'Bilder zusammenstellen lassen'
    } as Record<StepAiTask, string>,
    /** How the footer names a call that runs in the background. */
    background: {
      draft: 'Entwurf',
      details: 'Kategorie & Merkmale',
      price: 'Preis',
      pictures: 'Bilder'
    } as Record<StepAiTask, string>,
    backgroundAspects: 'Merkmale',
    inBackground: (tasks: string): string => `Im Hintergrund: ${tasks} …`,
    review: 'Textprüfung',
    reviewReady: 'Textprüfung fertig',
    reviewFailed: 'Textprüfung fehlgeschlagen',
    /** The refresh of a step (Id 38). */
    refresh: {
      item: {
        label: 'Entwurf neu',
        title:
          'Die KI schreibt aus denselben Bildern einen neuen Entwurf (Titel, Beschreibung, Stichpunkte, Merkmale, Maße). Danach laufen wie nach jedem Entwurf Textprüfung, Kategorie & Merkmale und, wenn nötig, die Bilder.'
      },
      details: {
        label: 'Kategorie & Merkmale neu',
        title:
          'Die KI schlägt die eBay-Kategorie neu vor und füllt ihre Merkmale aus. Eine selbst gewählte Kategorie bleibt, dann füllt sie nur die Merkmale.'
      },
      price: {
        label: 'Preis neu',
        title:
          'Sucht die Vergleichsangebote neu und lässt die KI den Preis neu schätzen. Preise, die du eingetragen hast, bleiben.'
      },
      summary: {
        label: 'Bilder neu',
        title: 'Die KI stellt die Bilder für eBay neu aus deiner Auswahl zusammen.'
      }
    },
    redraftConfirm:
      'Du hast Titel, Beschreibung oder Stichpunkte seit dem letzten Entwurf geändert. Der neue Entwurf ersetzt sie. Trotzdem neu erstellen?',
    costCap: (usd: number): string => `Kostenlimit von ${usd} USD für diesen Artikel erreicht.`,
    close: 'Schließen',
    back: 'Zurück',
    next: 'Weiter',
    nextWith: (start: string): string => `Weiter: ${start}`,
    nextStartsAi: 'Geht weiter und startet die KI'
  },
  /** "KI-Kosten 0,123 USD von max. 5,00 USD" (Id 23). */
  aiCost: (spent: string, cap: string): string => `KI-Kosten ${spent} von max. ${cap}`,
  /** A model's short name, e.g. "Opus schnell" (Id 37). */
  modelLabel: (id: string): string => aiModelLabel(id),
  pictures: {
    heading: 'Bilder auswählen',
    connectPhone: 'Handy verbinden',
    hint: (count: number): string =>
      `Reihenfolge = Klickreihenfolge, das erste Bild wird das Titelbild. ${count} ausgewählt. Wähle ruhig großzügig: Die Bilder für eBay (Titelbild, Zuschnitt, ohne Doppelte) stellt die KI in der Zusammenfassung daraus zusammen.`,
    older: 'Ältere Bilder anzeigen',
    shownOf: (shown: number, total: number): string => `${shown} von ${total} Bildern`,
    empty:
      'Noch keine Bilder. Über „Handy verbinden“ schickst du Fotos direkt vom iPhone; alternativ legst du unter „Einstellungen“ einen Bilderordner fest. Neue Bilder erscheinen hier automatisch.',
    usedElsewhere: 'verwendet',
    noPreview: 'Keine Vorschau'
  },
  phone: {
    qrAlt: 'QR-Code der Upload-Seite',
    help: 'Einmal mit der iPhone-Kamera scannen und die Seite in Safari über „Teilen“ > „Zum Home-Bildschirm“ ablegen. iPhone und Mac müssen im selben WLAN sein; neue Fotos erscheinen sofort hier und sind gleich für dieses Angebot ausgewählt.'
  },
  item: {
    heading: 'Artikel',
    drafting: 'Die KI schaut sich die Bilder an …',
    researchBusy: 'Die KI liest die Seite aus dem Recherche-Fenster und überarbeitet den Entwurf …',
    researchFailed: (error: string): string => `Übernehmen fehlgeschlagen: ${error}`,
    researchDone: 'Seite übernommen, der Entwurf unten ist aktualisiert. Bitte prüfen.',
    retry: 'Nochmal',
    recognised: 'Erkannt:',
    confidence: { low: 'unsicher', medium: 'ziemlich sicher', high: 'sicher' },
    barcodes: (count: number, eans: string): string =>
      `${count} Strichcodes gelesen (EAN ${eans}): mehrere Produkte zusammen, deshalb steht keine EAN bei den Merkmalen.`,
    barcode: (ean: string, matches: number): string =>
      `Strichcode gelesen: EAN ${ean}, ${
        matches === 0
          ? 'bei eBay nennt sie gerade kein Angebot'
          : `${matches} ${matches === 1 ? 'Angebot' : 'Angebote'} bei eBay damit gefunden`
      }. Die EAN steht bei den Merkmalen.`,
    title: 'Titel',
    description: 'Beschreibung',
    descriptionHint: '(ein Satz, steht über den Stichpunkten)',
    bullets: 'Stichpunkte',
    bulletsHint: '(alle Details, eine Zeile pro Punkt)',
    correction: 'Stimmt was nicht? Korrektur an die KI',
    correctionPlaceholder: 'z.B. Das ist kein Neoprenanzug, sondern ein UV-Schwimmanzug',
    correct: 'Korrigieren',
    research: 'Online nachschlagen',
    /** The review button's tooltip per state (Id 36). */
    reviewTitle: {
      idle: 'Die KI prüft den Text nach jedem Entwurf von selbst im Hintergrund; ist sie fertig, steht es hier. Ein Klick prüft den Text, wie er gerade dasteht, z.B. nach eigenen Änderungen.',
      running:
        'Die KI prüft den Text im Hintergrund; ist sie fertig, steht es hier. Ein Klick öffnet die Prüfung, sobald sie fertig ist, solange du im Schritt Artikel bleibst.',
      ready:
        'Die Textprüfung ist fertig. Ein Klick zeigt den Vorschlag, und du entscheidest, ob du ihn übernimmst.',
      failed: (error: string): string =>
        `Textprüfung fehlgeschlagen: ${error}\nEin Klick zeigt den Fehler.`
    },
    reviewStart: 'Text prüfen lassen',
    reviewRunning: 'Text wird geprüft …',
    reviewArmed: 'Öffnet, sobald fertig …',
    reviewView: 'Textprüfung ansehen',
    reviewFailed: '⚠ Textprüfung fehlgeschlagen',
    rounds: (count: number): string => `${count} ${count === 1 ? 'Runde' : 'Runden'}`,
    lastModel: (model: string): string => ` (letzte: ${model})`
  },
  condition: {
    heading: 'Zustand',
    text: 'Beschreibung des Zustands',
    textHint: (ad: boolean): string =>
      `(Mängel, fehlende Teile, Alter, Nutzung; steht so ${ad ? 'in der Anzeige' : 'im Angebot'})`,
    placeholder:
      'z.B. Zwei Jahre genutzt, kleiner Fleck am linken Ärmel, Reißverschluss einwandfrei'
  },
  /** "Text prüfen lassen" (Id 36). */
  reviewDialog: {
    ariaLabel: 'Text prüfen',
    heading: 'Textprüfung',
    failed: (error: string): string => `Prüfung fehlgeschlagen: ${error}`,
    changedSince:
      'Du hast Beschreibung oder Stichpunkte geändert, während die KI geprüft hat. Links steht der geprüfte Text; „Übernehmen“ ersetzt auch deine Änderungen.',
    remarks: 'Hinweise (nicht im Angebot):',
    now: 'Jetzt',
    noDescription: '(keine Beschreibung)',
    bulletCount: (count: number): string => `${count} Stichpunkte`,
    proposal: 'Vorschlag',
    proposalCount: (count: number): string => `${count} Stichpunkte; markiert ist, was sich ändert`,
    noProposal: 'Kein Vorschlag.',
    discard: 'Verwerfen',
    close: 'Schließen',
    apply: 'Übernehmen'
  },
  /** The pictures as they go out (Id 24). */
  pictureSet: {
    photos: (count: number): string => `(${count} Fotos)`,
    remove: 'Dieses Bild nicht verwenden',
    leftOut: (reason: string): string =>
      `Weggelassen: ${reason}. Anklicken, um es doch zu verwenden.`,
    proposed: (count: number, leftOut: number, joined: number, max: number): string =>
      `Vorschlag der KI: ${count} ${count === 1 ? 'Bild' : 'Bilder'}, zugeschnitten und aufrecht${
        leftOut > 0
          ? `; ${leftOut} fast gleiche${leftOut === 1 ? 's' : ''} weggelassen (blass, anklicken zum Verwenden)`
          : ''
      }${
        joined > 0
          ? `; eBay nimmt höchstens ${max} Bilder, deshalb ${joined === 1 ? 'zeigt 1 Bild' : `zeigen ${joined} Bilder`} mehrere Fotos desselben Teils nebeneinander`
          : ''
      }.`,
    mine: 'Deine Bilder, wie ausgewählt.',
    useOriginals: 'Meine Originale verwenden',
    useProposal: 'Vorschlag der KI verwenden',
    propose: 'Bilder zusammenstellen lassen',
    failed: (error: string, place: string): string =>
      `Der Bildvorschlag hat nicht geklappt (${error}). Ohne ihn gehen deine Bilder unverändert zu ${place}.`
  },
  /** Errors of the background calls (Id 37). */
  ai: {
    aspectsNotFilled: (error: string): string =>
      `Kategorie gewählt, aber die Merkmale hat die KI nicht ausgefüllt: ${error}`,
    detailsFailed: (reason: string): string =>
      `Kategorie und Merkmale vorschlagen hat nicht geklappt: ${reason}`,
    aspectsFailed: (reason: string): string => `Merkmale ausfüllen hat nicht geklappt: ${reason}`
  },
  /** A view of Angebote (Id 39). */
  list: {
    newOffer: (place: string): string => `Neues Angebot für ${place}`,
    empty: (place: string): string =>
      `Noch keine Angebote für ${place}. Leg mit „Neues Angebot für ${place}“ los.`,
    columns: { title: 'Titel', pictures: 'Bilder', status: 'Status', changed: 'Geändert' },
    /** The status filter (Id 39): "Alle (19)", then one entry per status. */
    allStatuses: 'Alle',
    filterTitle: 'Nur Angebote mit diesem Status zeigen',
    sortTitle: 'Klicken sortiert nach dieser Spalte, noch ein Klick dreht die Reihenfolge um',
    untitled: 'Ohne Titel',
    view: 'Ansehen',
    delete: 'Löschen',
    deleteConfirm: (title: string, offer: Offer): string =>
      `Angebot „${title}“ löschen?${
        offer.kleinanzeigen
          ? ' Die Anzeige bei Kleinanzeigen bleibt bestehen; dort löschst du sie selbst.'
          : ''
      }`
  },
  /** The toolbar of the research window (Id 13). */
  research: {
    windowTitle: 'Recherche',
    back: 'Zurück',
    forward: 'Vor',
    address: 'Adresse oder Suchbegriff',
    take: 'Übernehmen',
    takeTitle: 'Diese Seite an die KI geben',
    reading: 'KI liest …',
    readingPage: 'KI liest die Seite …',
    error: (error: string): string => `Fehler: ${error}`,
    done: 'Übernommen ✓ – Entwurf im Hauptfenster prüfen'
  }
}

export type Texts = typeof de

const nb: Texts = {
  lang: 'nb',
  locale: 'nb-NO',
  wizard: {
    platformTitle: 'Hvor denne annonsen skal legges ut',
    start: {
      draft: 'La KI-en lage et utkast',
      details: 'La KI-en foreslå kategori og egenskaper',
      price: 'La KI-en foreslå en pris',
      pictures: 'La KI-en sette sammen bildene'
    },
    background: {
      draft: 'Utkast',
      details: 'Kategori og egenskaper',
      price: 'Pris',
      pictures: 'Bilder'
    },
    backgroundAspects: 'Egenskaper',
    inBackground: (tasks) => `I bakgrunnen: ${tasks} …`,
    review: 'Tekstsjekk',
    reviewReady: 'Tekstsjekken er ferdig',
    reviewFailed: 'Tekstsjekken mislyktes',
    refresh: {
      item: {
        label: 'Nytt utkast',
        title:
          'KI-en skriver et nytt utkast fra de samme bildene (tittel, beskrivelse, punkter). Etterpå kjører tekstsjekken og, om nødvendig, bildene, som etter hvert utkast.'
      },
      details: {
        label: 'Ny kategori og egenskaper',
        title: 'KI-en foreslår kategori og egenskaper på nytt.'
      },
      price: {
        label: 'Ny pris',
        title:
          'KI-en anslår prisen og pakkestørrelsen på nytt. En pris eller pakkestørrelse du har valgt selv, blir stående.'
      },
      summary: {
        label: 'Nye bilder',
        title: 'KI-en setter sammen bildene til annonsen på nytt fra utvalget ditt.'
      }
    },
    redraftConfirm:
      'Du har endret tittel, beskrivelse eller punkter siden forrige utkast. Det nye utkastet erstatter dem. Vil du lage det likevel?',
    costCap: (usd) => `Kostnadsgrensen på ${usd} USD for denne annonsen er nådd.`,
    close: 'Lukk',
    back: 'Tilbake',
    next: 'Videre',
    nextWith: (start) => `Videre: ${start}`,
    nextStartsAi: 'Går videre og starter KI-en'
  },
  aiCost: (spent, cap) => `KI-kostnader ${spent} av maks. ${cap}`,
  modelLabel: (id) => aiModelLabel(id, 'nb'),
  pictures: {
    heading: 'Velg bilder',
    connectPhone: 'Koble til mobilen',
    hint: (count) =>
      `Rekkefølgen er den du klikker i, det første bildet blir forsidebildet. ${count} valgt. Velg gjerne rikelig: KI-en setter sammen bildene til annonsen (forsidebilde, beskjæring, uten dubletter) i oppsummeringen.`,
    older: 'Vis eldre bilder',
    shownOf: (shown, total) => `${shown} av ${total} bilder`,
    empty:
      'Ingen bilder ennå. Med «Koble til mobilen» sender du bilder rett fra iPhonen; ellers kan du velge en bildemappe under «Einstellungen». Nye bilder dukker opp her av seg selv.',
    usedElsewhere: 'brukt',
    noPreview: 'Ingen forhåndsvisning'
  },
  phone: {
    qrAlt: 'QR-kode til opplastingssiden',
    help: 'Skann én gang med iPhone-kameraet og legg siden på Hjem-skjermen i Safari med «Del» > «Legg til på Hjem-skjerm». iPhone og Mac må være på samme Wi-Fi; nye bilder dukker opp her med en gang og er valgt for denne annonsen.'
  },
  item: {
    heading: 'Artikkel',
    drafting: 'KI-en ser på bildene …',
    researchBusy: 'KI-en leser siden fra søkevinduet og skriver om utkastet …',
    researchFailed: (error) => `«Bruk siden» mislyktes: ${error}`,
    researchDone: 'Siden er brukt, og utkastet under er oppdatert. Sjekk det.',
    retry: 'Prøv igjen',
    recognised: 'Gjenkjent:',
    confidence: { low: 'usikker', medium: 'ganske sikker', high: 'sikker' },
    barcodes: (count, eans) => `${count} strekkoder lest (EAN ${eans}): flere produkter sammen.`,
    barcode: (ean) => `Strekkode lest: EAN ${ean}.`,
    title: 'Tittel',
    description: 'Beskrivelse',
    descriptionHint: '(én setning, står over punktene)',
    bullets: 'Punkter',
    bulletsHint: '(alle detaljer, én linje per punkt)',
    correction: 'Stemmer noe ikke? Rettelse til KI-en',
    correctionPlaceholder: 'f.eks. Det er ikke en våtdrakt, men en UV-badedrakt',
    correct: 'Korriger',
    research: 'Slå opp på nettet',
    reviewTitle: {
      idle: 'KI-en sjekker teksten av seg selv i bakgrunnen etter hvert utkast; når den er ferdig, står det her. Et klikk sjekker teksten slik den står nå, f.eks. etter egne endringer.',
      running:
        'KI-en sjekker teksten i bakgrunnen; når den er ferdig, står det her. Et klikk åpner tekstsjekken så snart den er ferdig, så lenge du blir i trinnet Artikkel.',
      ready:
        'Tekstsjekken er ferdig. Et klikk viser forslaget, og du bestemmer om du vil bruke det.',
      failed: (error) => `Tekstsjekken mislyktes: ${error}\nEt klikk viser feilen.`
    },
    reviewStart: 'Sjekk teksten',
    reviewRunning: 'Teksten sjekkes …',
    reviewArmed: 'Åpnes når den er ferdig …',
    reviewView: 'Se tekstsjekken',
    reviewFailed: '⚠ Tekstsjekken mislyktes',
    rounds: (count) => `${count} ${count === 1 ? 'runde' : 'runder'}`,
    lastModel: (model) => ` (siste: ${model})`
  },
  condition: {
    heading: 'Tilstand',
    text: 'Beskrivelse av tilstanden',
    textHint: () => '(feil, manglende deler, alder, bruk; står slik i annonsen)',
    placeholder: 'f.eks. Brukt i to år, liten flekk på venstre erme, glidelåsen fungerer fint'
  },
  reviewDialog: {
    ariaLabel: 'Sjekk teksten',
    heading: 'Tekstsjekk',
    failed: (error) => `Sjekken mislyktes: ${error}`,
    changedSince:
      'Du har endret beskrivelsen eller punktene mens KI-en sjekket dem. Til venstre står teksten som ble sjekket; «Bruk forslaget» erstatter også endringene dine.',
    remarks: 'Merknader (ikke i annonsen):',
    now: 'Nå',
    noDescription: '(ingen beskrivelse)',
    bulletCount: (count) => `${count} punkter`,
    proposal: 'Forslag',
    proposalCount: (count) => `${count} punkter; det som endres, er markert`,
    noProposal: 'Ikke noe forslag.',
    discard: 'Forkast',
    close: 'Lukk',
    apply: 'Bruk forslaget'
  },
  pictureSet: {
    photos: (count) => `(${count} bilder)`,
    remove: 'Ikke bruk dette bildet',
    leftOut: (reason) => `Utelatt: ${reason}. Klikk for å bruke det likevel.`,
    proposed: (count, leftOut, joined, max) =>
      `KI-ens forslag: ${count} ${count === 1 ? 'bilde' : 'bilder'}, beskåret og snudd riktig vei${
        leftOut > 0
          ? `; ${leftOut} nesten ${leftOut === 1 ? 'likt' : 'like'} utelatt (blekt, klikk for å bruke)`
          : ''
      }${
        joined > 0
          ? `; appen sender høyst ${max} bilder, derfor viser ${joined === 1 ? '1 bilde' : `${joined} bilder`} flere bilder av samme del side om side`
          : ''
      }.`,
    mine: 'Bildene dine, slik du valgte dem.',
    useOriginals: 'Bruk originalene mine',
    useProposal: 'Bruk KI-ens forslag',
    propose: 'La KI-en sette sammen bildene',
    failed: (error, place) =>
      `Bildeforslaget mislyktes (${error}). Uten det går bildene dine uendret til ${place}.`
  },
  ai: {
    aspectsNotFilled: (error) =>
      `Kategorien er valgt, men KI-en fylte ikke ut egenskapene: ${error}`,
    detailsFailed: (reason) => `Forslaget til kategori og egenskaper mislyktes: ${reason}`,
    aspectsFailed: (reason) => `Utfyllingen av egenskapene mislyktes: ${reason}`
  },
  list: {
    newOffer: (place) => `Ny annonse på ${place}`,
    empty: (place) => `Ingen annonser for ${place} ennå. Kom i gang med «Ny annonse på ${place}».`,
    columns: { title: 'Tittel', pictures: 'Bilder', status: 'Status', changed: 'Endret' },
    allStatuses: 'Alle',
    filterTitle: 'Vis bare annonser med denne statusen',
    sortTitle: 'Klikk for å sortere etter denne kolonnen, klikk igjen for motsatt rekkefølge',
    untitled: 'Uten tittel',
    view: 'Se',
    delete: 'Slett',
    deleteConfirm: (title, offer) =>
      `Slette «${title}»?${
        offer.finn
          ? ` Annonsen på FINN (FINN-kode ${offer.finn.finnkode}) blir liggende, enten den er et utkast eller lagt ut; der sletter du den selv.`
          : ''
      }`
  },
  research: {
    windowTitle: 'Slå opp på nettet',
    back: 'Tilbake',
    forward: 'Fram',
    address: 'Adresse eller søkeord',
    take: 'Bruk siden',
    takeTitle: 'Gi denne siden til KI-en',
    reading: 'KI-en leser …',
    readingPage: 'KI-en leser siden …',
    error: (error) => `Feil: ${error}`,
    done: 'Brukt ✓ – sjekk utkastet i hovedvinduet'
  }
}

export const TEXTS: Record<Lang, Texts> = { de, nb }

/** The texts in the language of the place an offer is made for (German, Norwegian for finn.no). */
export function textsFor(platform: Platform | undefined): Texts {
  return TEXTS[langOf(platform)]
}
