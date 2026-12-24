import { expect, test, type Page } from '@playwright/test'
import { signInAs } from './helpers'

/**
 * Invitations (MVP acceptance test 4).
 *
 * An admin invites a person; the link works once, a second use is refused,
 * and an unused link expires after seven days.
 */

/** Invite a person from the people page and return the one-time token. */
async function inviteAndGetToken(page: Page, email: string): Promise<string> {
  await page.goto('/admin/team')
  await page.getByLabel(/^email address$/i).fill(email)
  await page.getByRole('button', { name: /send invitation/i }).click()
  await expect(page.getByText(/invitation sent/i)).toBeVisible()
  return page.evaluate(() => {
    const raw = window.localStorage.getItem('decision-layer-session')
    const parsed = raw ? JSON.parse(raw) : null
    const invitations = parsed?.state?.invitations ?? []
    return invitations[0]?.token as string
  })
}

test('an invitation works once, then a second use is refused', async ({ page }) => {
  await signInAs(page, 'p-ada') // an admin can invite
  const token = await inviteAndGetToken(page, 'new.person@sample.example')

  // First use accepts and signs the person in.
  await page.goto(`/invite/${token}`)
  await page.getByRole('button', { name: /accept invitation/i }).click()
  await expect(page).toHaveURL(/\/home/, { timeout: 6000 })

  // Second use is refused.
  await page.goto(`/invite/${token}`)
  await page.getByRole('button', { name: /accept invitation/i }).click()
  await expect(page.getByRole('alert').filter({ hasText: /already been used/i })).toBeVisible()
})

test('an expired invitation is refused', async ({ page }) => {
  await signInAs(page, 'p-ada')
  const token = await inviteAndGetToken(page, 'expired.person@sample.example')

  // Age the invitation past its seven-day window.
  await page.evaluate((t) => {
    const key = 'decision-layer-session'
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? '{}')
    parsed.state.invitations = (parsed.state.invitations ?? []).map((i: { token: string }) =>
      i.token === t ? { ...i, expiresAt: new Date(Date.now() - 1000).toISOString() } : i
    )
    window.localStorage.setItem(key, JSON.stringify(parsed))
  }, token)

  await page.goto(`/invite/${token}`)
  await page.getByRole('button', { name: /accept invitation/i }).click()
  await expect(page.getByRole('alert').filter({ hasText: /expired/i })).toBeVisible()
})
