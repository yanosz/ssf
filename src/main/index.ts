import { app, screen, session, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { loadConfig, saveConfig } from './config'
import { applyDefaultEbayEnv, loadDotEnv } from './env'
import { applyStoredSecrets } from './secrets'
import { registerIpc, shutdownIpc } from './ipc'
import { startBounds } from '@shared/windowBounds'

async function createWindow(): Promise<void> {
  const { windowBounds } = await loadConfig()
  // the display the window was on last time, otherwise the one I am working on right now
  const display = windowBounds
    ? screen.getDisplayMatching(windowBounds)
    : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const mainWindow = new BrowserWindow({
    ...startBounds(display.workArea, windowBounds),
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

  // Remember size and position (Id 28: the pages are laid out for the window I use).
  mainWindow.on('close', () => {
    void loadConfig().then((config) =>
      saveConfig({ ...config, windowBounds: mainWindow.getNormalBounds() })
    )
  })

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
app.whenReady().then(async () => {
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

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) void createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('will-quit', () => shutdownIpc())

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
