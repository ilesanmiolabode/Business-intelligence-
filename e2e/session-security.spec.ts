import { expect, test } from '@playwright/test'
import { signInAs } from './helpers'

/**
 * Session and sign-in security (MVP acceptance tests 3, 17 and 18).
 *
 *   3  Five wrong passwords lock the account and the tries are logged.
 *   17 An export is logged in the audit trail.
 *   18 A session ends after inactivity, with a clear message.
 */

test('five wrong passwords lock the account', async ({ page }) => {
  await page.goto('/sign-in')
  await page.getByLabel(/^email address$/i).fill('ada@sample.example')
  await page.getByLabel(/^password$/i).fill('wrong-password')
  const submit = page.getByRole('button', { name: /^sign in$/i })

  // Each try counts down, then the account locks.
  for (const expected of ['4 tries left', '3 tries left', '2 tries left', '1 try left', 'locked']) {
    await submit.click()
    await expect(page.getByRole('alert').filter({ hasText: new RegExp(expected, 'i') })).toBeVisible()
  }
})

test('a locked account refuses even the correct password', async ({ page }) => {
  await page.goto('/sign-in')
  await page.getByLabel(/^email address$/i).fill('ada@sample.example')
  const submit = page.getByRole('button', { name: /^sign in$/i })

  // Lock it out with five wrong tries.
  await page.getByLabel(/^password$/i).fill('wrong-password')
  for (let i = 0; i < 5; i++) await submit.click()
  await expect(page.getByRole('alert').filter({ hasText: /locked/i })).toBeVisible()

  // Now the right password is still refused while the lock stands.
  await page.getByLabel(/^password$/i).fill('sample-password')
  await submit.click()
  await expect(page.getByRole('alert').filter({ hasText: /locked/i })).toBeVisible()
})

test('a session ends after inactivity with a clear message', async ({ page }) => {
  // Shorten the idle wait so the test does not sit for half an hour.
  await page.addInitScript(() => {
    ;(window as unknown as { __DL_IDLE_TIMEOUT_MS: number }).__DL_IDLE_TIMEOUT_MS = 1200
  })
  await signInAs(page, 'p-ada')

  // With no activity, the session ends on its own and returns to sign-in.
  await expect(page).toHaveURL(/\/sign-in/, { timeout: 6000 })
  await expect(page.getByText(/without activity/i)).toBeVisible()
})

test('exporting a report is logged in the audit trail', async ({ page }) => {
  await signInAs(page, 'p-ada') // an admin can read the audit trail
  await page.goto('/cases/case-1')
  await page.getByRole('tab', { name: /report/i }).click()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /export as csv/i }).click()
  await download

  await page.goto('/admin/audit')
  await expect(page.getByText(/exported the case report/i).first()).toBeVisible()
})
