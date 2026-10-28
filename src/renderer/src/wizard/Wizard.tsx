import { useState } from 'react'
import type { AppConfig, Offer } from '@shared/types'
import { ConditionStep } from './ConditionStep'
import { DetailsStep } from './DetailsStep'
import { ItemStep } from './ItemStep'
import { PicturesStep } from './PicturesStep'
import { PriceStep } from './PriceStep'
import { ShippingStep } from './ShippingStep'
import { SummaryStep } from './SummaryStep'
import { STEPS } from './steps'

interface Props {
  offer: Offer
  otherOffers: Offer[]
  config: AppConfig
  onChange: (offer: Offer) => void
  onClose: () => void
}

export function Wizard({
  offer,
  otherOffers,
  config,
  onChange,
  onClose
}: Props): React.JSX.Element {
  const [stepIndex, setStepIndex] = useState(0)
  const step = STEPS[stepIndex]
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
              ? offer.startPriceEur !== null && offer.startPriceEur > 0
              : true

  return (
    <div className="wizard">
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.key} className={i === stepIndex ? 'active' : i < stepIndex ? 'done' : ''}>
            {s.label}
          </li>
        ))}
      </ol>
      <div className="wizard-body">
        {step.key === 'pictures' ? (
          <PicturesStep offer={offer} otherOffers={otherOffers} onChange={onChange} />
        ) : step.key === 'item' ? (
          <ItemStep offer={offer} onChange={onChange} />
        ) : step.key === 'details' ? (
          <DetailsStep offer={offer} onChange={onChange} />
        ) : step.key === 'condition' ? (
          <ConditionStep offer={offer} onChange={onChange} />
        ) : step.key === 'price' ? (
          <PriceStep offer={offer} lastDurationDays={config.lastDurationDays} onChange={onChange} />
        ) : step.key === 'shipping' ? (
          <ShippingStep offer={offer} onChange={onChange} />
        ) : (
          <SummaryStep offer={offer} onChange={onChange} />
        )}
      </div>
      <footer className="wizard-footer">
        <button onClick={onClose}>Schließen</button>
        <span className="spacer" />
        <button disabled={stepIndex === 0} onClick={() => setStepIndex(stepIndex - 1)}>
          Zurück
        </button>
        <button
          className="primary"
          disabled={!canContinue || stepIndex === STEPS.length - 1}
          onClick={() => setStepIndex(stepIndex + 1)}
        >
          Weiter
        </button>
      </footer>
    </div>
  )
}
