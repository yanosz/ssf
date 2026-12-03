import { canBeListed } from '@shared/listingChecks'
import type { Offer } from '@shared/types'
import { api } from '../api'

interface Props {
  offers: Offer[]
  onNew: () => void
  onOpen: (offer: Offer) => void
  onDelete: (offer: Offer) => void
}

const STATUS_LABEL: Record<Offer['status'], string> = {
  draft: 'Entwurf',
  scheduled: 'Geplant bei eBay',
  live: 'Online',
  sold: 'Verkauft',
  ended: 'Beendet',
  discarded: 'Verworfen',
  deleted: 'Bei eBay gelöscht'
}

export function OfferList({ offers, onNew, onOpen, onDelete }: Props): React.JSX.Element {
  return (
    <section>
      <div className="row">
        <h2>Angebote</h2>
        <span className="spacer" />
        <button className="primary" onClick={onNew}>
          Neues Angebot
        </button>
      </div>
      {offers.length === 0 ? (
        <p className="muted">Noch keine Angebote. Leg mit „Neues Angebot“ los.</p>
      ) : (
        <ul className="offer-list">
          {offers.map((offer) => (
            <li key={offer.id} className="row">
              <button className="link" onClick={() => onOpen(offer)}>
                {offer.title || 'Ohne Titel'}
              </button>
              <span className="muted">
                {offer.pictureIds.length} Bilder · {STATUS_LABEL[offer.status]} ·{' '}
                {new Date(offer.updatedAt).toLocaleString('de-DE')}
              </span>
              <span className="spacer" />
              {offer.ebay.url && (
                <button className="link" onClick={() => api.openExternal(offer.ebay.url!)}>
                  Auf eBay ansehen
                </button>
              )}
              {canBeListed(offer.status) && (
                <button
                  className="danger"
                  onClick={() =>
                    window.confirm(`Angebot „${offer.title || 'Ohne Titel'}“ löschen?`) &&
                    onDelete(offer)
                  }
                >
                  Löschen
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
