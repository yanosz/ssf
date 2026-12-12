import { useEffect, useState } from 'react'
import type { AppConfig, EbayAuthStatus, PictureFolderStatus, SecretsStatus } from '@shared/types'
import { formatUsd } from '@shared/ai/cost'
import { AI_MODELS, DEFAULT_AI_MODEL, aiModelLabel } from '@shared/ai/models'
import { missingKeys } from '@shared/secrets'
import { api } from '../api'

interface Props {
  config: AppConfig
  onChange: (config: AppConfig) => void
}

const EBAY_KEYS_URL = 'https://developer.ebay.com/my/keys'

/** Keys entered in the app (Id 15) and where to find each one. */
const KEY_FIELDS = [
  {
    key: 'ANTHROPIC_API_KEY',
    label: 'Anthropic API-Schlüssel',
    where: 'console.anthropic.com > Settings > API Keys > „Create Key“. Beginnt mit „sk-ant-“.',
    url: 'https://console.anthropic.com/settings/keys'
  },
  {
    key: 'OPENAI_API_KEY',
    label: 'OpenAI API-Schlüssel',
    where:
      'Nur nötig, wenn unter „KI“ ein OpenAI-Modell gewählt ist. platform.openai.com > API keys > „Create new secret key“. Beginnt mit „sk-“.',
    url: 'https://platform.openai.com/api-keys'
  },
  {
    key: 'EBAY_PROD_CLIENT_ID',
    label: 'eBay Client ID',
    where: 'developer.ebay.com > Application Keys, Keyset „Production“: „App ID (Client ID)“.',
    url: EBAY_KEYS_URL
  },
  {
    key: 'EBAY_PROD_CLIENT_SECRET',
    label: 'eBay Client Secret',
    where: 'Gleiche Seite, Keyset „Production“: „Cert ID (Client Secret)“.',
    url: EBAY_KEYS_URL
  },
  {
    key: 'EBAY_PROD_RUNAME',
    label: 'eBay RuName',
    where:
      'Gleiche Seite: „User Tokens“ neben dem Production-Keyset > „Get a Token from eBay via Your Application“. Der RuName steht bei der Redirect-URL.',
    url: EBAY_KEYS_URL
  }
] as const

/** Whose key a model needs, and the provider's name in Einstellungen. */
const PROVIDERS = {
  anthropic: { name: 'Anthropic', key: 'ANTHROPIC_API_KEY' },
  openai: { name: 'OpenAI', key: 'OPENAI_API_KEY' }
} as const

/** A price per million tokens, e.g. "0,1". */
function perMillion(usd: number): string {
  return usd.toLocaleString('de-DE')
}

