import { useEffect, useState } from 'react'
import type { AppConfig, EbayAuthStatus, PictureFolderStatus, SecretsStatus } from '@shared/types'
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
  const [secrets, setSecrets] = useState<SecretsStatus | null>(null)
  const [folder, setFolder] = useState<PictureFolderStatus | null>(null)
  const [keyInput, setKeyInput] = useState<Partial<Record<keyof SecretsStatus, string>>>({})

  useEffect(() => {
    api.ebayStatus().then(setStatus)
    api.secretsStatus().then(setSecrets)
    api.pictureFolderStatus().then(setFolder)
  }, [])

  /** Sets the folder (scanning a whole camera roll takes a moment) and reports what was found. */
  const pickFolder = async (pick: () => Promise<AppConfig>): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      onChange(await pick())
      setFolder(await api.pictureFolderStatus())
    } finally {
      setBusy(false)
    }
  }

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
      <p className="muted">
        Der Ordner auf diesem Mac, in dem deine iPhone-Fotos ankommen. SSF zeigt die Bilder daraus
        (Unterordner eingeschlossen, neueste zuerst) und verändert oder löscht dort nichts.
      </p>
      <p>
        Bilderordner: <code>{config.pictureFolder ?? 'noch nicht gewählt'}</code>
      </p>
      {config.pictureFolder &&
        folder &&
        (folder.error ? (
          <p className="error">{folder.error}</p>
        ) : folder.pictureCount > 0 ? (
          <p className="muted">
            {folder.pictureCount} Bilder gefunden. Weiter geht es oben rechts unter „Angebote“.
          </p>
        ) : (
          <p className="error">
            In diesem Ordner liegen keine Bilder (JPEG, HEIC, PNG).
            {config.pictureFolder === folder.photosLibrary &&
              ' In der App „Fotos“ unter Einstellungen > iCloud „Originale auf diesen Mac laden“ wählen und warten, bis die Fotos geladen sind.'}
          </p>
        ))}
      <div className="row">
        {folder?.photosLibrary && folder.photosLibrary !== config.pictureFolder && (
          <button disabled={busy} onClick={() => pickFolder(api.usePhotosLibrary)}>
            iCloud-Fotos verwenden
          </button>
        )}
        <button disabled={busy} onClick={() => pickFolder(api.choosePictureFolder)}>
          Anderen Ordner wählen…
        </button>
      </div>
      {folder?.photosLibrary && folder.photosLibrary !== config.pictureFolder && (
        <p className="muted">
          „iCloud-Fotos verwenden“ nimmt die Fotos-Mediathek dieses Macs, also alles, was du mit der
          iPhone-Kamera aufnimmst. Voraussetzung: iCloud-Fotos ist auf iPhone und Mac eingeschaltet
          und in der App „Fotos“ unter Einstellungen &gt; iCloud ist „Originale auf diesen Mac
          laden“ gewählt.
        </p>
      )}

      <h3>eBay</h3>
      <p>
        {status?.env === 'sandbox' && (
          <>
            Umgebung: <strong>{envLabel}</strong> (EBAY_ENV in .env, nur Entwicklung).{' '}
          </>
        )}
        Anmeldung:{' '}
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
      <details className="keys-details">
        <summary>
          <h3>Schlüssel</h3>
          <span className="muted">
            {secrets
              ? ` (${(['ANTHROPIC_API_KEY', 'EBAY_PROD_CLIENT_ID', 'EBAY_PROD_CLIENT_SECRET', 'EBAY_PROD_RUNAME'] as const).filter((k) => secrets[k] !== 'missing').length} von 4 gesetzt)`
              : ''}
          </span>
        </summary>
        <p className="muted">
          Für die fertige App: hier eintragen, verschlüsselt im Schlüsselbund gespeichert. Werte aus
          .env (Entwicklung) haben Vorrang und sind hier nur angezeigt.
        </p>
        {secrets && (
          <div className="keys">
            {(
              [
                ['ANTHROPIC_API_KEY', 'Anthropic API-Schlüssel'],
                ['EBAY_PROD_CLIENT_ID', 'eBay Client ID'],
                ['EBAY_PROD_CLIENT_SECRET', 'eBay Client Secret'],
                ['EBAY_PROD_RUNAME', 'eBay RuName']
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}{' '}
                <span className="muted">
                  (
                  {secrets[key] === 'env'
                    ? 'aus .env'
                    : secrets[key] === 'stored'
                      ? 'gespeichert'
                      : 'fehlt'}
                  )
                </span>
                <input
                  type={key.endsWith('SECRET') || key === 'ANTHROPIC_API_KEY' ? 'password' : 'text'}
                  disabled={secrets[key] === 'env'}
                  placeholder={secrets[key] === 'stored' ? '•••••• (leer lassen = behalten)' : ''}
                  value={keyInput[key] ?? ''}
                  onChange={(e) => setKeyInput({ ...keyInput, [key]: e.target.value })}
                />
              </label>
            ))}
            <div className="row">
              <button
                className="primary"
                disabled={busy || Object.keys(keyInput).length === 0}
                onClick={() =>
                  run('Schlüssel speichern', async () => {
                    setSecrets(await api.saveSecrets(keyInput))
                    setKeyInput({})
                    setStatus(await api.ebayStatus())
                  })
                }
              >
                Schlüssel speichern
              </button>
            </div>
          </div>
        )}
      </details>
      {busy && <p className="notice busy">Bitte warten …</p>}
      {message && <p className={`notice ${message.ok ? 'ok' : 'error'}`}>{message.text}</p>}
    </section>
  )
}
