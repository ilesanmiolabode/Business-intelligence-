import { expect, test } from '@playwright/test'
import { signInAs, switchUser } from './helpers'

/**
 * Separation of duties.
 *
 * Three hard rules, enforced in the store and again in the database:
 *   1. the person who proposes an action cannot approve it;
 *   2. the person who approves cannot mark money as received;
 *   3. nobody approves their own work.
 */

async function openActions(page: import('@playwright/test').Page) {
  await page.getByRole('tab', { name: /actions/i }).click()
  await expect(page.getByRole('button', { name: /propose an action/i })).toBeVisible()
}

async function switchTo(page: import('@playwright/test').Page, name: string) {
  await switchUser(page, name)
}

test('the proposer cannot approve their own action', async ({ page }) => {
  // Tunde is the analyst who owns case-1.
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')
  await openActions(page)

  await page.getByLabel(/what to do/i).fill('Invoice the unbilled delivery work')
  await page.getByLabel(/amount at stake/i).fill('1200000')
  await page.getByRole('button', { name: /propose an action/i }).click()

  // The action is there, waiting for someone else to approve it.
  await expect(page.getByText('Invoice the unbilled delivery work')).toBeVisible()
  await expect(page.getByText('Proposed', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/must be approved by/i).first()).toBeVisible()

  // Tunde proposed it, so no approve button is offered to him.
  await expect(page.getByRole('button', { name: /^approve$/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^reject$/i })).toHaveCount(0)
})

test('the approver cannot mark the money received', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')
  await openActions(page)

  await page.getByLabel(/what to do/i).fill('Bill the delivered survey work')
  await page.getByLabel(/amount at stake/i).fill('6200000')
  await page.getByRole('button', { name: /propose an action/i }).click()
  await expect(page.getByText('Bill the delivered survey work')).toBeVisible()

  // Ngozi is the executive with approve access on this case.
  await switchTo(page, 'Ngozi Eze')
  await expect(page.getByRole('button', { name: /^approve$/i })).toBeVisible()
  await page.getByRole('button', { name: /^approve$/i }).click()
  await expect(page.getByText(/approved/i).first()).toBeVisible()

  // Ngozi approved it, so she cannot also confirm the money arrived.
  await expect(page.getByRole('button', { name: /mark money received/i })).toHaveCount(0)
})

test('a third person confirms the money received, with evidence', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')
  await openActions(page)

  await page.getByLabel(/what to do/i).fill('Bill the delivered network work')
  await page.getByLabel(/amount at stake/i).fill('18400000')
  await page.getByRole('button', { name: /propose an action/i }).click()

  await switchTo(page, 'Ngozi Eze')
  await page.getByRole('button', { name: /^approve$/i }).click()

  // Emeka is the billing lead: he can confirm money, but he did not approve it.
  await switchTo(page, 'Emeka Nwosu')
  const markReceived = page.getByRole('button', { name: /mark money received/i })
  await expect(markReceived).toBeVisible()
  await markReceived.click()

  // Evidence is required before money is counted.
  await page.getByRole('button', { name: /^mark money received$/i }).last().click()
  await expect(page.getByText(/add evidence before marking money received/i)).toBeVisible()

  await page.getByLabel(/evidence the money landed/i).fill('Bank statement line, 24 Dec 2026')
  await page.getByLabel(/amount received/i).fill('18400000')
  await page.getByRole('button', { name: /^mark money received$/i }).last().click()

  // The received amount now counts, and the case moved to Money received.
  await expect(page.getByText(/money received/i).first()).toBeVisible()
})

test('the Decision Ledger records every decision and verifies', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')
  await openActions(page)

  await page.getByLabel(/what to do/i).fill('Bill the spare parts fitting')
  await page.getByLabel(/amount at stake/i).fill('9100000')
  await page.getByRole('button', { name: /propose an action/i }).click()

  await switchTo(page, 'Ngozi Eze')
  await page.getByRole('button', { name: /^approve$/i }).click()

  await switchTo(page, 'Emeka Nwosu')
  await page.getByRole('button', { name: /mark money received/i }).click()
  await page.getByLabel(/evidence the money landed/i).fill('Remittance advice 8842')
  await page.getByLabel(/amount received/i).fill('9100000')
  await page.getByRole('button', { name: /^mark money received$/i }).last().click()

  // The ledger has three entries, in order, and the chain verifies.
  await page.getByRole('tab', { name: /decision ledger/i }).click()
  await expect(page.getByText(/^entry 1:/i)).toBeVisible()
  await expect(page.getByText(/^entry 2:/i)).toBeVisible()
  await expect(page.getByText(/^entry 3:/i)).toBeVisible()

  await page.getByRole('button', { name: /check the record/i }).click()
  await expect(page.getByText(/all 3 entries match, in order/i)).toBeVisible()

  // Each entry carries a fingerprint and links to the one before it.
  await expect(page.getByText(/record fingerprint/i).first()).toBeVisible()
  await expect(page.getByText(/linked to the record before it/i).first()).toBeVisible()
})

test('a rejection keeps its reason in the ledger', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')
  await openActions(page)

  await page.getByLabel(/what to do/i).fill('Apply the annual price rise')
  await page.getByLabel(/amount at stake/i).fill('2400000')
  await page.getByRole('button', { name: /propose an action/i }).click()

  await switchTo(page, 'Ngozi Eze')
  await page.getByRole('button', { name: /^reject$/i }).click()
  await page.getByLabel(/why are you rejecting it/i).fill('The delivery note is missing.')
  await page.getByRole('button', { name: /^reject$/i }).last().click()

  await expect(page.getByText(/the delivery note is missing/i).first()).toBeVisible()

  await page.getByRole('tab', { name: /decision ledger/i }).click()
  await expect(page.getByText(/rejected: apply the annual price rise/i)).toBeVisible()
  await expect(page.getByText(/the delivery note is missing/i).first()).toBeVisible()
})
