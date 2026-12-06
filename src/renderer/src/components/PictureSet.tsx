import { removeFromSet, takeBackIn } from '@shared/ai/pictures'
import { canBeListed } from '@shared/listingChecks'
import { EBAY_MAX_PICTURES, ebayPictures, isCurrentSet } from '@shared/pictureVariant'
import type { EbaySet, Offer } from '@shared/types'
import type { AiCalls } from '../hooks/useAiCalls'
import { textsFor } from '../texts'
import { EbayPictureThumbnail } from './EbayPictureThumbnail'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the picture set may already run when I get here. */
  ai: AiCalls
  /** Where the pictures go, for the texts. */
  place: 'eBay' | 'Kleinanzeigen' | 'finn.no'
}

/**
 * The pictures of an offer as they go out (Id 24), on the Zusammenfassung: the set the AI
 * composed from everything I selected, with my control over it. It starts after a draft round,
 * by "Weiter" into the step or by the button below the pictures (Id 37).
 */
export function PictureSet({ offer, onChange, ai, place }: Props): React.JSX.Element {
  // German, Norwegian for finn.no (Id 40)
  const t = textsFor(offer.platform).pictureSet
  const noPreview = textsFor(offer.platform).pictures.noPreview
  const proposing = ai.running('pictures')
  const pictureError = ai.state.pictures?.error ?? null
  // nothing of it is on eBay or planned there: the set can still be changed (Id 9)
  const editable = canBeListed(offer.status)
  const set = offer.ebaySet ?? null
  const current = isCurrentSet(set, offer.pictureIds)
  const propose = ai.pictures
  const changeSet = (next: EbaySet): void => onChange({ ...offer, ebaySet: next })
  const forEbay = ebayPictures(offer)
  const proposed = set !== null && current && set.use && set.pictures.length > 0
  // a bundle with more pictures than eBay takes: pictures of the same part share an image
  const joined = proposed ? forEbay.filter((spec) => spec.beside && spec.beside.length > 0) : []

  return (
    <>
      <ul className="summary-pictures">
        {forEbay.map((spec, i) => (
          <li key={JSON.stringify(spec)} className={i === 0 ? 'hero' : ''}>
            <EbayPictureThumbnail spec={spec} noPreview={noPreview} />
            {spec.detail !== null && <span className="picture-caption">{spec.detail}</span>}
            {spec.detail === null && spec.beside && spec.beside.length > 0 && (
              <span className="picture-caption">
                {spec.part} {t.photos(spec.beside.length + 1)}
              </span>
            )}
            {proposed && editable && forEbay.length > 1 && (
              <button
                className="remove"
                title={t.remove}
                onClick={() => changeSet(removeFromSet(set, i))}
              >
                ×
              </button>
            )}
          </li>
        ))}
        {proposed &&
          editable &&
          set.leftOut.map((entry, i) => (
            <li
              key={`out-${JSON.stringify(entry.picture)}`}
              className="left-out"
              title={t.leftOut(entry.reason)}
              onClick={() => changeSet(takeBackIn(set, i))}
            >
              <EbayPictureThumbnail spec={entry.picture} noPreview={noPreview} />
              <span className="add">+</span>
            </li>
          ))}
      </ul>
      {editable && !proposing && (
        <p className="muted picture-set-status">
          {proposed
            ? t.proposed(forEbay.length, set.leftOut.length, joined.length, EBAY_MAX_PICTURES)
            : t.mine}{' '}
          {set !== null && current && (
            <button className="link" onClick={() => changeSet({ ...set, use: !set.use })}>
              {set.use ? t.useOriginals : t.useProposal}
            </button>
          )}{' '}
          {offer.pictureIds.length > 0 && !current && (
            <button onClick={() => void propose()}>{t.propose}</button>
          )}
        </p>
      )}
      {pictureError && <p className="notice error">{t.failed(pictureError, place)}</p>}
    </>
  )
}