export function Settings({ config, onChange }: Props): React.JSX.Element {
  const [status, setStatus] = useState<EbayAuthStatus | null>(null)
  // Kleinanzeigen (Id 32): null while the session is being checked
  const [kleinanzeigen, setKleinanzeigen] = useState<boolean | null>(null)
  // finn.no (Id 40): null while the session is being checked
  const [finn, setFinn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  // login in the system browser (passkey): waiting for the pasted address of eBay's last page
  const [browserLogin, setBrowserLogin] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [seller, setSeller] = useState(config.seller)
  const [secrets, setSecrets] = useState<SecretsStatus | null>(null)
  const [folder, setFolder] = useState<PictureFolderStatus | null>(null)
  const [keyInput, setKeyInput] = useState<Partial<Record<keyof SecretsStatus, string>>>({})
  // the AI cost counter (Id 23) as it is now; every AI call since the app started adds to it
  const [costTotals, setCostTotals] = useState(config.aiCostTotals)

  useEffect(() => {
    api.getConfig().then((fresh) => setCostTotals(fresh.aiCostTotals))
    api.ebayStatus().then(setStatus)
    api.kleinanzeigenStatus().then(setKleinanzeigen)
    api.finnStatus().then(setFinn)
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

  // Asked for at the top while something required is missing, tucked away at the bottom after.
  const missing = secrets && status ? missingKeys(secrets, status.env) : []
  const sandboxMissing = missing.filter((key) => key.startsWith('EBAY_SANDBOX'))
  const askable = missing.filter((key) => !key.startsWith('EBAY_SANDBOX'))
  const keysSection = (
    <details className="keys-details" open={missing.length > 0 || undefined}>
      <summary>
        <h3>Schlüssel</h3>
        <span className="muted">
          {secrets
            ? ` (${KEY_FIELDS.filter((field) => secrets[field.key] !== 'missing').length} von ${KEY_FIELDS.length} gesetzt)`
            : ''}
        </span>
      </summary>
      {askable.length > 0 && (
        <p className="notice busy ask">
          Fast geschafft: Bitte trag noch {askable.length === 1 ? 'den Schlüssel' : 'die Schlüssel'}{' '}
          ein, {askable.length === 1 ? 'der' : 'die'} unten rot als „fehlt“ markiert{' '}
          {askable.length === 1 ? 'ist' : 'sind'}. Mit dem Anthropic-Schlüssel erkennt SSF deine
          Artikel, mit den eBay-Schlüsseln legt es die Angebote an. Bei jedem Feld steht, wo du den
          Schlüssel findest.
        </p>
      )}
      {sandboxMissing.length > 0 && (
        <p className="notice busy ask">
          eBay läuft im Testmodus (Sandbox). Bitte trag die Sandbox-Schlüssel (
          {sandboxMissing.join(', ')}) in die Datei <code>.env</code> im Projektordner ein und
          starte SSF neu. Die Vorlage <code>.env.example</code> erklärt, wo du sie findest.
        </p>
      )}
      {missing.length === 0 && (
        <p className="muted">
          Verschlüsselt im Schlüsselbund gespeichert. Werte aus .env (Entwicklung) haben Vorrang und
          sind hier nur angezeigt.
        </p>
      )}
      {secrets && (
        <div className="keys">
          {KEY_FIELDS.map(({ key, label, where, url }) => (
            <label key={key}>
              {label}{' '}
              <span className={missing.includes(key) ? 'error' : 'muted'}>
                (
                {secrets[key] === 'env'
                  ? 'aus .env'
                  : secrets[key] === 'stored'
                    ? 'gespeichert'
                    : 'fehlt'}
                )
              </span>
              <input
                type={key.endsWith('SECRET') || key.endsWith('API_KEY') ? 'password' : 'text'}
                disabled={secrets[key] === 'env'}
                placeholder={secrets[key] === 'stored' ? '•••••• (leer lassen = behalten)' : ''}
                value={keyInput[key] ?? ''}
                onChange={(e) => setKeyInput({ ...keyInput, [key]: e.target.value })}
              />
              <span className="muted key-help">
                {where}{' '}
                <button
                  className="link"
                  onClick={(e) => {
                    e.preventDefault()
                    api.openExternal(url)
                  }}
                >
                  Seite öffnen
                </button>
              </span>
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
  )

  const chosenModel = AI_MODELS.find((model) => model.id === config.aiModel) ?? AI_MODELS[0]
  const keyMissing = (provider: keyof typeof PROVIDERS): boolean =>
    secrets?.[PROVIDERS[provider].key] === 'missing'
  const aiSection = (
    <>
      <h3>KI</h3>
      <label>
        KI-Modell für alle Aufgaben (Entwurf, Kategorie und Merkmale, Preis, Bilder, Textprüfung)
        <select
          value={chosenModel.id}
          disabled={busy}
          onChange={(e) => {
            const id = e.target.value
            void run('KI-Modell', async () => {
              const next = await api.saveAiModel(id)
              onChange(next)
              setCostTotals(next.aiCostTotals)
              return `${aiModelLabel(next.aiModel)} gilt ab dem nächsten KI-Aufruf`
            })
          }}
        >
          {AI_MODELS.map((model) => (
            <option key={model.id} value={model.id}>
              {`${model.label.de}${model.id === DEFAULT_AI_MODEL ? ', empfohlen' : ''} (${PROVIDERS[model.provider].name}, ${perMillion(model.price.input)} / ${perMillion(model.price.output)} USD je Mio. Token Eingabe / Ausgabe)${keyMissing(model.provider) ? ' – Schlüssel fehlt' : ''}`}
            </option>
          ))}
        </select>
      </label>
      {keyMissing(chosenModel.provider) && (
        <p className="error">
          Für {chosenModel.label.de} fehlt der {PROVIDERS[chosenModel.provider].name} API-Schlüssel:
          unter „Schlüssel“ eintragen, sonst schlägt jeder KI-Aufruf fehl.
        </p>
      )}
      <p className="muted">
        Opus ist am genauesten; günstigere Modelle haben im Test schlechter erkannt und beschrieben.
        Die Wahl gilt ab dem nächsten KI-Aufruf.
      </p>
      <p>
        KI-Kosten bisher:{' '}
        {costTotals ? (
          <>
            Anthropic {formatUsd(costTotals.anthropic)}, OpenAI {formatUsd(costTotals.openai)}{' '}
            <span className="muted">
              (seit {new Date(costTotals.since).toLocaleDateString('de-DE')})
            </span>
          </>
        ) : (
          'noch keine gezählt'
        )}
      </p>
      <p className="muted">
        Zu Listenpreisen gerechnet, alle Artikel zusammen, zum Vergleich mit den Abrechnungen von
        Anthropic und OpenAI.
      </p>
    </>
  )

  // the Photos library of this Mac, offered while it is not the picture folder yet (Id 21)
  const offerPhotosLibrary =
    !!folder?.photosLibrary && folder.photosLibrary !== config.pictureFolder

  return (
    <section className="item-step">
      <h2>Einstellungen</h2>
      {/* results first: the notice sticks to the top, visible wherever the page is scrolled */}
      {busy && <p className="notice busy">Bitte warten …</p>}
      {message && <p className={`notice ${message.ok ? 'ok' : 'error'}`}>{message.text}</p>}
      {missing.length > 0 && keysSection}
      <h3>Bilder</h3>
      <p className="muted">
        Am schnellsten kommen Fotos direkt vom iPhone: im Schritt Bilder auf „Handy verbinden“.
        Zusätzlich kann SSF einen Ordner auf diesem Mac zeigen (optional, z. B. iCloud-Fotos;
        Unterordner eingeschlossen, neueste zuerst). Dort verändert oder löscht SSF nichts.
      </p>
      <p>
        Bilderordner: <code>{config.pictureFolder ?? 'keiner (nur Fotos vom Handy)'}</code>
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
        {offerPhotosLibrary && (
          <button disabled={busy} onClick={() => pickFolder(api.usePhotosLibrary)}>
            iCloud-Fotos verwenden
          </button>
        )}
        <button disabled={busy} onClick={() => pickFolder(api.choosePictureFolder)}>
          Anderen Ordner wählen…
        </button>
      </div>
      {offerPhotosLibrary && (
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
            Umgebung: <strong>eBay Sandbox (Test)</strong> (EBAY_ENV in .env, nur Entwicklung).{' '}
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
        {status && !status.loggedIn && (
          <button
            disabled={busy}
            title="Für Passkeys und Passwort-Manager: die Anmeldung läuft in deinem normalen Browser"
            onClick={() => {
              setBrowserLogin(true)
              void run('Browser geöffnet', () => api.ebayLoginInBrowser())
            }}
          >
            Im Browser anmelden (Passkey)…
          </button>
        )}
      </div>
      {browserLogin && status && !status.loggedIn && (
        <div className="notice busy browser-login">
          <ol>
            <li>Im Browser bei eBay anmelden (Passkey oder Passwort) und zustimmen.</li>
            <li>
              eBay zeigt danach eine Bestätigungsseite. Deren Adresse kopieren: ⌘L, dann ⌘C. Der
              Code darin gilt 5 Minuten.
            </li>
            <li>
              Hier einfügen (⌘V):{' '}
              <input
                autoFocus
                placeholder="https://signin.ebay.de/…code=…"
                value=""
                onChange={(event) => {
                  const pasted = event.target.value
                  if (busy || !pasted.trim()) return
                  void run('Anmelden', async () => {
                    setStatus(await api.ebayFinishBrowserLogin(pasted))
                    setBrowserLogin(false)
                  })
                }}
              />
            </li>
          </ol>
          <button className="link" disabled={busy} onClick={() => setBrowserLogin(false)}>
            Abbrechen
          </button>
        </div>
      )}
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
      <h3>Kleinanzeigen</h3>
      <p>
        Anmeldung:{' '}
        <strong>
          {kleinanzeigen === null ? '…' : kleinanzeigen ? 'angemeldet' : 'nicht angemeldet'}
        </strong>
        <span className="muted">
          {' '}
          Im Anmeldefenster einloggen und den Cookie-Hinweis beantworten; es schließt sich dann von
          selbst. Danach füllt „Bei Kleinanzeigen einstellen …“ das Formular ohne Umweg aus.
        </span>
      </p>
      <div className="row">
        {kleinanzeigen ? (
          <button
            disabled={busy}
            onClick={() =>
              run('Abmelden', async () => setKleinanzeigen(await api.kleinanzeigenLogout()))
            }
          >
            Bei Kleinanzeigen abmelden
          </button>
        ) : (
          <button
            disabled={busy || kleinanzeigen === null}
            onClick={() =>
              run('Anmelden', async () => {
                const loggedIn = await api.kleinanzeigenLogin()
                setKleinanzeigen(loggedIn)
                if (!loggedIn) throw new Error('Fenster ohne Anmeldung geschlossen.')
              })
            }
          >
            Bei Kleinanzeigen anmelden…
          </button>
        )}
      </div>
      <h3>finn.no</h3>
      <p>
        Anmeldung: <strong>{finn === null ? '…' : finn ? 'angemeldet' : 'nicht angemeldet'}</strong>
        <span className="muted">
          {' '}
          Die Anmeldung ist ein Code per E-Mail und BankID, einmal im Anmeldefenster der App; die
          Sitzung bleibt gespeichert. Danach füllt „Legg ut på finn.no …“ das Formular ohne Umweg
          aus.
        </span>
      </p>
      <div className="row">
        {finn ? (
          <button
            disabled={busy}
            onClick={() => run('Abmelden', async () => setFinn(await api.finnLogout()))}
          >
            Bei finn.no abmelden
          </button>
        ) : (
          <button
            disabled={busy || finn === null}
            onClick={() =>
              run('Anmelden', async () => {
                const loggedIn = await api.finnLogin()
                setFinn(loggedIn)
                if (!loggedIn) throw new Error('Fenster ohne Anmeldung geschlossen.')
              })
            }
          >
            Bei finn.no anmelden…
          </button>
        )}
      </div>
      {aiSection}
      {missing.length === 0 && keysSection}
    </section>
  )
}
