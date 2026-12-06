import { BrowserWindow, app, session, shell, type WebContents } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { langOf } from '@shared/lang'
import { ebayPictures } from '@shared/pictureVariant'
import type { Offer, Picture } from '@shared/types'
import { renderEbayImage } from './pictures/variants'

/**
 * What the windows on Kleinanzeigen's and FINN's own forms share (Ids 32, 40): a window on a
 * lasting session of its own, the pictures as files, waiting for the cookie banner, typed text,
 * the file field. Page-side code is passed in as JavaScript expressions, so each form keeps its
 * own selectors.
 */

export const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Whether the session is logged in: the form's address answers on itself, without sending me to
 * a login. Not from `response.url`: Electron's `session.fetch` leaves it empty, also after
 * redirects (seen in Electron 44.9.3: a logged-out session got "200, url ''" with FINN's login
 * page as body). So redirects are not followed: logged out, the fetch rejects with "Redirect was
 * cancelled". A network failure counts as not logged in, too.
 */
export async function servesWithoutRedirect(partition: string, url: string): Promise<boolean> {
  try {
    const response = await session.fromPartition(partition).fetch(url, { redirect: 'manual' })
    return response.ok
  } catch (error) {
    if (!String(error).includes('Redirect was cancelled')) {
      console.error(`login status ${new URL(url).hostname}`, error)
    }
    return false
  }
}

/** A window on a site's form in the given lasting session. */
export function formWindow(title: string, partition: string): BrowserWindow {
  const win = new BrowserWindow({
    width: 1100,
    height: 950,
    title,
    autoHideMenuBar: true,
    webPreferences: { partition, sandbox: true }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // A form with text in it asks "leave the page?". Electron shows no such question and just
  // keeps the window open, and with it the whole app when I quit: closing must always work.
  win.webContents.on('will-prevent-unload', (event) => event.preventDefault())
  return win
}

/**
 * The pictures as they would go to eBay (the set of Id 24), as files a form's upload field can
 * take, in a temp folder of their own per offer. A missing picture is reported in the offer's
 * language (Id 40).
 */
export async function pictureFiles(
  offer: Offer,
  pictures: Map<string, Picture>,
  folder: string,
  max = Infinity
): Promise<string[]> {
  const dir = join(app.getPath('temp'), folder, offer.id)
  await fs.rm(dir, { recursive: true, force: true })
  await fs.mkdir(dir, { recursive: true })
  const files: string[] = []
  for (const [index, spec] of ebayPictures(offer).slice(0, max).entries()) {
    const file = join(dir, `${String(index + 1).padStart(2, '0')}.jpg`)
    await fs.writeFile(file, await renderEbayImage(spec, pictures, langOf(offer.platform)))
    files.push(file)
  }
  return files
}

/** How long the form must be free of the banner before typing starts (seen: 0.6 s after load). */
const BANNER_SETTLE_MS = 2500
/** After I answered the banner it does not come back; a short pause is enough. */
const BANNER_GONE_MS = 500

/** Whether the cookie banner is open; `isOpen` is the page's JavaScript that tells. */
export async function bannerOpen(page: WebContents, isOpen: string): Promise<boolean> {
  return (await page.executeJavaScript(isOpen)) as boolean
}

/**
 * The cookie banner is mine to answer, so the app waits. Resolves true once no banner is in the
 * way: none came, or I answered it, however long that takes. False when the form was left
 * meanwhile.
 */
export async function bannerAnswered(
  page: WebContents,
  isOpen: string,
  stillHere: () => boolean
): Promise<boolean> {
  let needed = BANNER_SETTLE_MS
  let freeSince = Date.now()
  while (stillHere()) {
    try {
      if (await bannerOpen(page, isOpen)) {
        needed = BANNER_GONE_MS
        freeSince = Date.now()
      } else if (Date.now() - freeSince >= needed) {
        return true
      }
    } catch {
      // the page is changing under us; stillHere decides
    }
    await wait(200)
  }
  return false
}

/** Polls the page's JavaScript `check` until it is true; false after `ms` or when the form was left. */
export async function appears(
  page: WebContents,
  check: string,
  ms: number,
  stillHere: () => boolean
): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end && stillHere(); await wait(250)) {
    if (await page.executeJavaScript(check)) return true
  }
  return false
}

/**
 * Types text into a field; `element` is the page's JavaScript that finds the real input or
 * textarea (in a component's shadow root, too). The forms are React pages: a value set by script
 * is ignored, typed text is taken. The text replaces what is there. True if the field then holds
 * exactly the text.
 */
export async function typeText(page: WebContents, element: string, text: string): Promise<boolean> {
  const focused = (await page.executeJavaScript(
    `(() => { const el = ${element}; if (!el) return false
      el.scrollIntoView({ block: 'center' }); el.focus(); el.select(); return el.getRootNode().activeElement === el })()`
  )) as boolean
  if (!focused) return false
  await page.insertText(text)
  await wait(300)
  return (await page.executeJavaScript(
    `(${element}).value.replace(/\\r/g, '') === ${JSON.stringify(text)}`
  )) as boolean
}

/**
 * Puts files into the form's file field. A page cannot fill a file field; the browser's own
 * protocol can (`withProtocol`). False if there is no such field.
 */
export async function setFiles(
  page: WebContents,
  selector: string,
  files: string[]
): Promise<boolean> {
  const { root } = await page.debugger.sendCommand('DOM.getDocument')
  const { nodeId } = await page.debugger.sendCommand('DOM.querySelector', {
    nodeId: root.nodeId,
    selector
  })
  if (!nodeId) return false
  await page.debugger.sendCommand('DOM.setFileInputFiles', { nodeId, files })
  return true
}

/**
 * Runs with the browser's own protocol attached: it fills the file field, and it lets the page
 * act as focused, so the form reacts to typing and leaving a field even while I look at another
 * window.
 */
export async function withProtocol<T>(page: WebContents, run: () => Promise<T>): Promise<T> {
  const protocol = page.debugger
  protocol.attach('1.3')
  try {
    await protocol.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
    return await run()
  } finally {
    if (protocol.isAttached()) protocol.detach()
  }
}
