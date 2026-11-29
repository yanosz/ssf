/**
 * The authorization code in the address eBay redirects to after the consent (Id 10), e.g.
 * https://signin.ebay.de/ws/eBayISAPI.dll?ThirdPartyAuthSucessFailure&isAuthSuccessful=true&code=v%5E1.1%23...&expires_in=299
 * Also accepts the bare code. null when there is none.
 */
export function codeFromRedirect(text: string): string | null {
  const trimmed = text.trim()
  const found = /[?&]code=([^&\s]+)/.exec(trimmed)
  if (found) {
    try {
      return decodeURIComponent(found[1])
    } catch {
      return found[1]
    }
  }
  // eBay's codes start like "v^1.1#i^1#..."
  return /^v\^1\.\d#\S+$/.test(trimmed) ? trimmed : null
}

/** Why a pasted address cannot be used, in plain German (Id 25). */
export function pastedRedirectProblem(text: string): string {
  if (/isAuthSuccessful=false/i.test(text)) {
    return 'eBay meldet, dass die Zustimmung nicht erteilt wurde. Bitte im Browser noch einmal anmelden und zustimmen.'
  }
  return 'In der Adresse steht kein Code. Bitte die Adresse der eBay-Seite kopieren, die nach dem Zustimmen erscheint; sie enthält „code=“.'
}
