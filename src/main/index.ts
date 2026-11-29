import { app, session, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { loadConfig, saveConfig } from './config'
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
    void loadConfig()
      .then((config) => saveConfig({ ...config, windowBounds }))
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

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
// One instance only (Id 30): a second one would serve the same offers and settings files and
// fight over the upload port. Starting SSF again brings the running window to the front.
const firstInstance = app.requestSingleInstanceLock()
if (!firstInstance) app.quit()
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
  // Set app user model id for windows
  electronApp.setAppUserModelId('tech.luehr.ebay-sell')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  loadDotEnv()
  await applyStoredSecrets()
  applyDefaultEbayEnv()
  // Fallback spellchecker (Id 27) when no LanguageTool server is configured.
  session.defaultSession.setSpellCheckerLanguages(['de-DE'])
  await registerIpc()
  await createWindow()
})

app.on('will-quit', () => shutdownIpc())

app.on('window-all-closed', () => app.quit())

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
