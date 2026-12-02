import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import { IPC } from '@shared/api'
import type {
  BarcodeCheck,
  CategoryAspect,
  Comp,
  AppConfig,
  DurationDays,
  ListingFormat,
  EbayCategory,
  ListingText,
  Offer,
  Picture,
  PictureFolderStatus,
  TextReviewResult
} from '@shared/types'
import { loadConfig, saveConfig } from './config'
import { fillAspectsWithAi } from './ai/aspects'
import { chooseCategory } from './ai/category'
import { requestDraft } from './ai/draft'
import { proposePriceWithAi } from './ai/price'
import { requestTextReview } from './ai/review'
import { authStatus, finishBrowserLogin, login, loginInBrowser, logout } from './ebay/auth'
import { searchComps } from './ebay/browse'
import { createScheduledListing, discardListing, publishNow, refreshStatuses } from './ebay/listing'
import {
  kleinanzeigenLoggedIn,
  kleinanzeigenLogin,
  kleinanzeigenLogout,
  openKleinanzeigen
} from './kleinanzeigen'
import { AI_COST_CAP_USD, costUsd, formatUsd } from '@shared/ai/cost'
import { findComps } from '@shared/comps'
import { hasAskedAspects } from '@shared/ai/aspects'
import type { PageContext } from '@shared/ai/draft'
import type {
  DetailsOutcome,
  DraftOutcome,
  PicturesOutcome,
  PriceOutcome
} from '@shared/ai/outcomes'
import { leafName, mergeCategories } from '@shared/ebay/categories'
import { offeredTiers } from '@shared/shipping/dhl'
import { downscaleForAi } from './pictures/downscale'
import { loadUpright } from './pictures/upright'
import { readProductBarcodes } from './platform/barcode'
import { isProductNumber } from '@shared/ean'
import { mapLimit } from '@shared/mapLimit'
import {
  closeResearch,
  currentPageContext,
  focusMainWindow,
  goBack,
  goForward,
  navigate,
  openResearch,
  researchOfferId,
  setResearchBusy
} from './research'
import { pictureId, scanFolder, watchFolder } from './pictures/scanner'
import { phoneUploadFolder, phoneUploadInfo, startPhoneUpload, stopPhoneUpload } from './phone'
import { photosLibraryOriginals } from './platform/photosLibrary'
import { scanErrorText, sortNewestFirst } from '@shared/pictures'
import { aspectsForCategory, conditionsForCategory, suggestCategories } from './ebay/taxonomy'
import { getThumbnailDataUrl } from './pictures/thumbnails'
import { saveSecrets, secretsStatus } from './secrets'
import { spellcheck, testLanguageTool } from './spellcheck'
import { ebayPictureThumbnail } from './pictures/variants'
import type { EbayPicture } from '@shared/pictureVariant'
import { requestPictureSet } from './ai/pictures'
import * as store from './store'

let pictures = new Map<string, Picture>()
let stopWatching: (() => void) | undefined
/** Why the last scan failed (plain German), shown in Einstellungen. */
let scanError: string | null = null
/** Pictures in the configured folder alone, for Einstellungen. */
let folderPictureCount = 0

/** The configured picture folder (optional, e.g. iCloud Photos); phone uploads come on top. */
let pictureFolder: string | null = null
/** Rescans run one after the other, so a slow older one never overwrites a newer result. */
let scanning: Promise<Picture[]> = Promise.resolve([])

/** Scans the picture folder and the phone upload folder (Id 29) and tells all windows. */
function rescan(): Promise<Picture[]> {
  scanning = scanning
    .catch(() => [])
    .then(async () => {
      const folder = pictureFolder
      scanError = null
      let list: Picture[] = []
      if (folder) {
        try {
          list = await scanFolder(folder)
        } catch (error) {
          console.error('scan failed', folder, error)
          scanError = scanErrorText((error as NodeJS.ErrnoException).code)
        }
      }
      const phone = await scanFolder(phoneUploadFolder(), { readCaptureDates: false }).catch(
        () => []
      )
      const all = sortNewestFirst([...new Map([...list, ...phone].map((p) => [p.id, p])).values()])
      pictures = new Map(all.map((p) => [p.id, p]))
      folderPictureCount = list.length
      broadcast(IPC.picturesChanged, all)
      return all
    })
  return scanning
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, payload)
  }
}

