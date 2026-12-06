import { BrowserWindow, WebContentsView } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { IPC, type ResearchState } from '@shared/api'
import { PAGE_TEXT_MAX_CHARS, type PageContext } from '@shared/ai/draft'
import { langOf, type Lang } from '@shared/lang'
import { MESSAGES } from '@shared/messages'
import { broadcast } from './broadcast'
import { getOffer } from './store'

/**
 * The research window: a toolbar (own renderer page research.html) above a web view with a
 * persistent session, where I look for the product page myself. "Übernehmen" in the toolbar
 * hands the current page to the AI (handled in ipc.ts). One window at a time.
 */
const TOOLBAR_HEIGHT = 44

let win: BrowserWindow | undefined
let view: WebContentsView | undefined
let offerId: string | undefined
let busy = false
let error: string | null = null
let message: string | null = null
/** The language of the offer it was opened for: the toolbar and the search follow it (Id 40). */
let lang: Lang = 'de'

function alive(): boolean {
  return Boolean(win && !win.isDestroyed() && view)
}

function researchState(): ResearchState | null {
  if (!alive() || !view) return null
  const wc = view.webContents
  return {
    url: wc.getURL(),
    title: wc.getTitle(),
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
    busy,
    error,
    message
  }
}

function broadcastState(): void {
  broadcast(IPC.researchChanged, researchState())
}

function layout(): void {
  if (!win || !view) return
  const [width, height] = win.getContentSize()
  view.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width, height: Math.max(0, height - TOOLBAR_HEIGHT) })
}

function searchUrl(query: string): string {
  const google =
    lang === 'nb' ? 'https://www.google.no/search?hl=no' : 'https://www.google.de/search?hl=de'
  return `${google}&q=${encodeURIComponent(query)}`
}

/** The toolbar page, in the offer's language (src/renderer/src/research.ts reads `lang`). */
function loadToolbar(): void {
  if (!win) return
  win.setTitle(lang === 'nb' ? 'Slå opp på nettet' : 'Recherche')
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/research.html?lang=${lang}`)
  } else {
    win.loadFile(join(__dirname, '../renderer/research.html'), { query: { lang } })
  }
}

/** Opens the window for an offer, German or Norwegian like the offer's wizard (Id 40). */
export function openResearch(id: string, query: string): void {
  void getOffer(id)
    .then((offer) => langOf(offer.platform))
    .catch((): Lang => 'de')
    .then((offerLang) => show(id, query, offerLang))
}

function show(id: string, query: string, offerLang: Lang): void {
  offerId = id
  error = null
  message = null
  const langChanged = offerLang !== lang
  lang = offerLang
  if (alive() && view) {
    if (langChanged) loadToolbar()
    view.webContents.loadURL(searchUrl(query))
    win?.focus()
    return
  }
  win = new BrowserWindow({
    width: 1100,
    height: 850,
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false }
  })
  view = new WebContentsView({ webPreferences: { partition: 'persist:research' } })
  win.contentView.addChildView(view)
  layout()
  win.on('resize', layout)
  const wc = view.webContents
  wc.setWindowOpenHandler(({ url }) => {
    wc.loadURL(url)
    return { action: 'deny' }
  })
  wc.on('did-navigate', broadcastState)
  wc.on('did-navigate-in-page', broadcastState)
  wc.on('page-title-updated', broadcastState)
  wc.on('did-finish-load', broadcastState)
  wc.on('did-fail-load', (_e, code, desc, url) => {
    if (code !== -3) console.error('research load failed', code, desc, url)
  })
  win.on('closed', () => {
    win = undefined
    view = undefined
    busy = false
    broadcastState()
  })
  loadToolbar()
  win.webContents.on('did-finish-load', broadcastState)
  wc.loadURL(searchUrl(query)).catch(() => undefined)
}

/** Address bar input: a URL, a bare domain, or a search query. */
export function navigate(input: string): void {
  if (!view || !input) return
  let target: string
  if (/^https?:\/\//i.test(input)) target = input
  else if (!/\s/.test(input) && /\.[a-z]{2,}/i.test(input)) target = `https://${input}`
  else target = searchUrl(input)
  view.webContents.loadURL(target)
}

export function goBack(): void {
  view?.webContents.navigationHistory.goBack()
}

export function goForward(): void {
  view?.webContents.navigationHistory.goForward()
}

export function researchOfferId(): string | undefined {
  return offerId
}

export function setResearchBusy(
  value: boolean,
  result: { error?: string; message?: string } = {}
): void {
  busy = value
  error = result.error ?? null
  message = result.message ?? null
  broadcastState()
}

/** Brings the app's main window to the front, e.g. after Übernehmen. */
export function focusMainWindow(): void {
  BrowserWindow.getAllWindows()
    .find((w) => w !== win)
    ?.focus()
}

/** Visible text of the page in the research window, for the AI. */
export async function currentPageContext(): Promise<PageContext> {
  const state = researchState()
  if (!state || !view) throw new Error(MESSAGES[lang].researchClosed)
  const text = (await view.webContents.executeJavaScript(
    'document.body ? document.body.innerText : ""',
    true
  )) as string
  return {
    url: state.url,
    title: state.title,
    text: text
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .slice(0, PAGE_TEXT_MAX_CHARS)
  }
}

export function closeResearch(): void {
  win?.close()
}
