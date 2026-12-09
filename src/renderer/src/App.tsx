import { useCallback, useEffect, useRef, useState } from 'react'
import { applyDraftOutcome } from '@shared/ai/outcomes'
import { DEFAULT_SORT, type ListSort, type ViewKey } from '@shared/platform'
import type { AppConfig, Offer } from '@shared/types'
import { missingKeys } from '@shared/secrets'
import { api } from './api'
import { errorText } from './format'
import { HandlingTimes } from './components/HandlingTimes'
import { OfferList, type StartRefresh } from './components/OfferList'
import { Settings } from './components/Settings'
import { Wizard } from './wizard/Wizard'

type View =
  | { kind: 'list' }
  | { kind: 'settings' }
  | { kind: 'handling' }
  | { kind: 'wizard'; offerId: string }

function App(): React.JSX.Element {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [offers, setOffers] = useState<Offer[]>([])
  const [view, setView] = useState<View>({ kind: 'list' })
  // which place to sell the offer list shows (Id 39); it stays while the app runs
  const [listView, setListView] = useState<ViewKey>('ebay')
  // and, next to it, the status filter of each view and the order of the list
  const [listStatus, setListStatus] = useState<Record<ViewKey, string | null>>({
    ebay: null,
    kleinanzeigen: null,
    finn: null
  })
  const [listSort, setListSort] = useState<ListSort>(DEFAULT_SORT)
  // Bearbeitungszeiten is sending changes to eBay (Id 41): leaving the page would hide their outcome
  const [sending, setSending] = useState(false)

  const reloadOffers = useCallback(() => api.listOffers().then(setOffers), [])
  // the start refresh as the offer list shows it (Id 9); null: nothing to show, or closed
  const [refresh, setRefresh] = useState<StartRefresh | null>(null)

  // The newest state of every offer, also before React has rendered it: AI results are applied
  // to it, so a result never overwrites another one or my typing (Id 37).
  const latest = useRef(new Map<string, Offer>())
  useEffect(() => {
    latest.current = new Map(offers.map((o) => [o.id, o]))
  }, [offers])

  // Scheduled, live and ended offers: ask eBay whether they sold, ended or were relisted (Id 9).
  // The list says that it asks and then what changed, so it never changes unexplained.
  const refreshStatuses = useCallback(() => {
    setRefresh({ running: true })
    api.refreshListingStatuses().then(
      (result) => {
        // only what eBay changed: anything else may be newer here than in the main process
        const changed = new Map<string, Offer>()
        for (const { id } of result.changes) {
          const now = result.offers.find((o) => o.id === id)
          const mine = latest.current.get(id)
          if (!now || !mine) continue
          const merged = { ...mine, status: now.status, ebay: now.ebay, updatedAt: now.updatedAt }
          latest.current.set(id, merged)
          changed.set(id, merged)
        }
        setOffers((list) => list.map((o) => changed.get(o.id) ?? o))
        setRefresh(
          result.asked === 0
            ? null
            : { running: false, changes: result.changes, problem: result.problem }
        )
      },
      (error) =>
        setRefresh({
          running: false,
          changes: [],
          problem: `eBay konnte nicht gefragt werden: ${errorText(error)}`
        })
    )
  }, [])

  useEffect(() => {
    // No picture folder is fine: pictures come from the phone (Id 29), the folder is optional.
    api.getConfig().then(setConfig)
    // missing API keys: start in Einstellungen, which asks for them and says where to find them
    Promise.all([api.secretsStatus(), api.ebayStatus()]).then(([secrets, ebay]) => {
      if (missingKeys(secrets, ebay.env).length > 0) setView({ kind: 'settings' })
    })
    reloadOffers().then(refreshStatuses)
  }, [reloadOffers, refreshStatuses])

  const updateOffer = useCallback((offer: Offer) => {
    latest.current.set(offer.id, offer)
    setOffers((list) => list.map((o) => (o.id === offer.id ? offer : o)))
    api.saveOffer(offer).then((saved) => {
      // only while nothing newer came meanwhile; an older save must not undo a newer change
      if (latest.current.get(saved.id) !== offer) return
      latest.current.set(saved.id, saved)
      setOffers((list) => list.map((o) => (o === offer ? saved : o)))
    })
  }, [])
  /** Changes the offer as it stands right now, e.g. by applying the outcome of an AI call. */
  const applyToOffer = useCallback(
    (id: string, change: (offer: Offer) => Offer) => {
      const offer = latest.current.get(id)
      if (offer) updateOffer(change(offer))
    },
    [updateOffer]
  )
  // a draft round from the research window's "Übernehmen" (Id 13), whatever the app shows
  useEffect(
    () =>
      api.onDraftOutcome((offerId, outcome) =>
        applyToOffer(offerId, (offer) => applyDraftOutcome(offer, outcome))
      ),
    [applyToOffer]
  )

  // The ad number, once I published the form in the Kleinanzeigen window (Id 32), and the
  // FINN-kode, once FINN's form made the draft (Id 40): taken into the offer as it stands,
  // whatever the app shows then; the offer list shows it too (Id 39).
  useEffect(
    () =>
      api.onOfferUpdated((updated) =>
        applyToOffer(updated.id, (offer) => ({
          ...offer,
          kleinanzeigen: updated.kleinanzeigen,
          finn: updated.finn
        }))
      ),
    [applyToOffer]
  )

  if (!config) return <main />

  const current = view.kind === 'wizard' ? offers.find((o) => o.id === view.offerId) : undefined

  return (
    <main>
      <header className="row">
        <h1>SSF - sell. stuff. fast.</h1>
        <span className="spacer" />
        {view.kind !== 'list' && (
          <button className="link" disabled={sending} onClick={() => setView({ kind: 'list' })}>
            Angebote
          </button>
        )}
        <button className="link" disabled={sending} onClick={() => setView({ kind: 'settings' })}>
          Einstellungen
        </button>
      </header>

      {view.kind === 'settings' ? (
        <Settings config={config} onChange={setConfig} />
      ) : current ? (
        <Wizard
          offer={current}
          otherOffers={offers.filter((o) => o.id !== current.id)}
          config={config}
          onConfig={setConfig}
          onChange={updateOffer}
          onUpdate={(change) => applyToOffer(current.id, change)}
          onClose={() => setView({ kind: 'list' })}
        />
      ) : view.kind === 'handling' ? (
        <HandlingTimes
          offers={offers}
          onOffers={(asked) => {
            // only what eBay said (sold, ended, deleted, live): everything else in an offer may
            // be newer here than in the snapshot the main process read
            const status = new Map(asked.map((o) => [o.id, o]))
            setOffers((list) =>
              list.map((o) => {
                const now = status.get(o.id)
                return now && now.status !== o.status ? now : o
              })
            )
          }}
          onOfferSaved={(saved) => {
            latest.current.set(saved.id, saved)
            setOffers((list) => list.map((o) => (o.id === saved.id ? saved : o)))
          }}
          onConfig={setConfig}
          onBusy={setSending}
          onBack={() => setView({ kind: 'list' })}
        />
      ) : (
        <OfferList
          offers={offers}
          view={listView}
          onView={setListView}
          status={listStatus[listView]}
          onStatus={(status) => setListStatus((all) => ({ ...all, [listView]: status }))}
          sort={listSort}
          onSort={setListSort}
          onNew={(platform) =>
            api.createOffer(platform).then((offer) => {
              latest.current.set(offer.id, offer)
              setOffers((list) => [offer, ...list])
              setView({ kind: 'wizard', offerId: offer.id })
            })
          }
          refresh={refresh}
          onCloseRefresh={() => setRefresh(null)}
          onHandling={() => setView({ kind: 'handling' })}
          onOpen={(offer) => setView({ kind: 'wizard', offerId: offer.id })}
          onDelete={(offer) => api.deleteOffer(offer.id).then(reloadOffers)}
        />
      )}
    </main>
  )
}

export default App
