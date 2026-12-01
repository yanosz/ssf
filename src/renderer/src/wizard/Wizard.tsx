import { useState } from 'react'
import { dueAiTask } from '@shared/ai/due'
import { requiredPrice } from '@shared/listingChecks'
import type { AiTask } from '@shared/ai/models'
import type { AppConfig, Offer } from '@shared/types'
import { ModelChoice } from '../components/ModelChoice'
import { ReviewDialog } from '../components/ReviewDialog'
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
const START_LABEL: Record<AiTask, string> = {
  draft: 'Entwurf erstellen lassen',
  details: 'Kategorie und Merkmale vorschlagen lassen',
  price: 'Preis vorschlagen lassen',
  pictures: 'Bilder zusammenstellen lassen'
}

interface Props {
  offer: Offer
  otherOffers: Offer[]
  config: AppConfig
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
  onClose: () => void
}

export function Wizard({
  offer,
  otherOffers,
  config,
  onConfig,
  onChange,
  onClose
}: Props): React.JSX.Element {
  const [stepIndex, setStepIndex] = useState(() =>
    Math.max(
      0,
      STEPS.findIndex((s) => s.key === offer.lastStep)
    )
  )
  // The step entered through "Weiter" with its AI call due: it starts that call once (Id 35).
  const [startIn, setStartIn] = useState<StepKey | null>(null)
  const step = STEPS[stepIndex]
  const goTo = (index: number, start = false): void => {
    setStartIn(start ? STEPS[index].key : null)
    setStepIndex(index)
    onChange({ ...offer, lastStep: STEPS[index].key })
  }
  const startNow = startIn === step.key
  // "Text prüfen lassen" (Id 36) runs here, not in the Artikel step, so I can move on meanwhile
  const textReview = useTextReview(offer, onChange)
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
  // the next step's AI call, started by "Weiter" on the model chosen next to it (Id 35)
  const next = STEPS[stepIndex + 1]
  const nextTask = next && canContinue ? dueAiTask(next.key, offer) : null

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
            onConfig={onConfig}
            onChange={onChange}
            startNow={startNow}
            reviewRunning={textReview.running}
            onReview={() => void textReview.start()}
          />
        ) : step.key === 'details' ? (
          <DetailsStep
            offer={offer}
            config={config}
            onConfig={onConfig}
            onChange={onChange}
            startNow={startNow}
          />
        ) : step.key === 'condition' ? (
          <ConditionStep offer={offer} onChange={onChange} />
        ) : step.key === 'price' ? (
          <PriceStep
            offer={offer}
            config={config}
            onConfig={onConfig}
            onChange={onChange}
            startNow={startNow}
          />
        ) : step.key === 'shipping' ? (
          <ShippingStep offer={offer} onChange={onChange} />
        ) : (
          <SummaryStep
            offer={offer}
            config={config}
            onConfig={onConfig}
            onChange={onChange}
            startNow={startNow}
          />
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
        {textReview.running && (
          <span className="muted review-status">
            <span className="spinner" aria-hidden="true" />
            Textprüfung läuft …
          </span>
        )}
        <span className="spacer" />
        {nextTask && <ModelChoice task={nextTask} config={config} onConfig={onConfig} compact />}
        <button disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          Zurück
        </button>
        <button
          className="primary"
          disabled={!canContinue || stepIndex === STEPS.length - 1}
          title={nextTask ? 'Geht weiter und startet die KI mit dem gewählten Modell' : undefined}
          onClick={() => goTo(stepIndex + 1, nextTask !== null)}
        >
          {nextTask ? `Weiter: ${START_LABEL[nextTask]}` : 'Weiter'}
        </button>
      </footer>
    </div>
  )
}
