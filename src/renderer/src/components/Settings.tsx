import { useEffect, useState } from 'react'
import type { AppConfig, EbayAuthStatus } from '@shared/types'
import { api } from '../api'

interface Props {
  config: AppConfig
  onChange: (config: AppConfig) => void
}

export function Settings({ config, onChange }: Props): React.JSX.Element {
  const [status, setStatus] = useState<EbayAuthStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [seller, setSeller] = useState(config.seller)
  const [ltUrl, setLtUrl] = useState(config.languageToolUrl ?? '')

  useEffect(() => {
    api.ebayStatus().then(setStatus)
  }, [])

  const run = async (label: string, call: () => Promise<void | string>): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      const result = await call()
      setMessage({ ok: true, text: `${label}: ${result ?? 'erledigt'}.` })
    } catch (e) {
      setMessage({ ok: false, text: `${label}: ${e instanceof Error ? e.message : String(e)}` })
    } finally {
      setBusy(false)
    }
  }

  const envLabel = status?.env === 'production' ? 'ebay.de (echt)' : 'eBay Sandbox (Test)'
  const setupDone = config.ebaySetup && config.ebaySetup.env === status?.env

  return (
    <section className="item-step">
      <h2>Einstellungen</h2>
      <h3>Bilder</h3>
      <p>
        Bilderordner: <code>{config.pictureFolder ?? 'nicht gesetzt'}</code>{' '}
        <button onClick={() => api.choosePictureFolder().then(onChange)}>Ordner wählen…</button>
      </p>

      <h3>eBay</h3>
      <p>
        Umgebung: <strong>{envLabel}</strong> (EBAY_ENV in .env). Anmeldung:{' '}
        <strong>
          {status === null ? '…' : status.loggedIn ? 'angemeldet' : 'nicht angemeldet'}
        </strong>
        {status?.refreshExpiresAt && (
          <span className="muted">
            {' '}
            (gültig bis {new Date(status.refreshExpiresAt).toLocaleDateString('de-DE')})
          </span>
        )}
      </p>
      <div className="row">
        {status?.loggedIn ? (
          <button
            disabled={busy}
            onClick={() => run('Abmelden', async () => setStatus(await api.ebayLogout()))}
          >
            Bei eBay abmelden
          </button>
        ) : (
          <button
            className="primary"
            disabled={busy}
            onClick={() => run('Anmelden', async () => setStatus(await api.ebayLogin()))}
          >
            Bei eBay anmelden…
          </button>
        )}
        <button
          disabled={busy || !status?.loggedIn}
          title="Legt einmalig Zahlungs- und Rücknahme-Richtlinien an"
          onClick={() => run('eBay einrichten', async () => onChange(await api.ebaySetup()))}
        >
          {setupDone ? 'eBay eingerichtet ✓ (nochmal prüfen)' : 'eBay einrichten'}
        </button>
      </div>
      <div className="row">
        <label>
          PLZ (Artikelstandort)
          <input
            value={seller.postalCode}
            onChange={(e) => setSeller({ ...seller, postalCode: e.target.value })}
            onBlur={() => api.saveSeller(seller).then(onChange)}
          />
        </label>
        <label>
          Ort
          <input
            value={seller.city}
            onChange={(e) => setSeller({ ...seller, city: e.target.value })}
            onBlur={() => api.saveSeller(seller).then(onChange)}
          />
        </label>
      </div>
      <h3>Rechtschreibprüfung</h3>
      <div className="row">
        <label className="grow">
          LanguageTool-Server (leer = Systemprüfung)
          <input
            placeholder="https://lt.example.de"
            value={ltUrl}
            onChange={(e) => setLtUrl(e.target.value)}
            onBlur={() => api.saveLanguageToolUrl(ltUrl).then(onChange)}
          />
        </label>
        <button
          disabled={busy || !ltUrl.trim()}
          onClick={() =>
            run('Server testen', async () => {
              const info = await api.testLanguageTool(ltUrl.trim())
              onChange(await api.saveLanguageToolUrl(ltUrl))
              return `${info} antwortet`
            })
          }
        >
          Testen
        </button>
      </div>
      {busy && <p className="notice busy">Bitte warten …</p>}
      {message && <p className={`notice ${message.ok ? 'ok' : 'error'}`}>{message.text}</p>}
    </section>
  )
}