async function applyPictureFolder(folder: string | null): Promise<void> {
  stopWatching?.()
  stopWatching = undefined
  pictureFolder = folder
  await rescan()
  // an unreadable folder cannot be watched either (fs.watch throws); the error is in scanError
  if (folder && !scanError) {
    stopWatching = watchFolder(folder, () => void rescan())
  }
}

/** A picture arrived from the phone: show it, then let an open Bilder step select it. */
async function phonePictureArrived(path: string): Promise<void> {
  await rescan()
  broadcast(IPC.phonePictures, [pictureId(path)])
}

async function setPictureFolder(current: AppConfig, folder: string): Promise<AppConfig> {
  const next: AppConfig = { ...current, pictureFolder: folder }
  await saveConfig(next)
  await applyPictureFolder(folder)
  return next
}

export async function registerIpc(): Promise<void> {
  await startPhoneUpload((path) => void phonePictureArrived(path))
  const config = await loadConfig()
  // written back at once, so config.json shows the models per task to edit (Id 37)
  await saveConfig(config)
  await applyPictureFolder(config.pictureFolder)

  ipcMain.handle(IPC.getConfig, (): Promise<AppConfig> => loadConfig())
  ipcMain.handle(IPC.phoneUploadInfo, () => phoneUploadInfo())

  ipcMain.handle(IPC.choosePictureFolder, async (): Promise<AppConfig> => {
    const current = await loadConfig()
    const result = await dialog.showOpenDialog({
      title: 'Bilderordner wählen',
      defaultPath: current.pictureFolder ?? app.getPath('pictures'),
      // treatPackageAsDirectory: the Photos library is a package Finder does not open otherwise
      properties: ['openDirectory', 'createDirectory', 'treatPackageAsDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return current
    return setPictureFolder(current, result.filePaths[0])
  })

  ipcMain.handle(IPC.usePhotosLibrary, async (): Promise<AppConfig> => {
    const current = await loadConfig()
    const folder = await photosLibraryOriginals()
    return folder ? setPictureFolder(current, folder) : current
  })

  ipcMain.handle(IPC.pictureFolderStatus, async (): Promise<PictureFolderStatus> => ({
    photosLibrary: await photosLibraryOriginals(),
    pictureCount: folderPictureCount,
    error: scanError
  }))

  ipcMain.handle(IPC.listPictures, (): Picture[] => [...pictures.values()])

  ipcMain.handle(IPC.getThumbnail, async (_event, pictureId: string): Promise<string | null> => {
    const picture = pictures.get(pictureId)
    if (!picture) return null
    try {
      return await getThumbnailDataUrl(picture)
    } catch (error) {
      console.error('thumbnail failed', picture.path, error)
      return null
    }
  })

  ipcMain.handle(
    IPC.getEbayPictureThumbnail,
    async (_event, spec: EbayPicture): Promise<string | null> => {
      const picture = pictures.get(spec.pictureId)
      if (!picture) return null
      try {
        return await ebayPictureThumbnail(spec, pictures)
      } catch (error) {
        console.error('eBay picture preview failed', picture.path, error)
        return null
      }
    }
  )

  ipcMain.handle(IPC.proposePictures, (_event, id: string) => runPictureProposal(id))

  ipcMain.handle(IPC.listOffers, (): Promise<Offer[]> => store.listOffers())
  ipcMain.handle(IPC.createOffer, async (): Promise<Offer> => {
    const config = await loadConfig()
    // Last used ship-by date is the default while it is still today or later (Id 26).
    const today = new Date().toISOString().slice(0, 10)
    const shipBy =
      config.lastShipByDate && config.lastShipByDate >= today ? config.lastShipByDate : null
    return store.createOffer(config.lastDurationDays, shipBy, config.lastFormat)
  })
  ipcMain.handle(IPC.saveOffer, (_event, offer: Offer): Promise<Offer> => store.saveOffer(offer))
  ipcMain.handle(IPC.deleteOffer, (_event, id: string): Promise<void> => store.deleteOffer(id))

  ipcMain.handle(IPC.draftOffer, (_event, id: string, feedback: string | null) =>
    runDraftRound(id, feedback ? { feedback } : null)
  )

  ipcMain.handle(IPC.openResearch, async (_event, id: string): Promise<void> => {
    const offer = await store.getOffer(id)
    openResearch(id, offer.title || offer.identification || 'Produkt')
  })
  ipcMain.handle(IPC.ebayStatus, () => authStatus())
  ipcMain.handle(IPC.ebayLogin, () => login())
  ipcMain.handle(IPC.ebayLoginInBrowser, () => loginInBrowser())
  ipcMain.handle(IPC.ebayFinishBrowserLogin, (_event, pasted: string) => finishBrowserLogin(pasted))
  ipcMain.handle(IPC.ebayLogout, async () => {
    await logout()
    return authStatus()
  })
  ipcMain.handle(
    IPC.saveSeller,
    async (_event, seller: AppConfig['seller']): Promise<AppConfig> => {
      const next = { ...(await loadConfig()), seller }
      await saveConfig(next)
      return next
    }
  )
  ipcMain.handle(IPC.createListing, (_event, id: string) => createScheduledListing(id, pictures))
  ipcMain.handle(IPC.publishNow, (_event, id: string) => publishNow(id))
  ipcMain.handle(IPC.discardListing, (_event, id: string) => discardListing(id))
  ipcMain.handle(IPC.openKleinanzeigen, (_event, id: string) => openKleinanzeigen(id, pictures))
  ipcMain.handle(IPC.kleinanzeigenStatus, () => kleinanzeigenLoggedIn())
  ipcMain.handle(IPC.kleinanzeigenLogin, () => kleinanzeigenLogin())
  ipcMain.handle(IPC.kleinanzeigenLogout, async () => {
    await kleinanzeigenLogout()
    return kleinanzeigenLoggedIn()
  })
  ipcMain.handle(IPC.openExternal, (_event, url: string) => {
    if (/^https?:\/\//.test(url)) return shell.openExternal(url)
    return Promise.resolve()
  })

  ipcMain.handle(IPC.secretsStatus, () => secretsStatus())
  ipcMain.handle(IPC.saveSecrets, (_event, values: Parameters<typeof saveSecrets>[0]) =>
    saveSecrets(values)
  )
  ipcMain.handle(IPC.refreshListingStatuses, () => refreshStatuses())
  ipcMain.handle(IPC.spellcheck, (_event, text: string) => spellcheck(text))
  ipcMain.handle(IPC.testLanguageTool, (_event, url: string) => testLanguageTool(url))
  ipcMain.handle(
    IPC.saveLanguageToolUrl,
    async (_event, url: string | null): Promise<AppConfig> => {
      const next = { ...(await loadConfig()), languageToolUrl: url?.trim() || null }
      await saveConfig(next)
      return next
    }
  )

  ipcMain.handle(IPC.rememberShipByDate, async (_event, iso: string): Promise<AppConfig> => {
    const next = { ...(await loadConfig()), lastShipByDate: iso }
    await saveConfig(next)
    return next
  })

  ipcMain.handle(IPC.rememberDuration, async (_event, days: DurationDays): Promise<AppConfig> => {
    const next = { ...(await loadConfig()), lastDurationDays: days }
    await saveConfig(next)
    return next
  })

  ipcMain.handle(IPC.rememberFormat, async (_event, format: ListingFormat): Promise<AppConfig> => {
    const next: AppConfig = {
      ...(await loadConfig()),
      lastFormat: format === 'fixedPrice' ? 'fixedPrice' : 'auction'
    }
    await saveConfig(next)
    return next
  })

  // Price step (Id 7): comps from the Browse API, then the AI's start price proposal. Like every
  // AI call it saves nothing: the renderer applies the outcome to the latest offer (Id 37).
  ipcMain.handle(IPC.proposePrice, async (_event, id: string): Promise<PriceOutcome> => {
    const offer = await store.getOffer(id)
    if (offer.aiCostUsd >= AI_COST_CAP_USD) {
      throw new Error(`Kostenlimit erreicht: ${formatUsd(offer.aiCostUsd)} für diesen Artikel.`)
    }
    // the comps and the name of my condition at the same time (Id 37)
    const startedAt = Date.now()
    const [found, conditionName] = await Promise.all([
      findComps(offer.title, (query) => searchComps(query, offer.ebay.itemId)).catch((error) => {
        console.error('comps failed', error)
        return { comps: offer.comps, query: offer.compsQuery }
      }),
      offer.ebayCategory
        ? conditionsForCategory(offer.ebayCategory.id)
            .catch(() => [])
            .then((list) => list.find((c) => c.id === offer.conditionId)?.name ?? null)
        : null
    ])
    const { comps, query: compsQuery } = found
    console.log(
      'comps',
      `${((Date.now() - startedAt) / 1000).toFixed(1)} s`,
      comps.length,
      '|',
      compsQuery
    )
    const cheapest = offeredTiers(offer)[0] ?? null
    const model = (await loadConfig()).models.price
    const { proposal, usage } = await proposePriceWithAi(
      offer,
      conditionName,
      comps,
      cheapest?.priceEur ?? null,
      model
    )
    return { comps, compsQuery, proposal, costUsd: costUsd(usage, model) }
  })

  // "Text prüfen lassen" (Id 36): a proposal for description and bullets, applied only on my
  // confirmation in the renderer. The text comes from the fields, so unsaved edits count too.
  ipcMain.handle(
    IPC.reviewText,
    async (_event, id: string, text: ListingText): Promise<TextReviewResult> => {
      const offer = await store.getOffer(id)
      if (offer.aiCostUsd >= AI_COST_CAP_USD) {
        throw new Error(
          `Kostenlimit erreicht: ${formatUsd(offer.aiCostUsd)} von ${formatUsd(AI_COST_CAP_USD)} für diesen Artikel.`
        )
      }
      const conditionName =
        offer.ebayCategory && offer.conditionId
          ? ((await conditionsForCategory(offer.ebayCategory.id).catch(() => [])).find(
              (c) => c.id === offer.conditionId
            )?.name ?? null)
          : null
      const model = (await loadConfig()).models.review
      const { review, usage } = await requestTextReview(
        text,
        {
          identification: offer.identification,
          conditionName,
          conditionText: offer.conditionText,
          aspects: offer.aspects
        },
        model
      )
      // the renderer adds the cost; the text changes when I confirm the proposal
      return { review, model, costUsd: costUsd(usage, model) }
    }
  )

  ipcMain.handle(IPC.searchCategories, (_event, query: string) => suggestCategories(query))
  ipcMain.handle(IPC.getConditions, (_event, categoryId: string) =>
    conditionsForCategory(categoryId)
  )
  ipcMain.handle(IPC.getCategoryAspects, (_event, categoryId: string) =>
    aspectsForCategory(categoryId)
  )
  // "Weiter" into Kategorie & Merkmale or its start button (Id 35)
  ipcMain.handle(IPC.proposeDetails, (_event, id: string) => runDetailsProposal(id))
  // "Merkmale von der KI ausfüllen lassen" in Kategorie & Merkmale (Id 5)
  ipcMain.handle(IPC.fillAspects, async (_event, id: string): Promise<DetailsOutcome> => {
    const offer = await store.getOffer(id)
    const fill = await fillEbayAspects(offer, offer.aiCostUsd)
    if (!fill || !offer.ebayCategory) throw new Error('Erst eine eBay-Kategorie wählen.')
    const { costUsd: cost, ...filled } = fill
    return {
      category: offer.ebayCategory,
      fill: filled,
      error: null,
      forRound: offer.drafts.length,
      costUsd: cost
    }
  })
  ipcMain.handle(IPC.researchNavigate, (_event, input: string) => navigate(input))
  ipcMain.handle(IPC.researchBack, () => goBack())
  ipcMain.handle(IPC.researchForward, () => goForward())

  // "Übernehmen" in the research toolbar: AI round with the page, result pushed to the app.
  ipcMain.handle(IPC.researchTake, async (): Promise<void> => {
    const id = researchOfferId()
    if (!id) return
    setResearchBusy(true)
    focusMainWindow()
    try {
      const page = await currentPageContext()
      const outcome = await runDraftRound(id, { page })
      // the app applies it to the offer as it stands then, like any other draft round (Id 37)
      broadcast(IPC.draftOutcome, { offerId: id, outcome })
      setResearchBusy(false, { message: 'Übernommen ✓ – Entwurf im Hauptfenster prüfen' })
    } catch (e) {
      setResearchBusy(false, { error: e instanceof Error ? e.message : String(e) })
    }
  })
}

/**
 * The offer's selected pictures downscaled for the AI, after the per-offer cost cap (Id 23). The
 * checks throw at once, before anything is started next to it.
 */
function picturesForAi(offer: Offer): Promise<string[]> {
  if (offer.aiCostUsd >= AI_COST_CAP_USD) {
    throw new Error(
      `Kostenlimit erreicht: ${formatUsd(offer.aiCostUsd)} von ${formatUsd(AI_COST_CAP_USD)} für diesen Artikel.`
    )
  }
  const selected = offer.pictureIds.map((pid) => pictures.get(pid))
  if (selected.length === 0 || selected.some((p) => !p)) {
    throw new Error('Bilder fehlen oder sind nicht mehr im Ordner.')
  }
  return Promise.all(selected.map((p) => downscaleForAi(p!)))
}

/** The AI composes the set of pictures for eBay from the offer's selection (Id 24). */
async function runPictureProposal(id: string): Promise<PicturesOutcome> {
  const offer = await store.getOffer(id)
  const images = await picturesForAi(offer)
  const model = (await loadConfig()).models.pictures
  const { proposal, usage } = await requestPictureSet(images, offer.title, model)
  return { pictureIds: offer.pictureIds, proposal, costUsd: costUsd(usage, model) }
}

/**
 * Looks for a product barcode on the offer's pictures and looks the number up on eBay (Id 31).
 * Done once per selection; the result travels with the offer. A failure only means no barcode.
 */
async function barcodeCheckFor(offer: Offer): Promise<BarcodeCheck | null> {
  const checkedFor = [...offer.pictureIds].sort().join(',')
  const known = offer.barcodeCheck ?? null
  // read again when an older version kept a number that is no product number
  if (known?.checkedFor === checkedFor && (known.ean === null || isProductNumber(known.ean))) {
    return known
  }
  try {
    // every picture is read: a bundle carries a number per product, each on another picture;
    // several at a time, but not all of them decoded at once (Id 37)
    const perPicture = await mapLimit(
      offer.pictureIds,
      BARCODE_READS_AT_ONCE,
      async (pictureId) => {
        const picture = pictures.get(pictureId)
        if (!picture) return []
        const jpeg = (await loadUpright(picture, BARCODE_READ_SIDE)).toJPEG(85)
        return (await readProductBarcodes(jpeg)).filter(isProductNumber)
      }
    )
    const found = new Map<string, string>()
    perPicture.forEach((codes, i) => {
      for (const code of codes) if (!found.has(code)) found.set(code, offer.pictureIds[i])
    })
    // listings that mention each number, all at once; no hit is an answer too, an error is not
    // worth failing for
    const codes = await Promise.all(
      [...found].slice(0, BARCODES_MAX).map(async ([ean, pictureId]) => ({
        ean,
        pictureId,
        matches: await searchComps(ean, null, 5).catch((): Comp[] => [])
      }))
    )
    const [first, ...more] = codes
    if (!first) return { checkedFor, ean: null, pictureId: null, matches: [] }
    return { checkedFor, ...first, more }
  } catch (error) {
    console.error('barcode check failed', error)
    return known
  }
}

/** Longest side at which pictures are searched for barcodes: read fine at 1024 px in the test. */
const BARCODE_READ_SIDE = 2000
/** Product numbers looked up per offer; a bundle with more parts is described by its pictures. */
const BARCODES_MAX = 8
/** Pictures read for barcodes at the same time. */
const BARCODE_READS_AT_ONCE = 4

/** One AI round for an offer, with the per-offer cost cap (Id 23) checked first. */
async function runDraftRound(
  id: string,
  input: { feedback: string } | { page: PageContext } | null
): Promise<DraftOutcome> {
  const offer = await store.getOffer(id)
  // the barcodes are read while the pictures are downscaled for the AI (Id 37)
  const downscaled = picturesForAi(offer)
  const [images, barcodeCheck] = await Promise.all([downscaled, barcodeCheckFor(offer)])
  const model = (await loadConfig()).models.draft
  const { draft, usage } = await requestDraft(images, offer.drafts, input, barcodeCheck, model)
  const round = {
    createdAt: new Date().toISOString(),
    feedback: input && 'feedback' in input ? input.feedback : null,
    pageUrl: input && 'page' in input ? input.page.url : null,
    model,
    draft
  }
  return { round, barcodeCheck, costUsd: costUsd(usage, model) }
}

/**
 * Category and eBay's item specifics for the current draft (Ids 5, 35): the AI picks the
 * category unless I picked one myself, then fills that category's specifics.
 */
async function runDetailsProposal(id: string): Promise<DetailsOutcome> {
  const offer = await store.getOffer(id)
  if (offer.aiCostUsd >= AI_COST_CAP_USD) {
    throw new Error(`Kostenlimit erreicht: ${formatUsd(offer.aiCostUsd)} für diesen Artikel.`)
  }
  let category = offer.ebayCategory
  let cost = 0
  if (!category || !offer.ebayCategoryPickedByMe) {
    const proposal = await proposeCategory(offer)
    category = proposal.category
    cost += proposal.costUsd
  }
  if (!category) throw new Error('eBay schlägt keine Kategorie vor. Bitte oben eine suchen.')
  // a failed fill keeps the category: it is chosen and paid for, the step says what failed
  let fill: Awaited<ReturnType<typeof fillEbayAspects>> = null
  let error: string | null = null
  try {
    fill = await fillEbayAspects({ ...offer, ebayCategory: category }, offer.aiCostUsd + cost)
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  if (fill) cost += fill.costUsd
  return {
    category,
    fill: fill && { categoryId: fill.categoryId, aspects: fill.aspects, filled: fill.filled },
    error,
    forRound: offer.drafts.length,
    costUsd: cost
  }
}

/**
 * eBay's item specifics of the offer's category filled in by the AI (Id 5); null without a
 * category. Throws when eBay or the AI fail or the cost cap (Id 23) is reached.
 */
async function fillEbayAspects(
  offer: Offer,
  spentUsd: number
): Promise<{
  categoryId: string
  aspects: CategoryAspect[]
  filled: Offer['aspects']
  costUsd: number
} | null> {
  const category = offer.ebayCategory
  if (!category) return null
  const aspects = await aspectsForCategory(category.id)
  if (!hasAskedAspects(aspects)) return { categoryId: category.id, aspects, filled: [], costUsd: 0 }
  if (spentUsd >= AI_COST_CAP_USD) {
    throw new Error(
      `Kostenlimit erreicht: ${formatUsd(spentUsd)} von ${formatUsd(AI_COST_CAP_USD)} für diesen Artikel.`
    )
  }
  const model = (await loadConfig()).models.details
  const { filled, usage } = await fillAspectsWithAi(offer, aspects, model)
  return { categoryId: category.id, aspects, filled, costUsd: costUsd(usage, model) }
}

/**
 * Best eBay category for the draft (Id 5): eBay's suggestions for the title, the AI's search
 * terms and the AI's path leaf are merged, then the AI picks among them. eBay's own ranking
 * alone is weak for niche items.
 */
async function proposeCategory(
  offer: Offer
): Promise<{ category: EbayCategory | null; costUsd: number }> {
  try {
    const queries = [
      ...new Set(
        [
          offer.title,
          ...(offer.drafts.at(-1)?.draft.categorySearchTerms ?? []),
          leafName(offer.categoryPath)
        ].filter(Boolean)
      )
    ]
    const lists = await Promise.all(queries.map((q) => suggestCategories(q).catch(() => [])))
    const candidates = mergeCategories(...lists).slice(0, 20)
    if (candidates.length === 0) return { category: offer.ebayCategory, costUsd: 0 }
    if (candidates.length === 1) return { category: candidates[0], costUsd: 0 }
    const model = (await loadConfig()).models.details
    const { category, usage } = await chooseCategory(offer, candidates, model)
    return { category: category ?? candidates[0], costUsd: costUsd(usage, model) }
  } catch (error) {
    console.error('category proposal failed', error)
    return { category: offer.ebayCategory, costUsd: 0 }
  }
}

export function shutdownIpc(): void {
  stopWatching?.()
  stopPhoneUpload()
  closeResearch()
}
