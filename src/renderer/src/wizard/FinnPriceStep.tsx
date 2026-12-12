import { AI_COST_CAP_USD, formatAiCost, formatUsd } from '@shared/ai/cost'
import { FINN_PACKAGE_SIZES, finnPackageSize, type FinnPackage } from '@shared/finn'
import type { AppConfig, FinnHandover, FinnPackageSize, Offer } from '@shared/types'
import { api } from '../api'
import { kr } from '../format'
import type { AiCalls } from '../hooks/useAiCalls'
import { PriceInput } from './PriceStep'

interface Props {
  offer: Offer
  onConfig: (config: AppConfig) => void
  onChange: (offer: Offer) => void
  /** The wizard's AI calls (Id 37); "Videre" from Tilstand starts the estimate (Id 35). */
  ai: AiCalls
}

/** "Liten: maks. 5 kg, 35 × 25 × 12 cm", as FINN describes its sizes. */
function packageText(size: FinnPackage): string {
  const { length, width, height } = size.cm
  return `${size.label}: maks. ${size.maxKg} kg, ${length} × ${width} × ${height} cm`
}

/**
 * Pris of an offer made for finn.no (Id 40), in Norwegian: the AI's estimate without comps, the
 * price in whole kroner, pickup only or Fiks ferdig, and with Fiks ferdig the package size.
 */
export function FinnPriceStep({ offer, onConfig, onChange, ai }: Props): React.JSX.Element {
  const busy = ai.running('price')
  const error = ai.state.price?.error ?? null
  const proposal = offer.priceProposalNok
  const fiksFerdig = offer.finnHandover === 'fiksFerdig'
  const proposedSize = proposal?.packageSize
    ? FINN_PACKAGE_SIZES.find((size) => size.id === proposal.packageSize)
    : undefined
  const automatic = offer.finnPackageSize === null
  const noSize = fiksFerdig && finnPackageSize(offer) === null

  // pickup only or Fiks ferdig; the next offer starts with the same
  const setHandover = (handover: FinnHandover): void => {
    onChange({ ...offer, finnHandover: handover })
    void api.rememberFinnHandover(handover).then(onConfig)
  }
  // null = the AI's proposal
  const setSize = (size: FinnPackageSize | null): void =>
    onChange({ ...offer, finnPackageSize: size })

  const automaticText = proposedSize
    ? proposedSize.label
    : proposal
      ? 'passer ifølge KI-en ikke i noen av størrelsene'
      : busy
        ? 'KI-en foreslår en størrelse …'
        : 'ikke foreslått ennå'

  return (
    <section className="item-step">
      <h2>Pris</h2>
      {busy && (
        <p className="notice busy">
          KI-en anslår hva tingen selges for brukt i Norge, og hvilken pakke den passer i …
        </p>
      )}
      {error && (
        <p className="notice error">
          {error}{' '}
          <button className="link" disabled={busy} onClick={ai.price}>
            Prøv igjen
          </button>
        </p>
      )}

      <h3>KI-ens anslag</h3>
      {proposal ? (
        <p className="muted">
          Anslått bruktpris i Norge: {kr(proposal.marketValueNok)}. {proposal.reasoning}
        </p>
      ) : (
        !busy && <p className="muted">Ikke anslått ennå.</p>
      )}
      <label>
        Pris i kr <span className="muted">(tomt = du skriver inn prisen selv på FINN)</span>
        <PriceInput
          value={offer.priceNok}
          onChange={(priceNok) => onChange({ ...offer, priceNok })}
        />
      </label>

      <h3>Overlevering</h3>
      <div className="conditions">
        <label className="row">
          <input
            type="radio"
            name="handover"
            checked={!fiksFerdig}
            onChange={() => setHandover('pickup')}
          />
          Må hentes
        </label>
        <label className="row">
          <input
            type="radio"
            name="handover"
            checked={fiksFerdig}
            onChange={() => setHandover('fiksFerdig')}
          />
          Fiks ferdig, eller hentes
        </label>
      </div>
      <p className="muted">
        Med Fiks ferdig tar FINN seg av frakt og betaling: kjøperen betaler frakten, du betaler
        ingenting.
      </p>

      {fiksFerdig && (
        <>
          <h3>Pakkestørrelse</h3>
          <div className="conditions">
            <label className="row">
              <input
                type="radio"
                name="package"
                checked={automatic}
                onChange={() => setSize(null)}
              />
              KI-ens forslag: {automaticText}
            </label>
            {FINN_PACKAGE_SIZES.map((size) => (
              <label key={size.id} className="row">
                <input
                  type="radio"
                  name="package"
                  checked={offer.finnPackageSize === size.id}
                  onChange={() => setSize(size.id)}
                />
                {packageText(size)}
              </label>
            ))}
          </div>
          {noSize &&
            (busy ? (
              <p className="muted">
                «Videre» blir aktiv når KI-en har foreslått en størrelse, eller når du velger en
                selv.
              </p>
            ) : proposal ? (
              <p className="error">
                Ifølge KI-en passer tingen ikke i noen av FINNs pakker. Velg en størrelse selv,
                eller velg «Må hentes».
              </p>
            ) : (
              <p className="error">
                Velg en pakkestørrelse, eller la KI-en foreslå en med knappen under.
              </p>
            ))}
        </>
      )}

      <div className="row ai-line">
        {!proposal && (
          <button className="primary" disabled={busy} onClick={ai.price}>
            La KI-en foreslå en pris
          </button>
        )}
        <span className="spacer" />
        <span className="muted">
          KI-kostnader {formatAiCost(offer)} av maks. {formatUsd(AI_COST_CAP_USD)}
        </span>
      </div>
    </section>
  )
}
