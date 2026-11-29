import { describe, expect, it } from 'vitest'
import { codeFromRedirect, pastedRedirectProblem } from './authCode'

const accepted =
  'https://signin.ebay.de/ws/eBayISAPI.dll?ThirdPartyAuthSucessFailure&isAuthSuccessful=true&code=v%5E1.1%23i%5E1%23f%5E0%23r%5E1%23p%5E3%23I%5E3%23t%5EUl41Xzg6QjJD%2Bx%3D%3D&expires_in=299'

describe('codeFromRedirect', () => {
  it('reads and decodes the code from the address eBay redirects to', () => {
    expect(codeFromRedirect(accepted)).toBe('v^1.1#i^1#f^0#r^1#p^3#I^3#t^Ul41Xzg6QjJD+x==')
    expect(codeFromRedirect(`  ${accepted}\n`)).toBe('v^1.1#i^1#f^0#r^1#p^3#I^3#t^Ul41Xzg6QjJD+x==')
  })
  it('accepts the bare code', () => {
    expect(codeFromRedirect('v^1.1#i^1#f^0#abc')).toBe('v^1.1#i^1#f^0#abc')
  })
  it('finds nothing in other addresses and text', () => {
    expect(
      codeFromRedirect('https://signin.ebay.de/signin?ru=https%3A%2F%2Fx%3Fcode%3D1')
    ).toBeNull()
    expect(codeFromRedirect('https://www.ebay.de/')).toBeNull()
    expect(codeFromRedirect('')).toBeNull()
  })
  it('keeps a code that is not valid percent-encoding as it is', () => {
    expect(codeFromRedirect('https://x/?code=ab%ZZ')).toBe('ab%ZZ')
  })
})

describe('pastedRedirectProblem', () => {
  it('tells a declined consent from a wrong address', () => {
    const declined = accepted.replace('isAuthSuccessful=true', 'isAuthSuccessful=false')
    expect(pastedRedirectProblem(declined)).toMatch(/nicht erteilt/)
    expect(pastedRedirectProblem('https://www.ebay.de/')).toMatch(/kein Code/)
  })
})
