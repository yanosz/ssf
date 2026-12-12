import { app } from 'electron'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import { NO_AI_COST, storedCostByProvider } from '@shared/ai/cost'
import { FINN_DEFAULT_CONDITION } from '@shared/finn'
import type { FinnHandover, Offer, Platform } from '@shared/types'
import { writeFileAtomic } from './atomicWrite'

/** Offers live as one JSON file each in <userData>/offers. */
function offersDir(): string {
  return join(app.getPath('userData'), 'offers')
}

function offerFile(id: string): string {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`invalid offer id ${id}`)
  return join(offersDir(), `${id}.json`)
}

/** Defaults for every field; files written by older versions get missing fields from here. */
function emptyOffer(): Offer {
  const now = new Date().toISOString()
  return {
    id: randomUUID(),
    platform: 'ebay',
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    pictureIds: [],
    ebaySet: null,
    identification: '',
    title: '',
    bullets: [],
    description: '',
    categoryPath: '',
    aspects: [],
    dimensionsCm: null,
    weightKg: null,
    drafts: [],
    lastStep: 'pictures',
    ebayCategory: null,
    ebayCategoryPickedByMe: false,
    conditionId: null,
    comps: [],
    compsQuery: '',
    priceProposal: null,
    startPriceEur: null,
    buyNowPriceEur: null,
    format: 'auction',
    shipByDate: null,
    durationDays: 7,
    shippingCheapTierId: null,
    shippingInsuredTierId: null,
    shippingHermesTierId: null,
    ebay: { itemId: null, url: null, scheduledFor: null, liveSince: null, pictureUrls: [] },
    priceNok: null,
    priceProposalNok: null,
    finnHandover: 'pickup',
    finnPackageSize: null,
    finn: null,
    aiCostUsd: 0,
    aiCostByProvider: { ...NO_AI_COST },
    conditionText: ''
  }
}

async function readOffer(file: string): Promise<Offer> {
  const stored = JSON.parse(await fs.readFile(file, 'utf8')) as Partial<Offer>
  const offer = { ...emptyOffer(), ...stored }
  return {
    ...offer,
    aiCostByProvider: storedCostByProvider(stored.aiCostByProvider, offer.aiCostUsd)
  }
}

export async function listOffers(): Promise<Offer[]> {
  const dir = offersDir()
  await fs.mkdir(dir, { recursive: true })
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'))
  const offers = await Promise.all(files.map((f) => readOffer(join(dir, f))))
  return offers.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/**
 * Writes of an offer still in flight, per id. Saves of one offer run one after the other, and a
 * read waits for them, so an AI call started right after a change reads that change (Id 37).
 */
const writing = new Map<string, Promise<unknown>>()

function queueWrite<T>(id: string, write: () => Promise<T>): Promise<T> {
  const done = (writing.get(id) ?? Promise.resolve()).catch(() => undefined).then(write)
  writing.set(id, done)
  void done
    .catch(() => undefined)
    .then(() => {
      if (writing.get(id) === done) writing.delete(id)
    })
  return done
}

export async function getOffer(id: string): Promise<Offer> {
  await writing.get(id)?.catch(() => undefined)
  return readOffer(offerFile(id))
}

/**
 * A new offer for a place to sell, with what I chose last. A finn.no offer starts with FINN's
 * "Pent brukt" and my last way of handing over (Id 40).
 */
export async function createOffer(
  platform: Platform,
  durationDays: Offer['durationDays'] = 7,
  shipByDate: string | null = null,
  format: Offer['format'] = 'auction',
  finnHandover: FinnHandover = 'pickup'
): Promise<Offer> {
  const offer: Offer = { ...emptyOffer(), platform, durationDays, shipByDate, format }
  if (platform === 'finn') {
    offer.conditionId = FINN_DEFAULT_CONDITION
    offer.finnHandover = finnHandover
  }
  return saveOffer(offer)
}

export async function saveOffer(offer: Offer): Promise<Offer> {
  const file = offerFile(offer.id)
  return queueWrite(offer.id, async () => {
    const saved = { ...offer, updatedAt: new Date().toISOString() }
    await writeFileAtomic(file, JSON.stringify(saved, null, 2))
    return saved
  })
}

/**
 * Changes the offer as it is saved right now, in the queue of its saves: what eBay said about a
 * listing (Id 9) never undoes a change saved meanwhile.
 */
export async function updateOffer(id: string, change: (offer: Offer) => Offer): Promise<Offer> {
  const file = offerFile(id)
  return queueWrite(id, async () => {
    const saved = { ...change(await readOffer(file)), updatedAt: new Date().toISOString() }
    await writeFileAtomic(file, JSON.stringify(saved, null, 2))
    return saved
  })
}

export async function deleteOffer(id: string): Promise<void> {
  const file = offerFile(id)
  return queueWrite(id, () => fs.rm(file, { force: true }))
}
