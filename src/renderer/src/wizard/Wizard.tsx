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
import { ItemStep } from './ItemStep'
import { KleinanzeigenSummary } from './KleinanzeigenSummary'
import { PicturesStep } from './PicturesStep'
import { PriceStep } from './PriceStep'
import { ShippingStep } from './ShippingStep'
import { SummaryStep } from './SummaryStep'
import { platformLabel } from '@shared/platform'
import { stepBlockedBy, stepMissing, stepsFor, type StepKey } from '@shared/steps'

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

/**
 * The refresh of a step (Id 38): repeats all AI calls of that step, the same button in the same
 * place on every step with AI results.
 */
const REFRESH: Partial<Record<StepKey, { task: StepAiTask; label: string; title: string }>> = {
  item: {
    task: 'draft',
    label: 'Entwurf neu',
    title:
      'Die KI schreibt aus denselben Bildern einen neuen Entwurf (Titel, Beschreibung, Stichpunkte, Merkmale, Maße). Danach laufen wie nach jedem Entwurf Textprüfung, Kategorie & Merkmale und, wenn nötig, die Bilder.'
  },
  details: {
    task: 'details',
    label: 'Kategorie & Merkmale neu',
    title:
      'Die KI schlägt die eBay-Kategorie neu vor und füllt ihre Merkmale aus. Eine selbst gewählte Kategorie bleibt, dann füllt sie nur die Merkmale.'
  },
  price: {
    task: 'price',
    label: 'Preis neu',
    title:
      'Sucht die Vergleichsangebote neu und lässt die KI den Preis neu schätzen. Preise, die du eingetragen hast, bleiben.'
  },
  summary: {
    task: 'pictures',
    label: 'Bilder neu',
    title: 'Die KI stellt die Bilder für eBay neu aus deiner Auswahl zusammen.'
  }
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
    ...(reviewElsewhere && textReview.status === 'running' ? ['Textprüfung'] : []),
    ...(Object.keys(BACKGROUND) as StepAiTask[])
      .filter((task) => ai.running(task) && BACKGROUND[task].step !== step.key)
      .map((task) =>
        task === 'details' && ai.state.details?.fillOnly ? 'Merkmale' : BACKGROUND[task].label
      )
  ]
  const reviewDone =
    reviewElsewhere && textReview.status === 'ready'
      ? 'Textprüfung fertig'
      : reviewElsewhere && textReview.status === 'failed'
        ? 'Textprüfung fehlgeschlagen'
        : null
  const status = [
    ...(background.length > 0 ? [`Im Hintergrund: ${background.join(', ')} …`] : []),
    ...(reviewDone ? [reviewDone] : [])
  ].join(' · ')

  // the step's refresh; the Zusammenfassung only while the offer can still be listed
  const stepRefresh =
    step.key === 'summary' && !canBeListed(offer.status) ? undefined : REFRESH[step.key]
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
      !window.confirm(
        'Du hast Titel, Beschreibung oder Stichpunkte seit dem letzten Entwurf geändert. Der neue Entwurf ersetzt sie. Trotzdem neu erstellen?'
      )
    ) {
      return
    }
    ai.start(refresh.task)
  }

  return (
    <div className="wizard">
      <ol className="steps">
        <li className="platform" title="Wofür dieses Angebot angelegt ist">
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
          onApply={textReview.apply}
          onClose={textReview.discard}
        />
      )}
      <footer className="wizard-footer">
        <button onClick={onClose}>Schließen</button>
        {refresh && (
          <button
            className="refresh"
            disabled={refreshBlocked}
            title={
              overCap
                ? `Kostenlimit von ${AI_COST_CAP_USD} USD für diesen Artikel erreicht.`
                : refresh.title
            }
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
          Zurück
        </button>
        <button
          className="primary"
          disabled={!canContinue || stepIndex === steps.length - 1}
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
