import { kleinanzeigenAdUrl } from '@shared/kleinanzeigen'
import { canBeListed } from '@shared/listingChecks'
import { VIEWS, inView, platformOfView, statusInView, type ViewKey } from '@shared/platform'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { shortDateTime } from '../format'

interface Props {
  offers: Offer[]
  /** The view that is open; it also says for which platform "Neues Angebot" creates an offer. */
  view: ViewKey
  onView: (view: ViewKey) => void
  onNew: (platform: Offer['platform']) => void
  onOpen: (offer: Offer) => void
  onDelete: (offer: Offer) => void
}

/** The offer's page in the place the view is about, if it has one there. */
function linkInView(offer: Offer, view: ViewKey): { url: string; title: string } | null {
  if (view === 'kleinanzeigen') {
    return offer.kleinanzeigen
      ? { url: kleinanzeigenAdUrl(offer.kleinanzeigen.adId), title: 'Auf Kleinanzeigen ansehen' }
      : null
  }
  return offer.ebay.url ? { url: offer.ebay.url, title: 'Auf eBay ansehen' } : null
}

/**
 * Angebote (Id 39): one view per place to sell, each a packed table with one line per offer.
 * "Neues Angebot" makes an offer for the place whose view is open and says so.
 */
export function OfferList({
  offers,
  view,
  onView,
  onNew,
  onOpen,
  onDelete
}: Props): React.JSX.Element {
  const current = VIEWS.find((v) => v.key === view)!
  const platform = platformOfView(view)
  const shown = offers.filter((offer) => inView(offer, view))
  return (
    <section className="offers">
      <div className="row">
        <h2>Angebote</h2>
        <div className="tabs" role="tablist">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              role="tab"
              aria-selected={v.key === view}
              className={v.key === view ? 'tab active' : 'tab'}
              onClick={() => onView(v.key)}
            >
              {v.label}
              <span className="count">{offers.filter((o) => inView(o, v.key)).length}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
        {platform === null ? (
          // finn.no speaks Norwegian in everything that belongs to it (Id 40)
          <button className="primary" disabled title="finn.no er ikke koblet til ennå.">
            Ny annonse på finn.no
          </button>
        ) : (
          <button className="primary" onClick={() => onNew(platform)}>
            Neues Angebot für {current.label}
          </button>
        )}
      </div>
      {platform === null ? (
        <p className="muted">
          finn.no er ikke koblet til ennå. Det er foreløpig ikke mulig å lage annonser her.
        </p>
      ) : shown.length === 0 ? (
        <p className="muted">
          Noch keine Angebote für {current.label}. Leg mit „Neues Angebot für {current.label}“ los.
        </p>
      ) : (
        <table className="offer-table">
          <thead>
            <tr>
              <th>Titel</th>
              <th className="number">Bilder</th>
              <th>Status</th>
              <th>Geändert</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((offer) => {
              const title = offer.title || 'Ohne Titel'
              const link = linkInView(offer, view)
              // an eBay offer that also has an ad on Kleinanzeigen shows in both views (Id 32)
              const also =
                view === 'kleinanzeigen' && offer.platform === 'ebay'
                  ? 'auch eBay'
                  : view === 'ebay' && offer.kleinanzeigen
                    ? 'auch Kleinanzeigen'
                    : null
              return (
                <tr key={offer.id}>
                  <td className="title">
                    <button className="link" title={title} onClick={() => onOpen(offer)}>
                      {title}
                    </button>
                  </td>
                  <td className="number">{offer.pictureIds.length}</td>
                  <td>
                    {statusInView(offer, view)}
                    {also && <span className="muted"> · {also}</span>}
                  </td>
                  <td className="muted">{shortDateTime(offer.updatedAt)}</td>
                  <td className="actions">
                    {link && (
                      <button
                        className="link"
                        title={link.title}
                        onClick={() => api.openExternal(link.url)}
                      >
                        Ansehen
                      </button>
                    )}
                    {canBeListed(offer.status) && (
                      <button
                        className="danger"
                        onClick={() =>
                          window.confirm(
                            `Angebot „${title}“ löschen?${
                              offer.kleinanzeigen
                                ? ' Die Anzeige bei Kleinanzeigen bleibt bestehen; dort löschst du sie selbst.'
                                : ''
                            }`
                          ) && onDelete(offer)
                        }
                      >
                        Löschen
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
