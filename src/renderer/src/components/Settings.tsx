import type { AppConfig } from '@shared/types'

interface Props {
  config: AppConfig
  onChange: (config: AppConfig) => void
}

export function Settings({ config, onChange }: Props): React.JSX.Element {
  return (
    <section>
      <h2>Einstellungen</h2>
      <p>
        Bilderordner: <code>{config.pictureFolder ?? 'nicht gesetzt'}</code>
      </p>
      <button className="primary" onClick={() => window.api.choosePictureFolder().then(onChange)}>
        Ordner wählen…
      </button>
    </section>
  )
}
