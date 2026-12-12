import { app, session, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { loadConfig, updateConfig } from './config'
import { applyDefaultEbayEnv, loadDotEnv } from './env'
import { applyStoredSecrets } from './secrets'
import { registerIpc, shutdownIpc } from './ipc'

async function createWindow(): Promise<void> {
  const { windowBounds } = await loadConfig()
  const mainWindow = new BrowserWindow({
    // every wizard page fits this size without scrolling on the Mac (Id 28)
    width: 1000,
    height: 980,
    ...(windowBounds ?? {}),
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Remember size and position (Id 28: the pages are laid out for the window I use). The close
  // waits for the save, because closing the window ends the app (Id 30).
  let boundsSaved = false
  mainWindow.on('close', (event) => {
    if (boundsSaved) return
    event.preventDefault()
    boundsSaved = true
    const windowBounds = mainWindow.getNormalBounds()
    void updateConfig({ windowBounds })
      .catch((error) => console.error('window bounds not saved', error))
      .finally(() => mainWindow.close())
  })
  // SSF is one window: closing it ends the app, also on macOS, together with the login and
  // research windows, the upload server and the folder watcher (Id 30).
  mainWindow.on('closed', () => app.quit())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // the dev server's URL in development, the built page otherwise
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// One instance only (Id 30): a second one would serve the same offers and settings files and
// fight over the upload port. Starting SSF again brings the running window to the front.
const firstInstance = app.requestSingleInstanceLock()
if (!firstInstance) {
  // ./debug reads this line to say why its start ended at once (Id 42)
  console.log('SSF is already running on this machine; this start quits.')
  app.quit()
}
app.on('second-instance', () => {
  // the visible one: the barcode reader (Id 31) is a hidden window
  const window = BrowserWindow.getAllWindows().find((candidate) => candidate.isVisible())
  if (!window) return
  if (window.isMinimized()) window.restore()
  window.focus()
})

app.whenReady().then(async () => {
  // a second instance is on its way out; it must not open the files or the upload port
  if (!firstInstance) return
  // F12 toggles DevTools in development; CommandOrControl+R is ignored in production
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  loadDotEnv()
  await applyStoredSecrets()
  applyDefaultEbayEnv()
  // German for the built-in spellchecker of the text fields (Id 27); macOS uses the system's.
  session.defaultSession.setSpellCheckerLanguages(['de-DE'])
  await registerIpc()
  await createWindow()
})

app.on('will-quit', () => shutdownIpc())

app.on('window-all-closed', () => app.quit())
