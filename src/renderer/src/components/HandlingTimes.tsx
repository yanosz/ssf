import { useEffect, useState } from 'react'
import {
  handlingCandidates,
  handlingRow,
  type HandlingRow,
  type HandlingTime
} from '@shared/handlingUpdate'
import {
  HANDLING_DAYS_ALLOWED,
  addBusinessDays,
  isoDate,
  parseIsoDate
} from '@shared/shipping/handling'
import type { AppConfig, Offer } from '@shared/types'
import { api } from '../api'
import { formatDay, shortDay } from '../format'
import { MiniCalendar } from './MiniCalendar'

interface Props {
  offers: Offer[]
  /** All offers as they are after eBay was asked: a listing may have sold or ended meanwhile. */
  onOffers: (offers: Offer[]) => void
  /** An offer the main process saved after eBay took its new handling time. */
  onOfferSaved: (offer: Offer) => void
  onConfig: (config: AppConfig) => void
  /** True while changes go to eBay: the app must not leave the page, which reports their outcome. */
  onBusy: (busy: boolean) => void
  onBack: () => void
}

/** What happened to a row since "ändern" was clicked; a string is why eBay did not change it. */
type Sent = 'sending' | 'done' | { failed: string }

const days = (n: number): string => `${n} Werktag${n === 1 ? '' : 'e'}`

/** "3 Werktage (bis Mo., 14.12.)": the time and the latest day to ship if it sold today. */
function daysAndDay(n: number, today: Date): string {
  return `${days(n)} (bis ${shortDay(addBusinessDays(today, n))})`
}

/** Why a row has no proposal; null where it has one. */
function noProposal(row: HandlingRow): string | null {
  if (row.state === 'noDay' || row.state === 'dayPassed') return 'Tag im Kalender wählen'
  if (row.state === 'tooFar') return 'über 30 Werktage, lässt eBay nicht zu'
  return null
}

/**
 * Bearbeitungszeiten (Id 41): the running fixed-price listings with the handling time eBay has
 * and the one that fits my post-office day now; the ticked rows are changed on eBay.
 */
