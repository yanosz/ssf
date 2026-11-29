/**
 * Electron's default user agent without the tokens that give away an embedded browser (the
 * app's own name and "Electron/x"), i.e. what the same Chrome version would send. Used for the
 * eBay login window: sign-in pages tend to distrust embedded browsers.
 */
export function plainChromeUserAgent(userAgent: string): string {
  return userAgent.replace(/(\(KHTML, like Gecko\)) .*?(Chrome\/\S+) .*?(Safari\/\S+)$/, '$1 $2 $3')
}
