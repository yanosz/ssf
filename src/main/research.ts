import { BrowserWindow } from 'electron'
import { IPC, type ResearchPage } from '@shared/api'
import { PAGE_TEXT_MAX_CHARS, type PageContext } from '@shared/ai/draft'

/**
 * The research window: a plain browser window (persistent session, so cookie consents stick)
 * where I look for the product page myself. The Artikel step can then hand the current page
 * to the AI. One window at a time.
 */
let research: BrowserWindow | undefined

function current(): ResearchPage | null {
  if (!research || research.isDestroyed()) return null
  return { url: research.webContents.getURL(), title: research.webContents.getTitle() }
}

function broadcast(): void {
  const page = current()
  for (const win of BrowserWindow.getAllWindows()) {
    if (win !== research) win.webContents.send(IPC.researchChanged, page)
  }
}

export function openResearch(query: string): void {
  const url = `https://www.google.de/search?hl=de&q=${encodeURIComponent(query)}`
  if (research && !research.isDestroyed()) {
    research.loadURL(url)
    research.focus()
    return
  }
  research = new BrowserWindow({
    width: 1000,
    height: 800,
    title: 'Recherche',
    autoHideMenuBar: true,
    webPreferences: { partition: 'persist:research', sandbox: true }
  })
  research.webContents.setWindowOpenHandler(({ url: target }) => {
    research?.loadURL(target)
    return { action: 'deny' }
  })
  research.webContents.on('did-navigate', broadcast)
  research.webContents.on('did-navigate-in-page', broadcast)
  research.webContents.on('page-title-updated', broadcast)
  research.on('closed', () => {
    research = undefined
    broadcast()
  })
  research.loadURL(url)
}

/** Visible text of the page in the research window, for the AI. */
export async function currentPageContext(): Promise<PageContext> {
  const page = current()
  if (!page || !research) throw new Error('Das Recherche-Fenster ist nicht offen.')
  const text = (await research.webContents.executeJavaScript(
    'document.body ? document.body.innerText : ""',
    true
  )) as string
  return { ...page, text: text.replace(/\s+\n/g, '\n').slice(0, PAGE_TEXT_MAX_CHARS) }
}

export function closeResearch(): void {
  research?.close()
}
