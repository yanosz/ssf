import { describe, expect, it } from 'vitest'
import { REDACTED, answerAction, bridgeName, redactBody, redactHeaders } from './debugBridge'

describe('answerAction', () => {
  it('uses an answer of the right shape', () => {
    expect(answerAction({ output: { title: 'x' } }, 'ai')).toEqual({ do: 'use' })
    expect(answerAction({ status: 200, body: '<x/>' }, 'ebay')).toEqual({
      do: 'use'
    })
  })

  it('ignores notes next to the answer', () => {
    expect(answerAction({ output: {}, notes: 'Schema unklar' }, 'ai')).toEqual({ do: 'use' })
    expect(answerAction({ status: 404, notes: ['Aufruf doppelt'] }, 'ebay')).toEqual({
      do: 'use'
    })
    expect(answerAction({ error: 'kaputt', notes: 'x' }, 'ai').do).toBe('fail')
  })

  it('fails with the error text', () => {
    expect(answerAction({ error: 'kaputt' }, 'ai')).toEqual({
      do: 'fail',
      message: 'kaputt'
    })
  })

  it('fails on answers it cannot read', () => {
    expect(answerAction([], 'ai').do).toBe('fail')
    expect(answerAction({ status: '200' }, 'ebay').do).toBe('fail')
    expect(answerAction({ title: 'x' }, 'ai').do).toBe('fail')
  })
})

describe('redaction', () => {
  it('blanks token headers', () => {
    expect(
      redactHeaders({
        Authorization: 'Basic abc',
        'X-EBAY-API-IAF-TOKEN': 'v^1.1',
        'X-EBAY-API-CALL-NAME': 'GetItem'
      })
    ).toEqual({
      Authorization: REDACTED,
      'X-EBAY-API-IAF-TOKEN': REDACTED,
      'X-EBAY-API-CALL-NAME': 'GetItem'
    })
  })

  it('blanks tokens in form bodies', () => {
    expect(redactBody('grant_type=refresh_token&refresh_token=v%5E1.1abc&scope=x')).toBe(
      `grant_type=refresh_token&refresh_token=${REDACTED}&scope=x`
    )
    expect(redactBody('grant_type=authorization_code&code=v%5E1&redirect_uri=Jan')).toBe(
      `grant_type=authorization_code&code=${REDACTED}&redirect_uri=Jan`
    )
  })

  it('blanks tokens in JSON and XML bodies', () => {
    expect(
      redactBody('{"access_token": "v^1.1#i", "expires_in": 7200, "refresh_token":"v^1.1#r"}')
    ).toBe(`{"access_token": "${REDACTED}", "expires_in": 7200, "refresh_token":"${REDACTED}"}`)
    expect(redactBody('{"errors":[{"code":1001}]}')).toBe('{"errors":[{"code":1001}]}')
    expect(redactBody('<eBayAuthToken>abc</eBayAuthToken>')).toBe(
      `<eBayAuthToken>${REDACTED}</eBayAuthToken>`
    )
  })
})

describe('bridgeName', () => {
  it('names files so they sort', () => {
    expect(bridgeName(7, 'ebay', '/buy/browse/v1/item_summary/search')).toBe(
      '0007-ebay-buy-browse-v1-item_summary-search'
    )
    expect(bridgeName(12, 'ai', 'draft')).toBe('0012-ai-draft')
  })
})
