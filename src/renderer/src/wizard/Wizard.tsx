import { useState } from 'react'
import { AI_COST_CAP_USD } from '@shared/ai/cost'
import { textEditedSinceDraft } from '@shared/ai/draft'
import { dueAiTask, type StepAiTask } from '@shared/ai/due'
import { canBeListed } from '@shared/listingChecks'
import type { AppConfig, Offer } from '@shared/types'
import { ReviewDialog } from '../components/ReviewDialog'
import { useAiCalls } from '../hooks/useAiCalls'
import { textChangedSince, useTextReview } from '../hooks/useTextReview'
import { ConditionStep } from './ConditionStep'
import { DetailsStep } from './DetailsStep'
import { FinnPriceStep } from './FinnPriceStep'
import { FinnSummary } from './FinnSummary'
import { ItemStep } from './ItemStep'
import { KleinanzeigenSummary } from './KleinanzeigenSummary'
import { PicturesStep } from './PicturesStep'
import { PriceStep } from './PriceStep'
import { ShippingStep } from './ShippingStep'
import { SummaryStep } from './SummaryStep'
import { platformLabel } from '@shared/platform'
import { stepBlockedBy, stepMissing, stepsFor, type StepKey } from '@shared/steps'
import { textsFor } from '../texts'

/** The AI call the refresh of a step repeats (Id 38); its label and tooltip are in the texts. */
const REFRESH_TASK: Partial<Record<StepKey, StepAiTask>> = {
  item: 'draft',
  details: 'details',
  price: 'price',
  summary: 'pictures'
}