export function HandlingTimes({
  offers,
  onOffers,
  onOfferSaved,
  onConfig,
  onBusy,
  onBack
}: Props): React.JSX.Element {
  /** What eBay has per offer; null while it is being asked. */
  const [times, setTimes] = useState<Record<string, HandlingTime> | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  /**
   * What I chose for all rows: a post-office day in the calendar, or without a date the business
   * days I need to get there. null = every row counts to its offer's own day.
   */
  const [choice, setChoice] = useState<{ day: string } | { days: number } | null>(null)
  /** Rows I unticked; every other row with a change is ticked. */
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set())
  const [sent, setSent] = useState<Record<string, Sent>>({})
  /** While the ticked rows go to eBay: "2 von 3". */
  const [progress, setProgress] = useState<string | null>(null)
  const [result, setResult] = useState<{ done: number; failed: string[] } | null>(null)

  useEffect(() => {
    let gone = false
    api
      .readHandlingTimes()
      .then((read) => {
        if (gone) return
        onOffers(read.offers)
        setTimes(read.times)
        setReadError(read.error)
      })
      .catch((e: unknown) => {
        if (gone) return
        setTimes({})
        setReadError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      gone = true
    }
    // asked once, when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const today = new Date()
  const busy = progress !== null
  // a time without a date stands for the day it reaches from today, which the offer then keeps
  const picked = !choice
    ? null
    : 'day' in choice
      ? choice.day
      : isoDate(addBusinessDays(today, choice.days))
  const rows = handlingCandidates(offers).map((offer) => {
    const row = handlingRow(offer, times?.[offer.id], picked, today)
    return { offer, row, ticked: row.state === 'change' && !unticked.has(offer.id) }
  })
  const ticked = rows.filter((r) => r.ticked)

  const choose = (next: typeof choice): void => {
    setChoice(next)
    // other proposals: what I unticked and what was sent belonged to the old ones
    setUnticked(new Set())
    setSent({})
    setResult(null)
  }

  const send = async (): Promise<void> => {
    const failed: string[] = []
    let done = 0
    setResult(null)
    onBusy(true)
    try {
      for (const [index, { offer, row }] of ticked.entries()) {
        setProgress(`${index + 1} von ${ticked.length}`)
        setSent((s) => ({ ...s, [offer.id]: 'sending' }))
        const proposed = row.proposed!
        const change = await api
          .setHandlingTime(offer.id, proposed, row.day!)
          .catch((e: unknown) => ({ offer, error: e instanceof Error ? e.message : String(e) }))
        // also without success: a listing that sold or ended meanwhile leaves the list
        if (change.offer !== offer) onOfferSaved(change.offer)
        const { error } = change
        if (error === null) {
          done++
          setTimes((t) => ({ ...t, [offer.id]: { days: proposed, error: null } }))
        } else {
          failed.push(`„${offer.title || 'Ohne Titel'}“: ${error}`)
        }
        setSent((s) => ({ ...s, [offer.id]: error === null ? 'done' : { failed: error } }))
      }
      // what I chose for all is when I go next: the default for the next offer (Id 26)
      if (picked && done > 0) await api.rememberShipByDate(picked).then(onConfig, () => undefined)
    } finally {
      setProgress(null)
      setResult({ done, failed })
      onBusy(false)
    }
  }

  return (
    <section className="handling">
      <div className="row">
        <h2>Bearbeitungszeiten</h2>
        <span className="spacer" />
        <button className="link" disabled={busy} onClick={onBack}>
          ‹ Zurück zu den Angeboten
        </button>
      </div>
      <p className="muted">
        Laufende Festpreisangebote mit Versand. Ihre Bearbeitungszeit gilt ab dem Tag, an dem jemand
        kauft, und steht bei eBay noch so, wie sie beim Einstellen gezählt wurde. Auktionen fehlen
        hier: Sie enden an einem festen Tag, für den ihre Bearbeitungszeit gewählt wurde.
      </p>

      {times === null ? (
        <p className="notice busy">
          <span className="spinner" />
          Frage eBay nach den Bearbeitungszeiten …
        </p>
      ) : readError ? (
        <p className="notice error">eBay konnte nicht gefragt werden: {readError}</p>
      ) : rows.length === 0 ? (
        <p>Zurzeit läuft kein Festpreisangebot mit Versand.</p>
      ) : (
        <>
          <div className="ship-when">
            <div>
              <h3>Wann kannst du zur Post?</h3>
              <p>
                Jede Zeile rechnet mit dem Posttag ihres Angebots. Für alle Zeilen auf einmal: Klick
                einen Tag im Kalender (ein zweiter Klick nimmt ihn zurück), oder wähl ohne Datum,
                wie lange du nach einem Kauf bis zur Post brauchst.
              </p>
              <label className="row">
                Ohne Datum:
                <select
                  value={choice && 'days' in choice ? choice.days : ''}
                  disabled={busy}
                  onChange={(e) =>
                    choose(e.target.value === '' ? null : { days: Number(e.target.value) })
                  }
                >
                  <option value="">Zeit bis zur Post wählen …</option>
                  {HANDLING_DAYS_ALLOWED.map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'noch am Tag des Kaufs' : days(n)}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                <strong>
                  {!choice
                    ? 'Es gelten die Posttage der einzelnen Angebote.'
                    : 'day' in choice
                      ? `Für alle Zeilen: Posttag ${formatDay(parseIsoDate(choice.day))}`
                      : `Für alle Zeilen: ${days(choice.days)} bis zur Post`}
                </strong>
              </p>
              <p className="muted">
                „bis“ ist der späteste Versandtag, den eBay dem Käufer nennt, wenn er heute kauft.
              </p>
            </div>
            <MiniCalendar
              value={choice && 'day' in choice ? choice.day : null}
              marks={{}}
              onChange={(iso) =>
                choose(choice && 'day' in choice && choice.day === iso ? null : { day: iso })
              }
              disabled={busy}
            />
          </div>

          <table className="offer-table handling-table">
            <thead>
              <tr>
                <th>Titel</th>
                <th>Posttag</th>
                <th>Bisher bei eBay</th>
                <th>Neu</th>
                <th>Ändern</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ offer, row, ticked: isTicked }) => {
                const title = offer.title || 'Ohne Titel'
                const time = times[offer.id]
                const hint = noProposal(row)
                const state = sent[offer.id]
                return (
                  <tr key={offer.id}>
                    <td className="title" title={title}>
                      {title}
                    </td>
                    <td className={row.state === 'dayPassed' ? 'error' : undefined}>
                      {row.day
                        ? `${shortDay(parseIsoDate(row.day))}${row.state === 'dayPassed' ? ' (vorbei)' : ''}`
                        : 'fehlt'}
                    </td>
                    {row.current !== null ? (
                      <td>{daysAndDay(row.current, today)}</td>
                    ) : (
                      <td className="error" title={time?.error ?? ''}>
                        {time?.error ?? 'eBay nennt keine'}
                      </td>
                    )}
                    {row.proposed !== null ? (
                      <td>{daysAndDay(row.proposed, today)}</td>
                    ) : (
                      <td className="muted">{hint}</td>
                    )}
                    <td>
                      {row.state === 'change' ? (
                        <input
                          type="checkbox"
                          aria-label={`„${title}“ ändern`}
                          checked={isTicked}
                          disabled={busy}
                          onChange={() => {
                            const next = new Set(unticked)
                            if (isTicked) next.add(offer.id)
                            else next.delete(offer.id)
                            setUnticked(next)
                          }}
                        />
                      ) : row.state === 'same' ? (
                        <span className="muted">passt</span>
                      ) : null}
                    </td>
                    <td>
                      {state === 'sending' ? (
                        <>
                          <span className="spinner" />
                          wird geändert …
                        </>
                      ) : state === 'done' ? (
                        <span className="ok">geändert</span>
                      ) : state ? (
                        <span className="error" title={state.failed}>
                          nicht geändert
                        </span>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {busy ? (
            <p className="notice busy">
              <span className="spinner" />
              Ändere bei eBay: {progress} …
            </p>
          ) : result ? (
            <p className={result.failed.length > 0 ? 'notice error' : 'notice ok'}>
              {result.failed.length === 0
                ? `${result.done === 1 ? 'Eine Bearbeitungszeit' : `${result.done} Bearbeitungszeiten`} bei eBay geändert.`
                : `${result.done} geändert, ${result.failed.length} nicht:`}
              {result.failed.map((line) => (
                <span key={line} className="failed-line">
                  {line}
                </span>
              ))}
            </p>
          ) : null}

          <div className="row">
            <span className="spacer" />
            <button
              className="primary"
              disabled={busy || ticked.length === 0}
              title={ticked.length === 0 ? 'Keine Zeile ist angehakt.' : undefined}
              onClick={() => void send()}
            >
              {ticked.length === 0
                ? 'Bearbeitungszeiten bei eBay ändern'
                : ticked.length === 1
                  ? '1 Bearbeitungszeit bei eBay ändern'
                  : `${ticked.length} Bearbeitungszeiten bei eBay ändern`}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
