import { AI_MODELS, type AiTask } from '@shared/ai/models'
import type { AppConfig } from '@shared/types'
import { api } from '../api'

interface Props {
  task: AiTask
  /** What the model does in this step, e.g. "Entwurf"; completes "KI-Modell für …". */
  what: string
  config: AppConfig
  onConfig: (config: AppConfig) => void
  /** Without the price notes, where the line is only half the window wide. */
  compact?: boolean
}

/**
 * Which model does this step's AI work (Id 33). One line, so the page still fits without
 * scrolling (Id 28). The choice counts from the next call on and is kept for all offers.
 */
export function ModelChoice({
  task,
  what,
  config,
  onConfig,
  compact = false
}: Props): React.JSX.Element {
  return (
    <div className="row model-choice" role="radiogroup" aria-label={`KI-Modell für ${what}`}>
      <span className="muted">KI-Modell für {what}:</span>
      {AI_MODELS.map((model) => (
        <label key={model.id} className="row" title={model.note || undefined}>
          <input
            type="radio"
            name={`ai-model-${task}`}
            checked={config.aiModels[task] === model.id}
            onChange={() => void api.setAiModel(task, model.id).then(onConfig)}
          />
          {model.label}
          {!compact && model.note && <span className="muted">({model.note})</span>}
        </label>
      ))}
    </div>
  )
}