/** The step that shows a call that runs in the background. */
const SHOWN_IN: Record<StepAiTask, StepKey> = {
  draft: 'item',
  details: 'details',
  price: 'price',
  pictures: 'summary'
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
  // the pages of the place the offer is made for (Id 39): Kleinanzeigen has fewer
  const steps = stepsFor(offer.platform)
  const forKleinanzeigen = offer.platform === 'kleinanzeigen'
  const forFinn = offer.platform === 'finn'
  // German, Norwegian for finn.no (Id 40)
  const t = textsFor(offer.platform).wizard
  const [stepIndex, setStepIndex] = useState(() =>
    Math.max(
      0,
      steps.findIndex((s) => s.key === offer.lastStep)
    )
  )
  const step = steps[stepIndex]
  // "Text prüfen lassen" (Id 36) and the steps' AI calls (Id 37) run here, not in the steps, so
  // I can move on meanwhile and a step shows a call that started before I got there
  const textReview = useTextReview(offer, onUpdate)
  const ai = useAiCalls(offer, onUpdate)
  const review = textReview.review
  const goTo = (index: number): void => {
    setStepIndex(index)
    // "open when ready" holds only while I stay in Artikel (Id 36)
    if (steps[index].key !== 'item') textReview.disarm()
    onUpdate((latest) => ({ ...latest, lastStep: steps[index].key }))
  }
  // one rule for "Weiter" and the step bar (src/shared/steps.ts)
  const canContinue = stepMissing(step.key, offer) === null
  // the next step's AI call, started by "Weiter" unless it already runs (Id 35)
  const next = steps[stepIndex + 1]
  const due = next && canContinue ? dueAiTask(next.key, offer) : null
  const nextTask = due && !ai.running(due) ? due : null
  // one status line for everything that runs in the background (Ids 25, 28); a call is shown by
  // its own step while I am there, the text review by its button in Artikel (Id 36)
  const reviewElsewhere = step.key !== 'item'
  const background = [
    ...(reviewElsewhere && textReview.status === 'running' ? [t.review] : []),
    ...(Object.keys(SHOWN_IN) as StepAiTask[])
      .filter((task) => ai.running(task) && SHOWN_IN[task] !== step.key)
      .map((task) =>
        task === 'details' && ai.state.details?.fillOnly ? t.backgroundAspects : t.background[task]
      )
  ]
  const reviewDone =
    reviewElsewhere && textReview.status === 'ready'
      ? t.reviewReady
      : reviewElsewhere && textReview.status === 'failed'
        ? t.reviewFailed
        : null
  const status = [
    ...(background.length > 0 ? [t.inBackground(background.join(', '))] : []),
    ...(reviewDone ? [reviewDone] : [])
  ].join(' · ')

  // the step's refresh; the Zusammenfassung only while the offer can still be listed
  const refreshTask =
    step.key === 'summary' && !canBeListed(offer.status) ? undefined : REFRESH_TASK[step.key]
  const stepRefresh = refreshTask
    ? { task: refreshTask, ...t.refresh[step.key as keyof typeof t.refresh] }
    : undefined
  const refresh =
    stepRefresh && forKleinanzeigen && step.key === 'summary'
      ? {
          ...stepRefresh,
          title: 'Die KI stellt die Bilder für die Anzeige neu aus deiner Auswahl zusammen.'
        }
      : stepRefresh
  const overCap = offer.aiCostUsd >= AI_COST_CAP_USD
  const refreshBlocked =
    !refresh || ai.running(refresh.task) || overCap
      ? true
      : refresh.task === 'details'
        ? !offer.title.trim()
        : refresh.task === 'price'
          ? false
          : offer.pictureIds.length === 0
  const runRefresh = (): void => {
    if (!refresh) return
    // a new draft replaces title, description and bullets: ask if I changed them (Id 25)
    if (
      refresh.task === 'draft' &&
      textEditedSinceDraft(offer) &&
      !window.confirm(t.redraftConfirm)
    ) {
      return
    }
    ai.start(refresh.task)
  }

  return (
    <div className="wizard">
      <ol className="steps">
        <li className="platform" title={t.platformTitle}>
          {platformLabel(offer.platform)}
        </li>
        {steps.map((s, i) => {
          // any step whose earlier steps are complete, also a later one (Id 3); jumping starts
          // no AI call, the step offers its start button if its result is missing
          const blocked = stepBlockedBy(i, offer)
          return (
            <li
              key={s.key}
              className={i === stepIndex ? 'active' : blocked === null ? 'done' : ''}
              title={i !== stepIndex && blocked ? blocked : undefined}
            >
              {i !== stepIndex && blocked === null ? (
                <button className="step-link" onClick={() => goTo(i)}>
                  {s.label}
                </button>
              ) : (
                s.label
              )}
            </li>
          )
        })}
      </ol>
      <div className="wizard-body">
        {step.key === 'pictures' ? (
          <PicturesStep offer={offer} otherOffers={otherOffers} onChange={onChange} />
        ) : step.key === 'item' ? (
          <ItemStep offer={offer} onChange={onChange} ai={ai} review={textReview} />
        ) : step.key === 'details' ? (
          <DetailsStep offer={offer} onChange={onChange} ai={ai} />
        ) : step.key === 'condition' ? (
          <ConditionStep offer={offer} onChange={onChange} />
        ) : step.key === 'price' && forFinn ? (
          <FinnPriceStep offer={offer} onConfig={onConfig} onChange={onChange} ai={ai} />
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
        ) : forFinn ? (
          <FinnSummary offer={offer} onChange={onChange} ai={ai} />
        ) : forKleinanzeigen ? (
          <KleinanzeigenSummary offer={offer} onChange={onChange} ai={ai} />
        ) : (
          <SummaryStep offer={offer} onChange={onChange} ai={ai} />
        )}
      </div>
      {textReview.open && review && (review.result || review.error) && (
        <ReviewDialog
          text={review.text}
          result={review.result}
          error={review.error}
          changedSince={textChangedSince(review.text, offer)}
          platform={offer.platform}
          onApply={textReview.apply}
          onClose={textReview.discard}
        />
      )}
      <footer className="wizard-footer">
        <button onClick={onClose}>{t.close}</button>
        {refresh && (
          <button
            className="refresh"
            disabled={refreshBlocked}
            title={overCap ? t.costCap(AI_COST_CAP_USD) : refresh.title}
            onClick={runRefresh}
          >
            ↻ {refresh.label}
          </button>
        )}
        {status && (
          <span className="muted background-status" title={status}>
            {background.length > 0 && <span className="spinner" aria-hidden="true" />}
            {status}
          </span>
        )}
        <span className="spacer" />
        <button disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          {t.back}
        </button>
        <button
          className="primary"
          disabled={!canContinue || stepIndex === steps.length - 1}
          title={nextTask ? t.nextStartsAi : undefined}
          onClick={() => {
            goTo(stepIndex + 1)
            if (nextTask) ai.start(nextTask)
          }}
        >
          {nextTask ? t.nextWith(t.start[nextTask]) : t.next}
        </button>
      </footer>
    </div>
  )
}
