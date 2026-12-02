import { useState } from 'react'
import { dueAiTask, type StepAiTask } from '@shared/ai/due'
import { requiredPrice } from '@shared/listingChecks'
import type { AppConfig, Offer } from '@shared/types'
import { ReviewDialog } from '../components/ReviewDialog'
import { useAiCalls } from '../hooks/useAiCalls'
import { textChangedSince, useTextReview } from '../hooks/useTextReview'
import { ConditionStep } from './ConditionStep'
import { DetailsStep } from './DetailsStep'
import { ItemStep } from './ItemStep'
import { PicturesStep } from './PicturesStep'
import { PriceStep } from './PriceStep'
import { ShippingStep } from './ShippingStep'
import { SummaryStep } from './SummaryStep'
import { STEPS, type StepKey } from './steps'

/** What "Weiter" starts in the next step (Id 35). */
const START_LABEL: Record<StepAiTask, string> = {
  draft: 'Entwurf erstellen lassen',
  details: 'Kategorie und Merkmale vorschlagen lassen',
  price: 'Preis vorschlagen lassen',
  pictures: 'Bilder zusammenstellen lassen'
}

/** How the footer names a call that runs in the background, and the step that shows it. */
const BACKGROUND: Record<StepAiTask, { label: string; step: StepKey }> = {
  draft: { label: 'Entwurf', step: 'item' },
  details: { label: 'Kategorie & Merkmale', step: 'details' },
  price: { label: 'Preis', step: 'price' },
  pictures: { label: 'Bilder', step: 'summary' }
}

interface Props {
  offer: Offer
  otherOffers: Offer[]
  config: AppConfig
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
  /** Changes the offer as it stands at that moment: how AI results are applied (Id 37). */
  onUpdate: (change: (offer: Offer) => Offer) => void
  onClose: () => void
}

export function Wizard({
  offer,
  otherOffers,
  config,
  onConfig,
  onChange,
  onUpdate,
  onClose
}: Props): React.JSX.Element {
  const [stepIndex, setStepIndex] = useState(() =>
    Math.max(
      0,
      STEPS.findIndex((s) => s.key === offer.lastStep)
    )
  )
  const step = STEPS[stepIndex]
  const goTo = (index: number): void => {
    setStepIndex(index)
    onUpdate((latest) => ({ ...latest, lastStep: STEPS[index].key }))
  }
  // "Text prüfen lassen" (Id 36) and the steps' AI calls (Id 37) run here, not in the steps, so
  // I can move on meanwhile and a step shows a call that started before I got there
  const textReview = useTextReview(offer, onUpdate)
  const ai = useAiCalls(offer, onUpdate)
  const review = textReview.review
  const canContinue =
    step.key === 'pictures'
      ? offer.pictureIds.length > 0
      : step.key === 'item'
        ? offer.title.trim().length > 0
        : step.key === 'details'
          ? offer.ebayCategory !== null
          : step.key === 'condition'
            ? offer.conditionId !== null
            : step.key === 'price'
              ? requiredPrice(offer) !== null
              : true
  // the next step's AI call, started by "Weiter" unless it already runs (Id 35)
  const next = STEPS[stepIndex + 1]
  const due = next && canContinue ? dueAiTask(next.key, offer) : null
  const nextTask = due && !ai.running(due) ? due : null
  // one status line for everything that runs in the background (Ids 25, 28); a call is shown by
  // its own step while I am there
  const background = [
    ...(textReview.running ? ['Textprüfung'] : []),
    ...(Object.keys(BACKGROUND) as StepAiTask[])
      .filter((task) => ai.running(task) && BACKGROUND[task].step !== step.key)
      .map((task) =>
        task === 'details' && ai.state.details?.fillOnly ? 'Merkmale' : BACKGROUND[task].label
      )
  ]

  return (
    <div className="wizard">
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.key} className={i === stepIndex ? 'active' : i < stepIndex ? 'done' : ''}>
            {i < stepIndex ? (
              <button className="step-link" onClick={() => goTo(i)}>
                {s.label}
              </button>
            ) : (
              s.label
            )}
          </li>
        ))}
      </ol>
      <div className="wizard-body">
        {step.key === 'pictures' ? (
          <PicturesStep offer={offer} otherOffers={otherOffers} onChange={onChange} />
        ) : step.key === 'item' ? (
          <ItemStep
            offer={offer}
            config={config}
            onChange={onChange}
            ai={ai}
            reviewRunning={textReview.running}
            onReview={() => void textReview.start()}
          />
        ) : step.key === 'details' ? (
          <DetailsStep offer={offer} onChange={onChange} ai={ai} />
        ) : step.key === 'condition' ? (
          <ConditionStep offer={offer} onChange={onChange} />
        ) : step.key === 'price' ? (
          <PriceStep
            offer={offer}
            config={config}
            onConfig={onConfig}
            onChange={onChange}
            ai={ai}
          />
        ) : step.key === 'shipping' ? (
          <ShippingStep offer={offer} onChange={onChange} />
        ) : (
          <SummaryStep offer={offer} onChange={onChange} ai={ai} />
        )}
      </div>
      {review && (review.result || review.error) && (
        <ReviewDialog
          text={review.text}
          result={review.result}
          error={review.error}
          changedSince={textChangedSince(review.text, offer)}
          onApply={textReview.apply}
          onClose={textReview.discard}
        />
      )}
      <footer className="wizard-footer">
        <button onClick={onClose}>Schließen</button>
        {background.length > 0 && (
          <span
            className="muted background-status"
            title={`Im Hintergrund: ${background.join(', ')}`}
          >
            <span className="spinner" aria-hidden="true" />
            Im Hintergrund: {background.join(', ')} …
          </span>
        )}
        <span className="spacer" />
        <button disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          Zurück
        </button>
        <button
          className="primary"
          disabled={!canContinue || stepIndex === STEPS.length - 1}
          title={nextTask ? 'Geht weiter und startet die KI' : undefined}
          onClick={() => {
            goTo(stepIndex + 1)
            if (nextTask) ai.start(nextTask)
          }}
        >
          {nextTask ? `Weiter: ${START_LABEL[nextTask]}` : 'Weiter'}
        </button>
      </footer>
    </div>
  )
}
