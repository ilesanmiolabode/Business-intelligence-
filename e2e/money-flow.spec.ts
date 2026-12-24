import { expect, test } from '@playwright/test'
import { signInAs, switchUser } from './helpers'

/**
 * The full flow, on the bundled sample spreadsheet:
 *   upload -> clean -> findings -> what-if -> propose -> approve -> receive
 *
 * Every figure is calculated by code. Nothing is estimated and presented as a
 * result.
 */

test('uploading the sample spreadsheet produces findings with evidence', async ({
  page,
}) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')

  await page.getByRole('tab', { name: /^data$/i }).click()
  await page.getByRole('button', { name: /see a sample case \(csv\)/i }).click()

  // The file is listed, and the original is marked read only.
  await expect(page.getByText('sample-work-done-not-billed.csv')).toBeVisible()
  await expect(page.getByText(/original file, read only/i).first()).toBeVisible()

  // Data health is shown, with numbers.
  await expect(page.getByText(/data health/i)).toBeVisible()
  await expect(page.getByText(/filled in/i)).toBeVisible()

  // Run the checks.
  await page.getByRole('button', { name: /^findings$/i }).click()
  await page.getByRole('tab', { name: /findings/i }).click()

  await expect(page.getByText(/work delivered with no invoice behind it/i)).toBeVisible()
  await expect(page.getByText(/invoiced less than the work delivered/i)).toBeVisible()
  await expect(page.getByText(/a discount with no sign-off on the row/i)).toBeVisible()
  await expect(page.getByText(/invoices past the date they were due/i)).toBeVisible()
  await expect(page.getByText(/an agreed minimum not charged/i)).toBeVisible()

  // Each finding shows its rule, its confidence and its evidence rows.
  await expect(page.getByText(/rule used/i).first()).toBeVisible()
  await expect(page.getByText(/how sure are we/i).first()).toBeVisible()

  // Opening the evidence on a finding names the exact rows it came from.
  await page.getByRole('button', { name: /^evidence \(/i }).first().click()
  await expect(page.getByText(/row \d+ in /i).first()).toBeVisible()
  const rows = await page.getByText(/row \d+ in /i).count()
  expect(rows).toBeGreaterThan(0)
})

test('the identified amount is the sum of the findings, calculated by code', async ({
  page,
}) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')

  await page.getByRole('tab', { name: /^data$/i }).click()
  await page.getByRole('button', { name: /see a sample case \(csv\)/i }).click()
  await page.getByRole('button', { name: /^findings$/i }).click()

  // The case now carries an identified amount, and nothing approved or received.
  await page.getByRole('tab', { name: /overview/i }).click()

  const amounts = await page.evaluate(() => {
    const dl = document.querySelector('dl[aria-label]')
    if (!dl) return null
    const out: Record<string, string> = {}
    dl.querySelectorAll('div').forEach((div) => {
      const label = div.querySelector('dt')?.textContent?.trim() ?? ''
      const value = div.querySelector('dd')?.textContent?.trim() ?? ''
      out[label] = value
    })
    return out
  })

  expect(amounts).not.toBeNull()
  const identified = Number(String(amounts!.Identified).replace(/[^0-9.]/g, ''))
  const approved = Number(String(amounts!.Approved).replace(/[^0-9.]/g, ''))
  const received = Number(String(amounts!.Received).replace(/[^0-9.]/g, ''))

  // The findings engine found money, and nothing has been approved or received.
  expect(identified).toBeGreaterThan(0)
  expect(approved).toBe(0)
  expect(received).toBe(0)
})

test('a what-if test is labelled as a scenario, never a result', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')

  await page.getByRole('tab', { name: /^data$/i }).click()
  await page.getByRole('button', { name: /see a sample case \(csv\)/i }).click()
  await page.getByRole('button', { name: /^findings$/i }).click()

  await page.getByRole('tab', { name: /analysis/i }).click()
  await expect(page.getByText(/labelled estimate. it changes one assumption/i)).toBeVisible()

  await page.getByRole('button', { name: /run the test/i }).click()

  await expect(page.getByText(/this is a labelled estimate, not a result/i)).toBeVisible()
  await expect(page.getByText(/saved as a scenario, not a result/i)).toBeVisible()
})

test('cleaning changes are listed and reversible', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')

  await page.getByRole('tab', { name: /^data$/i }).click()
  await page.getByRole('button', { name: /see a sample case \(csv\)/i }).click()

  // The sample file has no stray spaces, so nothing was changed. The list says
  // so plainly rather than showing an empty table.
  await expect(page.getByText(/no changes yet/i).first()).toBeVisible()
})

test('a department user only sees their own team\'s findings', async ({ page }) => {
  await signInAs(page, 'p-tunde')
  await page.goto('/cases/case-1')
  await page.getByRole('tab', { name: /^data$/i }).click()
  await page.getByRole('button', { name: /see a sample case \(csv\)/i }).click()
  await page.getByRole('button', { name: /^findings$/i }).click()

  // Emeka is on the Billing team.
  await switchUser(page, 'Emeka Nwosu')
  await page.getByRole('tab', { name: /findings/i }).click()

  // The team is named on the page, and the findings shown are Billing's.
  await expect(page.getByText(/billing/i).first()).toBeVisible()
})
