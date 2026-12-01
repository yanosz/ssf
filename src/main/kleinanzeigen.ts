import { BrowserWindow, app, dialog, session, shell } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'
import { IPC } from '@shared/api'
import {
  KA_PICTURES_MAX,
  KA_POST_URL,
  kleinanzeigenAd,
  kleinanzeigenProblems,
  publishedAdId,
  type KleinanzeigenAd
} from '@shared/kleinanzeigen'
import { ebayPictures } from '@shared/pictureVariant'
import type { Offer, Picture } from '@shared/types'
import { renderEbayImage } from './pictures/variants'
import * as store from './store'

/**
 * Kleinanzeigen (Id 32): there is no API, so the app opens Kleinanzeigen's own form "Anzeige
 * aufgeben" in a window with my login and types the offer into it. It never presses "Anzeige
 * aufgeben": I check the form and publish it myself. Selectors and timings come from the spike
 * (docs/spikes/kleinanzeigen-form.md); whatever the app could not set is named in a message, so
 * a changed page costs some typing, not a wrong ad.
 */

let open: BrowserWindow | null = null

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** The pictures as they would go to eBay, as files the form's upload field can take. */
async function pictureFiles(offer: Offer, pictures: Map<string, Picture>): Promise<string[]> {
  const dir = join(app.getPath('temp'), 'ssf-kleinanzeigen', offer.id)
  await fs.rm(dir, { recursive: true, force: true })
  await fs.mkdir(dir, { recursive: true })
  const files: string[] = []
  for (const [index, spec] of ebayPictures(offer).slice(0, KA_PICTURES_MAX).entries()) {
    const file = join(dir, `${String(index + 1).padStart(2, '0')}.jpg`)
    await fs.writeFile(file, await renderEbayImage(spec, pictures))
    files.push(file)
  }
  return files
}

/**
 * Kleinanzeigen's cookie banner. It is a modal dialog that shows up about half a second after
 * the page and locks the form: while it is open no field takes text. Answering it is my
 * decision, so the app waits. Declining goes over a settings page and loads the form afresh.
 */
const BANNER = '#gdpr-banner'
/** How long the form must be free of the banner before typing starts (seen: 0.6 s after load). */
const BANNER_SETTLE_MS = 2500
/** After I answered the banner it does not come back; a short pause is enough. */
const BANNER_GONE_MS = 500

async function bannerOpen(win: BrowserWindow): Promise<boolean> {
  return (await win.webContents.executeJavaScript(
    `(() => { const b = document.querySelector(${JSON.stringify(BANNER)}); if (!b) return false
      const r = b.getBoundingClientRect(); return b.open === true || (r.width > 0 && r.height > 0) })()`
  )) as boolean
}

/**
 * Resolves true once no banner is in the way: none came, or I answered it, however long that
 * takes. False when the form was left meanwhile.
 */
