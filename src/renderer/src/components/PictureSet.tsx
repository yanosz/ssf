import { removeFromSet, takeBackIn } from '@shared/ai/pictures'
import { canBeListed } from '@shared/listingChecks'
import { EBAY_MAX_PICTURES, ebayPictures, isCurrentSet } from '@shared/pictureVariant'
import type { EbaySet, Offer } from '@shared/types'
import type { AiCalls } from '../hooks/useAiCalls'
import { EbayPictureThumbnail } from './EbayPictureThumbnail'

interface Props {
  offer: Offer
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37): the picture set may already run when I get here. */
  ai: AiCalls
  /** Where the pictures go, for the texts. */
  place: 'eBay' | 'Kleinanzeigen'
}

/**
 * The pictures of an offer as they go out (Id 24), on the Zusammenfassung: the set the AI
 * composed from everything I selected, with my control over it. It starts after a draft round,
 * by "Weiter" into the step or by the button below the pictures (Id 37).
 */
export function PictureSet({ offer, onChange, ai, place }: Props): React.JSX.Element {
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
            <EbayPictureThumbnail spec={spec} />
            {spec.detail !== null && <span className="picture-caption">{spec.detail}</span>}
            {spec.detail === null && spec.beside && spec.beside.length > 0 && (
              <span className="picture-caption">
                {spec.part} ({spec.beside.length + 1} Fotos)
              </span>
            )}
            {proposed && editable && forEbay.length > 1 && (
              <button
                className="remove"
                title="Dieses Bild nicht verwenden"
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
              title={`Weggelassen: ${entry.reason}. Anklicken, um es doch zu verwenden.`}
              onClick={() => changeSet(takeBackIn(set, i))}
            >
              <EbayPictureThumbnail spec={entry.picture} />
              <span className="add">+</span>
            </li>
          ))}
      </ul>
      {editable && !proposing && (
        <p className="muted picture-set-status">
          {proposed
            ? `Vorschlag der KI: ${forEbay.length} ${forEbay.length === 1 ? 'Bild' : 'Bilder'}, zugeschnitten und aufrecht${
                set.leftOut.length > 0
                  ? `; ${set.leftOut.length} fast gleiche${set.leftOut.length === 1 ? 's' : ''} weggelassen (blass, anklicken zum Verwenden)`
                  : ''
              }${
                joined.length > 0
                  ? `; eBay nimmt höchstens ${EBAY_MAX_PICTURES} Bilder, deshalb ${joined.length === 1 ? 'zeigt 1 Bild' : `zeigen ${joined.length} Bilder`} mehrere Fotos desselben Teils nebeneinander`
                  : ''
              }.`
            : 'Deine Bilder, wie ausgewählt.'}{' '}
          {set !== null && current && (
            <button className="link" onClick={() => changeSet({ ...set, use: !set.use })}>
              {set.use ? 'Meine Originale verwenden' : 'Vorschlag der KI verwenden'}
            </button>
          )}{' '}
          {offer.pictureIds.length > 0 && !current && (
            <button onClick={() => void propose()}>Bilder zusammenstellen lassen</button>
          )}
        </p>
      )}
      {pictureError && (
        <p className="notice error">
          Der Bildvorschlag hat nicht geklappt ({pictureError}). Ohne ihn gehen deine Bilder
          unverändert zu {place}.
        </p>
      )}
    </>
  )
}
