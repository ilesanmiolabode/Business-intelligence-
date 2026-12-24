import { expect, test } from '@playwright/test'
import { collectErrors } from './helpers'

/**
 * Smoke test: the app boots, the public welcome page renders, and a signed-out
 * visitor cannot reach a signed-in page.
 */
test.describe('public welcome page', () => {
  test('renders the promise, both buttons and the trust note', async ({ page }) => {
    const errors = collectErrors(page)
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: /sign in/i }).first()).toBeVisible()
    await expect(
      page.getByRole('button', { name: /see a sample case/i })
    ).toBeVisible()

    // Three sample cases, each labelled Sample.
    await expect(page.getByTestId('sample-badge').first()).toBeVisible()
    await expect(page.getByText(/three sample cases/i)).toBeVisible()

    // Trust note.
    await expect(page.getByText(/stays inside your company/i)).toBeVisible()

    // Footer placeholders are clearly marked.
    await expect(page.getByText(/not published yet/i).first()).toBeVisible()

    expect(errors, `console errors: ${errors.join(' | ')}`).toEqual([])
  })

  test('does not open straight onto a login screen', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    // The welcome page is public: no password field here.
    await expect(page.locator('input[type="password"]')).toHaveCount(0)
  })

  test('a signed-out visitor is sent to sign in', async ({ page }) => {
    await page.goto('/home')
    await expect(page).toHaveURL(/\/sign-in/)
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()
  })

  test('a signed-out visitor cannot open a case workspace', async ({ page }) => {
    await page.goto('/cases/case-1')
    await expect(page).toHaveURL(/\/sign-in/)
  })

  test('a sample case opens read-only with no account', async ({ page }) => {
    await page.goto('/sample/case-1')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // Read only: no upload control, no approve button.
    await expect(page.getByRole('button', { name: /upload/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^approve$/i })).toHaveCount(0)
    await expect(page.getByText(/read only/i).first()).toBeVisible()
  })

  test('sign-in validates and shows clear errors', async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.getByRole('alert').first()).toBeVisible()
    await expect(page.locator('#email-error')).toBeVisible()
    await expect(page.locator('#email-error')).toHaveText(/enter your email address/i)
  })

  test('sign-up creates a company and an Admin role', async ({ page }) => {
    await page.goto('/sign-up')
    await page.getByLabel(/full name/i).fill('Test Person')
    await page.getByLabel(/^email address$/i).fill('test@example.com')
    await page.getByLabel(/company name/i).fill('Test Company Ltd')
    await page.getByLabel(/^password$/i).fill('Str0ng-Passw0rd!')
    await page.getByLabel(/type the password again/i).fill('Str0ng-Passw0rd!')
    await page.getByRole('button', { name: /create account/i }).click()
    await expect(page.getByText(/your company, your profile and your admin role are ready/i)).toBeVisible()
  })

  test('sign-up rejects a weak password', async ({ page }) => {
    await page.goto('/sign-up')
    await page.getByLabel(/full name/i).fill('Test Person')
    await page.getByLabel(/^email address$/i).fill('test@example.com')
    await page.getByLabel(/company name/i).fill('Test Company Ltd')
    await page.getByLabel(/^password$/i).fill('short')
    await page.getByLabel(/type the password again/i).fill('short')
    await page.getByRole('button', { name: /create account/i }).click()
    await expect(page.getByText(/at least 12 characters/i).first()).toBeVisible()
  })
})