async function bannerAnswered(win: BrowserWindow, stillHere: () => boolean): Promise<boolean> {
  let needed = BANNER_SETTLE_MS
  let freeSince = Date.now()
  while (stillHere()) {
    try {
      if (await bannerOpen(win)) {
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

/**
 * Types the ad into the loaded form; returns what could not be set (German, for me), or null
 * when the form was left before the typing was through (`stillHere`); then nothing is to be
 * reported and the next load of the form starts over.
 *
 * Typing starts only when the cookie banner is out of the way. If the banner still comes in the
 * middle of it, the typing is done again after I answered it; text replaces what is there and
 * pictures are not uploaded twice.
 *
 * Runs with the browser's own protocol attached: it fills the file field, and it lets the page
 * act as focused, so the form reacts (category suggestion on leaving the title) even while I
 * look at another window.
 */
export async function fillForm(
  win: BrowserWindow,
  ad: KleinanzeigenAd,
  files: string[],
  stillHere: () => boolean = () => !win.isDestroyed()
): Promise<string[] | null> {
  if (!(await bannerAnswered(win, stillHere))) return null
  const protocol = win.webContents.debugger
  protocol.attach('1.3')
  try {
    await protocol.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
    let missing = await typeAd(win, ad, files, stillHere)
    if (missing.length > 0 && stillHere() && (await bannerOpen(win))) {
      if (!(await bannerAnswered(win, stillHere))) return null
      missing = await typeAd(win, ad, files, stillHere)
    }
    return stillHere() ? missing : null
  } finally {
    if (protocol.isAttached()) protocol.detach()
  }
}

async function typeAd(
  win: BrowserWindow,
  ad: KleinanzeigenAd,
  files: string[],
  stillHere: () => boolean
): Promise<string[]> {
  const page = win.webContents
  const js = <T>(code: string): Promise<T> => page.executeJavaScript(code) as Promise<T>
  const appears = async (selector: string, ms: number): Promise<boolean> => {
    for (const end = Date.now() + ms; Date.now() < end && stillHere(); await wait(250)) {
      if (await js<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`)) return true
    }
    return false
  }
  // The form is a React page: a value set by script is ignored, typed text is taken.
  const type = async (selector: string, text: string): Promise<boolean> => {
    const focused = await js<boolean>(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false
        el.scrollIntoView({ block: 'center' }); el.focus(); el.select(); return document.activeElement === el })()`
    )
    if (!focused) return false
    await page.insertText(text)
    await wait(300)
    return js<boolean>(
      `document.querySelector(${JSON.stringify(selector)}).value.replace(/\\r/g, '') === ${JSON.stringify(text)}`
    )
  }
  const click = (selector: string): Promise<boolean> =>
    js<boolean>(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.click(); return !!el })()`
    )
  const clickButton = (text: string): Promise<boolean> =>
    js<boolean>(
      `(() => { const el = [...document.querySelectorAll('button,[role=option]')].find((b) => b.innerText.trim().startsWith(${JSON.stringify(text)})); if (el) el.click(); return !!el })()`
    )

  const missing: string[] = []
  const step = async (name: string, run: () => Promise<boolean>): Promise<void> => {
    if (!stillHere()) return
    try {
      if (!(await run())) missing.push(name)
    } catch (error) {
      console.error(`kleinanzeigen: ${name}`, error)
      missing.push(name)
    }
  }

  if (!(await appears('#ad-title', 15000))) return ['das ganze Formular (Seite nicht erkannt)']

  // Pictures first, they upload while the rest is typed. A page cannot fill a file field; the
  // browser's own protocol can.
  await step('Bilder', async () => {
    // already uploaded by an earlier try that the cookie banner interrupted
    if (await js<boolean>(`document.querySelectorAll('input[name^="adImages"]').length > 0`)) {
      return true
    }
    const { root } = await page.debugger.sendCommand('DOM.getDocument')
    const { nodeId } = await page.debugger.sendCommand('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: 'input[type=file]'
    })
    if (!nodeId) return false
    await page.debugger.sendCommand('DOM.setFileInputFiles', { nodeId, files })
    return true
  })
  await step('Titel', () => type('#ad-title', ad.title))
  // leaving the title makes Kleinanzeigen suggest a category
  await js(`document.activeElement && document.activeElement.blur()`)
  await step('Beschreibung', () => type('#ad-description', ad.description))
  if (ad.priceEur !== null) {
    await step('Preis', () => type('#ad-price-amount', String(ad.priceEur)))
    await js(`document.activeElement && document.activeElement.blur()`)
    await step('Preistyp VB', async () => {
      if (!(await click('#ad-price-type')) || !(await appears('[role=option]', 3000))) return false
      await clickButton('VB')
      await wait(400)
      return js<boolean>(`document.querySelector('input[name=priceType]')?.value === 'NEGOTIABLE'`)
    })
  } else {
    missing.push('Preis (keine Preisschätzung im Angebot)')
  }
  // The category's own fields (shipping, condition) exist only once a category is chosen.
  await step('Kategorie', async () => {
    if (!(await appears('input[name="category-suggestions"]', 8000))) return false
    await click('input[name="category-suggestions"]')
    return true
  })
  await step('„Nur Abholung“', async () => {
    if (!(await appears('#ad-shipping-enabled-no', 6000))) return false
    await click('#ad-shipping-enabled-no')
    await wait(400)
    return js<boolean>(`document.querySelector('#ad-shipping-enabled-no').checked`)
  })
  if (ad.condition !== null) {
    // not every category asks for a condition; where there is no such button nothing is missing
    const asked = await clickButton('Zustand auswählen')
    if (asked) {
      await step('Zustand', async () => {
        const radio = `input[type=radio][value="${ad.condition}"]`
        if (!(await appears(radio, 4000))) return false
        await click(radio)
        await wait(300)
        return clickButton('Bestätigen')
      })
    }
  }
  await js(`window.scrollTo({ top: 0 })`)
  return missing
}

/** Remembers the ad once I published it: Kleinanzeigen then shows its confirmation page. */
async function rememberPublished(offerId: string, adId: string): Promise<void> {
  const offer = await store.saveOffer({
    ...(await store.getOffer(offerId)),
    kleinanzeigen: { adId, publishedAt: new Date().toISOString() }
  })
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.offerUpdated, offer)
}

/** Its own lasting session: I log in and answer the cookie banner once, not for every ad. */
const PARTITION = 'persist:kleinanzeigen'

/** A window on Kleinanzeigen in that session; the one before it is closed. */
function kleinanzeigenWindow(title: string): BrowserWindow {
  open?.destroy()
  const win = new BrowserWindow({
    width: 1100,
    height: 950,
    title,
    autoHideMenuBar: true,
    webPreferences: { partition: PARTITION, sandbox: true }
  })
  open = win
  win.on('closed', () => {
    if (open === win) open = null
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

/** Whether the stored session is logged in: only then Kleinanzeigen serves the form. */
export async function kleinanzeigenLoggedIn(): Promise<boolean> {
  try {
    const response = await session.fromPartition(PARTITION).fetch(KA_POST_URL)
    return response.ok && response.url.startsWith(KA_POST_URL)
  } catch (error) {
    console.error('kleinanzeigen: status', error)
    return false
  }
}

/**
 * Step one (Id 32): a window to log in and to answer the cookie banner, once. It closes by
 * itself when both are done. Resolves with whether I got as far as being logged in.
 */
export async function kleinanzeigenLogin(): Promise<boolean> {
  const win = kleinanzeigenWindow('Bei Kleinanzeigen anmelden')
  // Kleinanzeigen showing the form is the proof of the login; no second question needed.
  let loggedIn = false
  const done = new Promise<void>((resolve) => {
    win.on('closed', () => resolve())
    win.webContents.on('did-finish-load', () => {
      // back on the form: logged in. What is left is the banner, which comes on this page.
      if (!win.webContents.getURL().startsWith(KA_POST_URL)) return
      const stillHere = (): boolean =>
        !win.isDestroyed() && win.webContents.getURL().startsWith(KA_POST_URL)
      loggedIn = true
      void bannerAnswered(win, stillHere).then((answered) => {
        if (answered && !win.isDestroyed()) win.close()
      })
    })
  })
  void win.loadURL(KA_POST_URL).catch((error) => console.error('kleinanzeigen: load', error))
  await done
  return loggedIn
}

/** Forgets the Kleinanzeigen session: login, cookies, the banner's answer. */
export async function kleinanzeigenLogout(): Promise<void> {
  open?.destroy()
  await session.fromPartition(PARTITION).clearStorageData()
}

/**
 * Step two: opens Kleinanzeigen's form for an offer and fills it. Without a login, step one
 * runs first. Resolves when the window with the form is open; the filling goes on in it.
 */
export async function openKleinanzeigen(
  offerId: string,
  pictures: Map<string, Picture>
): Promise<void> {
  const offer = await store.getOffer(offerId)
  const problems = kleinanzeigenProblems(offer)
  if (problems.length > 0) throw new Error(problems.join(' '))
  const ad = kleinanzeigenAd(offer)
  const files = await pictureFiles(offer, pictures)
  if (!(await kleinanzeigenLoggedIn()) && !(await kleinanzeigenLogin())) {
    throw new Error('Nicht bei Kleinanzeigen angemeldet: Das Anmeldefenster wurde geschlossen.')
  }
  const win = kleinanzeigenWindow('Kleinanzeigen')

  // The form may load more than once before it is filled: after a login Kleinanzeigen asks for
  // again, or when I decline cookies over its settings page. Each load starts over and ends the try
  // before it; once a form is filled, later loads are left alone.
  let filled = false
  let load = 0
  win.webContents.on('did-finish-load', () => {
    const url = win.webContents.getURL()
    const adId = publishedAdId(url)
    if (adId) {
      void rememberPublished(offerId, adId).catch((error) =>
        console.error('kleinanzeigen: remember', error)
      )
      return
    }
    if (filled || !url.startsWith(KA_POST_URL)) return
    const mine = ++load
    const stillHere = (): boolean =>
      !win.isDestroyed() && mine === load && win.webContents.getURL().startsWith(KA_POST_URL)
    void fillForm(win, ad, files, stillHere)
      .catch((error) => {
        console.error('kleinanzeigen: fill', error)
        return stillHere() ? ['das Formular (Fehler beim Ausfüllen)'] : null
      })
      .then((missing) => {
        if (missing === null) return
        filled = true
        if (missing.length === 0 || win.isDestroyed()) return
        void dialog.showMessageBox(win, {
          type: 'warning',
          message: 'Nicht alles konnte eingetragen werden',
          detail: `Bitte von Hand ergänzen: ${missing.join(', ')}.`
        })
      })
  })
  void win.loadURL(KA_POST_URL).catch((error) => console.error('kleinanzeigen: load', error))
}
