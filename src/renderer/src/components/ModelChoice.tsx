import { AI_MODELS, type AiTask } from '@shared/ai/models'
import type { AppConfig } from '@shared/types'
import { saveAiModel } from '../aiModelSave'

interface Props {
  task: AiTask
  /**
   * What the model does in this step, e.g. "den Entwurf"; completes "KI-Modell für …". Left out
   * where the button next to it says it (the wizard footer, Id 35).
   */
  what?: string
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
    <div
      className="row model-choice"
      role="radiogroup"
      aria-label={what ? `KI-Modell für ${what}` : 'KI-Modell'}
    >
      <span className="muted">{what ? `KI-Modell für ${what}:` : 'KI-Modell:'}</span>
      {AI_MODELS.map((model) => (
        <label key={model.id} className="row" title={model.note || undefined}>
          <input
            type="radio"
            name={`ai-model-${task}`}
            checked={config.aiModels[task] === model.id}
            onChange={() => saveAiModel(task, model.id, onConfig)}
          />
          {model.label}
          {!compact && model.note && <span className="muted">({model.note})</span>}
        </label>
      ))}
    </div>
  )
}
