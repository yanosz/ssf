import type { Picture } from '@shared/types'

/**
 * finn.no (Id 40): FINN's own form "Ny annonse" in a window with my login, filled by the app;
 * I publish it myself. Not built yet: these are the signatures the IPC handlers call, the same
 * as their Kleinanzeigen counterparts (src/main/kleinanzeigen.ts). How the form is filled:
 * docs/spikes/finn-form.md.
 */

const NOT_BUILT = 'Vinduet for finn.no er ikke bygget ennå.'

/** Whether the stored session is logged in at finn.no. */
export async function finnLoggedIn(): Promise<boolean> {
  return false
}

/** A window to log in (code by e-mail and BankID); resolves with whether I got that far. */
export async function finnLogin(): Promise<boolean> {
  throw new Error(NOT_BUILT)
}

/** Forgets the finn.no session. */
export async function finnLogout(): Promise<void> {
  // nothing kept yet
}

/**
 * Opens FINN's form for an offer and fills it: the offer's draft on FINN if it has a FINN-kode,
 * else a new draft whose FINN-kode the offer keeps. Resolves when the window is open.
 */
export async function openFinn(offerId: string, pictures: Map<string, Picture>): Promise<void> {
  void offerId
  void pictures
  throw new Error(NOT_BUILT)
}
