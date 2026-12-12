import { canBeRevised, partsText, unsentParts } from '@shared/ebay/revise'
import { finnAdUrl } from '@shared/finn'
import { kleinanzeigenAdUrl } from '@shared/kleinanzeigen'
import { canBeListed } from '@shared/listingChecks'
import {
  VIEWS,
  inView,
  nextSort,
  offersInView,
  platformOfView,
  statusInView,
  type ListSort,
  type SortColumn,
  type ViewKey
} from '@shared/platform'
import { changeLine, changeText, type StatusChange } from '@shared/statusRefresh'
import type { Offer } from '@shared/types'
import { api } from '../api'
import { shortDateTime } from '../format'
import { textsFor } from '../texts'

/** The start refresh (Id 9): running, or what it found until I close it. */
export type StartRefresh =
  { running: true } | { running: false; changes: StatusChange[]; problem: string | null }

interface Props {
  offers: Offer[]
  /** The view that is open; it also says for which platform "Neues Angebot" creates an offer. */
  view: ViewKey
  onView: (view: ViewKey) => void
  /** The status the open view is filtered by, null for all (Id 39). */
  status: string | null
  onStatus: (status: string | null) => void
  sort: ListSort
  onSort: (sort: ListSort) => void
  onNew: (platform: Offer['platform']) => void
  /** The start refresh, shown in the ebay.de view; null when there is nothing to show. */
  refresh: StartRefresh | null
  onCloseRefresh: () => void
  /** Opens Bearbeitungszeiten (Id 41), offered in the ebay.de view. */
  onHandling: () => void
  onOpen: (offer: Offer) => void
  onDelete: (offer: Offer) => void
}

/** The offer's page in the place the view is about, if it has one there. */
function linkInView(offer: Offer, view: ViewKey): { url: string; title: string } | null {
  if (view === 'finn') {
    return offer.finn ? { url: finnAdUrl(offer.finn.finnkode), title: 'Se på finn.no' } : null
  }
  if (view === 'kleinanzeigen') {
    return offer.kleinanzeigen
      ? { url: kleinanzeigenAdUrl(offer.kleinanzeigen.adId), title: 'Auf Kleinanzeigen ansehen' }
      : null
  }
  return offer.ebay.url ? { url: offer.ebay.url, title: 'Auf eBay ansehen' } : null
}

/** A column's header that sorts the list by it; the arrow shows the order of the sorted one. */
function SortHeader({
  column,
  label,
  sort,
  onSort,
  title
}: {
  column: SortColumn
  label: string
  sort: ListSort
  onSort: (sort: ListSort) => void
  title: string
}): React.JSX.Element {
  const active = sort.column === column
  return (
    <th aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}>
      <button
        className={active ? 'sort active' : 'sort'}
        title={title}
        onClick={() => onSort(nextSort(sort, column))}
      >
        {label}
        {active && <span className="arrow">{sort.descending ? '▼' : '▲'}</span>}
      </button>
    </th>
  )
}

/**
 * The start refresh (Id 9) above the list: that it asks eBay, then what changed or went wrong,
 * until I close it.
 */
function RefreshNotice({
  refresh,
  untitled,
  onClose
}: {
  refresh: StartRefresh
  untitled: string
  onClose: () => void
}): React.JSX.Element {
  if (refresh.running) {
    return (
      <p className="muted refresh-status">
        <span className="spinner" aria-hidden="true" />
        Status bei eBay wird abgefragt …
      </p>
    )
  }
  const { changes, problem } = refresh
  const close = (
    <button className="link close" title="Meldung schließen" onClick={onClose}>
      ×
    </button>
  )
  if (changes.length === 0 && !problem) {
    return (
      <p className="muted refresh-status">
        Status bei eBay geprüft, nichts geändert.
        {close}
      </p>
    )
  }
  return (
    <div
      className={changes.length > 0 ? 'notice ok refresh-notice' : 'notice error refresh-notice'}
    >
      {close}
      {changes.length > 0 && (
        <>
          Bei eBay geändert:
          <ul>
            {changes.map((change) => (
              <li key={change.id}>{changeLine(change, untitled)}</li>
            ))}
          </ul>
        </>
      )}
      {problem && <p className="problem">{problem} Beim nächsten Start fragt SSF wieder.</p>}
    </div>
  )
}

/**
 * Angebote (Id 39): one view per place to sell, each a packed table with one line per offer.
 * "Neues Angebot" makes an offer for the place whose view is open and says so.
 */
