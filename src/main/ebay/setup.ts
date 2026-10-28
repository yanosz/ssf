import type { AppConfig, EbaySetup } from '@shared/types'
import { loadConfig, saveConfig } from '../config'
import { userAccessToken } from './auth'
import { tradingEnv } from './trading'

const HOSTS = { sandbox: 'https://api.sandbox.ebay.com', production: 'https://api.ebay.com' }
const POLICY_NAMES = { payment: 'SSF Zahlung', return: 'SSF keine Rücknahme' }

async function accountCall<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${HOSTS[tradingEnv()]}/sell/account/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await userAccessToken()}`,
      'Content-Type': 'application/json',
      'Content-Language': 'de-DE'
    },
    body: body ? JSON.stringify(body) : undefined
  })
  const text = await response.text()
  const data = text
    ? (JSON.parse(text) as T & { errors?: { longMessage?: string; message?: string }[] })
    : ({} as T)
  if (!response.ok) {
    const e = (data as { errors?: { longMessage?: string; message?: string }[] }).errors?.[0]
    throw new Error(`eBay: ${e?.longMessage ?? e?.message ?? `HTTP ${response.status}`}`)
  }
  return data
}

/**
 * One-time eBay account setup (Id 10): opt in to business policies, create the payment and
 * the no-returns policy once (found again by name), remember their ids in the config.
 * Idempotent: safe to run again.
 */
export async function ensureSetup(): Promise<AppConfig> {
  const config = await loadConfig()
  if (config.ebaySetup && config.ebaySetup.env === tradingEnv()) return config

  await accountCall('POST', '/program/opt_in', { programType: 'SELLING_POLICY_MANAGEMENT' }).catch(
    () => undefined
  )
  const payments = await accountCall<{
    paymentPolicies?: { name: string; paymentPolicyId: string }[]
  }>('GET', '/payment_policy?marketplace_id=EBAY_DE')
  let paymentPolicyId = payments.paymentPolicies?.find(
    (p) => p.name === POLICY_NAMES.payment
  )?.paymentPolicyId
  if (!paymentPolicyId) {
    const created = await accountCall<{ paymentPolicyId: string }>('POST', '/payment_policy', {
      name: POLICY_NAMES.payment,
      marketplaceId: 'EBAY_DE',
      categoryTypes: [{ name: 'ALL_EXCLUDING_MOTORS_VEHICLES' }]
    })
    paymentPolicyId = created.paymentPolicyId
  }
  const returns = await accountCall<{
    returnPolicies?: { name: string; returnPolicyId: string }[]
  }>('GET', '/return_policy?marketplace_id=EBAY_DE')
  let returnPolicyId = returns.returnPolicies?.find(
    (p) => p.name === POLICY_NAMES.return
  )?.returnPolicyId
  if (!returnPolicyId) {
    const created = await accountCall<{ returnPolicyId: string }>('POST', '/return_policy', {
      name: POLICY_NAMES.return,
      marketplaceId: 'EBAY_DE',
      categoryTypes: [{ name: 'ALL_EXCLUDING_MOTORS_VEHICLES' }],
      returnsAccepted: false
    })
    returnPolicyId = created.returnPolicyId
  }
  const ebaySetup: EbaySetup = { env: tradingEnv(), paymentPolicyId, returnPolicyId }
  const next = { ...config, ebaySetup }
  await saveConfig(next)
  return next
}
