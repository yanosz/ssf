import { useCallback, useEffect, useState } from 'react'
import type { AppConfig, Offer } from '@shared/types'
import { missingKeys } from '@shared/secrets'
import { api } from './api'
import { OfferList } from './components/OfferList'
import { Settings } from './components/Settings'
import { Wizard } from './wizard/Wizard'

type View = { kind: 'list' } | { kind: 'settings' } | { kind: 'wizard'; offerId: string }

function App(): React.JSX.Element {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [offers, setOffers] = useState<Offer[]>([])
  const [view, setView] = useState<View>({ kind: 'list' })

  const reloadOffers = useCallback(() => api.listOffers().then(setOffers), [])
  // Scheduled/live offers: ask eBay whether they sold or ended (Id 9), quietly in the background.
  const refreshStatuses = useCallback(() => api.refreshListingStatuses().then(setOffers), [])

  useEffect(() => {
    api.getConfig().then((loaded) => {
      setConfig(loaded)
      // first start: begin in Einstellungen and stay there, so the result of picking the picture
      // folder (pictures found / error) is visible
      if (!loaded.pictureFolder) setView({ kind: 'settings' })
    })
    // same for missing API keys: Einstellungen asks for them and says where to find them
    Promise.all([api.secretsStatus(), api.ebayStatus()]).then(([secrets, ebay]) => {
      if (missingKeys(secrets, ebay.env).length > 0) setView({ kind: 'settings' })
    })
    reloadOffers().then(refreshStatuses)
  }, [reloadOffers, refreshStatuses])

  const updateOffer = useCallback((offer: Offer) => {
    setOffers((list) => list.map((o) => (o.id === offer.id ? offer : o)))
    api
      .saveOffer(offer)
      .then((saved) => setOffers((list) => list.map((o) => (o.id === saved.id ? saved : o))))
  }, [])

  if (!config) return <main />

  const current = view.kind === 'wizard' ? offers.find((o) => o.id === view.offerId) : undefined

  return (
    <main>
      <header className="row">
        <h1>SSF - sell. stuff. fast.</h1>
        <span className="spacer" />
        {view.kind !== 'list' && (
          <button className="link" onClick={() => setView({ kind: 'list' })}>
            Angebote
          </button>
        )}
        <button className="link" onClick={() => setView({ kind: 'settings' })}>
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
          onChange={updateOffer}
          onClose={() => setView({ kind: 'list' })}
        />
      ) : (
        <OfferList
          offers={offers}
          onNew={() =>
            api.createOffer().then((offer) => {
              setOffers((list) => [offer, ...list])
              setView({ kind: 'wizard', offerId: offer.id })
            })
          }
          onOpen={(offer) => setView({ kind: 'wizard', offerId: offer.id })}
          onDelete={(offer) => api.deleteOffer(offer.id).then(reloadOffers)}
        />
      )}
    </main>
  )
}

export default App