export function OfferList({
  offers,
  view,
  onView,
  status,
  onStatus,
  sort,
  onSort,
  onNew,
  refresh,
  onCloseRefresh,
  onHandling,
  onOpen,
  onDelete
}: Props): React.JSX.Element {
  const current = VIEWS.find((v) => v.key === view)!
  const platform = platformOfView(view)
  // the finn.no view is Norwegian, the others German (Id 40)
  const t = textsFor(platform).list
  const locale = textsFor(platform).locale
  const list = offersInView(offers, view, status, sort, locale)
  const shown = list.offers
  const sorting = { sort, onSort, title: t.sortTitle }
  // what the start refresh changed is about ebay.de: its view shows it and marks the rows
  const showRefresh = view === 'ebay' ? refresh : null
  const changed = new Map(
    showRefresh && !showRefresh.running ? showRefresh.changes.map((c) => [c.id, c]) : []
  )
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
        {list.total > 0 && (
          <label className="status-filter" title={t.filterTitle}>
            {t.columns.status}
            <select
              className={list.status === null ? '' : 'active'}
              value={list.status ?? ''}
              onChange={(e) => onStatus(e.target.value || null)}
            >
              <option value="">
                {t.allStatuses} ({list.total})
              </option>
              {list.statuses.map((option) => (
                <option key={option.status} value={option.status}>
                  {option.status} ({option.count})
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="spacer" />
        {view === 'ebay' && (
          <button
            title="Bearbeitungszeit laufender Festpreisangebote an deinen Posttag anpassen"
            onClick={onHandling}
          >
            Bearbeitungszeiten
          </button>
        )}
        <button className="primary" onClick={() => onNew(platform)}>
          {t.newOffer(current.label)}
        </button>
      </div>
      {showRefresh && (
        <RefreshNotice refresh={showRefresh} untitled={t.untitled} onClose={onCloseRefresh} />
      )}
      {list.total === 0 ? (
        <p className="muted">{t.empty(current.label)}</p>
      ) : (
        <table className="offer-table">
          <thead>
            <tr>
              <SortHeader column="title" label={t.columns.title} {...sorting} />
              <th className="number">{t.columns.pictures}</th>
              <SortHeader column="status" label={t.columns.status} {...sorting} />
              <SortHeader column="changed" label={t.columns.changed} {...sorting} />
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((offer) => {
              const title = offer.title || t.untitled
              const link = linkInView(offer, view)
              // an eBay offer that also has an ad on Kleinanzeigen shows in both views (Id 32)
              const also =
                view === 'kleinanzeigen' && offer.platform === 'ebay'
                  ? 'auch eBay'
                  : view === 'ebay' && offer.kleinanzeigen
                    ? 'auch Kleinanzeigen'
                    : null
              const change = changed.get(offer.id)
              // changed in the app after it went to eBay, not sent yet (Id 9)
              const unsent =
                view === 'ebay' && canBeRevised(offer.status) ? unsentParts(offer) : null
              return (
                <tr key={offer.id} className={change ? 'changed' : undefined}>
                  <td className="title">
                    <button className="link" title={title} onClick={() => onOpen(offer)}>
                      {title}
                    </button>
                  </td>
                  <td className="number">{offer.pictureIds.length}</td>
                  <td
                    className={change ? 'status' : undefined}
                    title={change ? `Bei eBay geändert: ${changeText(change)}` : undefined}
                  >
                    {statusInView(offer, view)}
                    {also && <span className="muted"> · {also}</span>}
                    {unsent && unsent.length > 0 && (
                      <span
                        className="unsent"
                        title={`${partsText(unsent)} nur in der App geändert; „Bei eBay ändern“ in der Zusammenfassung schickt es hin`}
                      >
                        {' '}
                        · nicht bei eBay
                      </span>
                    )}
                  </td>
                  <td className="muted">{shortDateTime(offer.updatedAt, locale)}</td>
                  <td className="actions">
                    {link && (
                      <button
                        className="link"
                        title={link.title}
                        onClick={() => api.openExternal(link.url)}
                      >
                        {t.view}
                      </button>
                    )}
                    {canBeListed(offer.status) && (
                      <button
                        className="danger"
                        onClick={() =>
                          window.confirm(t.deleteConfirm(title, offer)) && onDelete(offer)
                        }
                      >
                        {t.delete}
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
