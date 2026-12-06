import { useEffect, useRef } from 'react'
import { formatUsd } from '@shared/ai/cost'
import { aiModelLabel } from '@shared/ai/models'
import type { ListingText, TextReviewResult } from '@shared/types'

interface Props {
  /** The text as it was sent to the review. */
  text: ListingText
  /** Shown when I ask for it once the answer is there: a result or an error. */
  result: TextReviewResult | null
  error: string | null
  /**
   * The text changed after the review started; "Übernehmen" replaces that. Rare: such a
   * result is dropped before the dialog opens, and a new draft round starts a new review, but a
   * research round that reaches the cost cap changes the text under the open dialog.
   */
  changedSince: boolean
  onApply: () => void
  onClose: () => void
}

/**
 * "Text prüfen lassen" (Id 36): the current text and the AI's proposal side by side. A modal
 * dialog, because the Artikel page has no room left (Id 28). Nothing changes before "Übernehmen".
 */
export function ReviewDialog({
  text,
  result,
  error,
  changedSince,
  onApply,
  onClose
}: Props): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    // After a click on the running button it opens when the answer comes, while I may be
    // typing: focus the dialog, not its first button, so a space or Enter meant for a field does
    // not discard the proposal.
    ref.current?.focus()
  }, [])

  const proposal = result?.review
  // lines kept word for word; the others are dropped, merged or reworded
  const kept = new Set(proposal?.bullets ?? [])
  const before = new Set(text.bullets)

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className="review-dialog"
      aria-label="Text prüfen"
      onCancel={(event) => {
        // Escape: the same as the close button, and React stays in charge of the dialog
        event.preventDefault()
        onClose()
      }}
    >
      <h3>Textprüfung</h3>
      {error && <p className="error">Prüfung fehlgeschlagen: {error}</p>}
      {result && changedSince && (
        <p className="error">
          Du hast Beschreibung oder Stichpunkte geändert, während die KI geprüft hat. Links steht
          der geprüfte Text; „Übernehmen“ ersetzt auch deine Änderungen.
        </p>
      )}
      {result && (
        <p className="review-note">
          {result.review.note}{' '}
          <span className="muted">
            ({aiModelLabel(result.model)}, {formatUsd(result.costUsd)})
          </span>
        </p>
      )}
      {result && result.review.comments.length > 0 && (
        <div className="review-comments">
          <strong>Hinweise (nicht im Angebot):</strong>
          <ul>
            {result.review.comments.map((comment, i) => (
              <li key={i}>{comment}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="review-columns">
        <div>
          <h4>Jetzt</h4>
          <p
            className={
              proposal && proposal.description !== text.description ? 'changed' : undefined
            }
          >
            {text.description || <span className="muted">(keine Beschreibung)</span>}
          </p>
          <ul>
            {text.bullets.map((bullet, i) => (
              <li key={i} className={proposal && !kept.has(bullet) ? 'changed' : undefined}>
                {bullet}
              </li>
            ))}
          </ul>
          <p className="muted">{text.bullets.length} Stichpunkte</p>
        </div>
        <div>
          <h4>Vorschlag</h4>
          {proposal ? (
            <>
              <p className={proposal.description !== text.description ? 'changed' : undefined}>
                {proposal.description}
              </p>
              <ul>
                {proposal.bullets.map((bullet, i) => (
                  <li key={i} className={!before.has(bullet) ? 'changed' : undefined}>
                    {bullet}
                  </li>
                ))}
              </ul>
              <p className="muted">
                {proposal.bullets.length} Stichpunkte; markiert ist, was sich ändert
              </p>
            </>
          ) : (
            <p className="muted">Kein Vorschlag.</p>
          )}
        </div>
      </div>
      <div className="row">
        <span className="spacer" />
        <button onClick={onClose}>{result ? 'Verwerfen' : 'Schließen'}</button>
        <button className="primary" disabled={!result} onClick={onApply}>
          Übernehmen
        </button>
      </div>
    </dialog>
  )
}
