import { describe, expect, it } from 'vitest'
import { missingKeys, requiredKeys } from './secrets'
import type { SecretsStatus } from './types'

const status = (set: string[]): SecretsStatus =>
  Object.fromEntries(
    [
      'ANTHROPIC_API_KEY',
      'EBAY_ENV',
      'EBAY_SANDBOX_CLIENT_ID',
      'EBAY_SANDBOX_CLIENT_SECRET',
      'EBAY_SANDBOX_RUNAME',
      'EBAY_PROD_CLIENT_ID',
      'EBAY_PROD_CLIENT_SECRET',
      'EBAY_PROD_RUNAME'
    ].map((key) => [key, set.includes(key) ? 'stored' : 'missing'])
  ) as SecretsStatus

describe('missingKeys', () => {
  it('asks for Anthropic and the keyset of the active environment only', () => {
    expect(missingKeys(status([]), 'production')).toEqual([
      'ANTHROPIC_API_KEY',
      'EBAY_PROD_CLIENT_ID',
      'EBAY_PROD_CLIENT_SECRET',
      'EBAY_PROD_RUNAME'
    ])
    expect(missingKeys(status(['ANTHROPIC_API_KEY']), 'sandbox')).toEqual([
      'EBAY_SANDBOX_CLIENT_ID',
      'EBAY_SANDBOX_CLIENT_SECRET',
      'EBAY_SANDBOX_RUNAME'
    ])
  })
  it('is empty when everything required is set', () => {
    expect(missingKeys(status(requiredKeys('sandbox')), 'sandbox')).toEqual([])
  })
})
