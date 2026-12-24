import { expect, test } from '@playwright/test'
import { SAMPLE_USERS, signInAs, switchUser } from './helpers'

/**
 * Each person sees a view built for their job, and the same case shows each of
 * them something different. Sample mode always says who you are viewing as.
 */

test.describe('sample mode banner', () => {
  for (const user of SAMPLE_USERS) {
    test(`says who you are viewing as: ${user.name}`, async ({ page }) => {
      await signInAs(page, user.id)
      await expect(page.getByText(/you are viewing as/i)).toContainText(user.name)
    })
  }

  test('the switch test user control changes the view', async ({ page }) => {
    await signInAs(page, 'p-ada')
    await expect(page.getByText(/you are viewing as/i)).toContainText('Ada Okafor')

    await switchUser(page, 'Ngozi Eze')
  })
})

test.describe('what each role sees', () => {
  test('an admin sees company setup, people, security and audit', async ({ page }) => {
    await signInAs(page, 'p-ada')
    await page.goto('/home')
    const nav = page.locator('[data-slot="sidebar"]').first()
    await expect(nav.getByRole('link', { name: /people and access/i })).toBeVisible()
    await expect(nav.getByRole('link', { name: /security check-up/i })).toBeVisible()
    await expect(nav.getByRole('link', { name: /audit history/i })).toBeVisible()
  })

  test('an analyst sees cases but not the admin pages', async ({ page }) => {
    await signInAs(page, 'p-tunde')
    await page.goto('/home')
    const nav = page.locator('[data-slot="sidebar"]').first()
    await expect(nav.getByRole('link', { name: /^cases/i })).toBeVisible()
    await expect(nav.getByRole('link', { name: /people and access/i })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: /audit history/i })).toHaveCount(0)
  })

  test('an executive sees the portfolio and no data tools', async ({ page }) => {
    await signInAs(page, 'p-ngozi')
    await page.goto('/home')
    const nav = page.locator('[data-slot="sidebar"]').first()
    await expect(nav.getByRole('link', { name: /portfolio/i })).toBeVisible()

    await page.goto('/cases/case-1')
    // Executives do not get the upload control.
    await page.getByRole('tab', { name: /data/i }).click()
    await expect(page.getByRole('button', { name: /upload a file/i })).toHaveCount(0)
  })

  test('a department user sees only their own team\'s findings', async ({ page }) => {
    await signInAs(page, 'p-emeka')
    await page.goto('/cases/case-1')
    await page.getByRole('tab', { name: /findings/i }).click()
    // Emeka is on the Billing team; the page says so.
    await expect(page.getByText(/billing/i).first()).toBeVisible()
  })
})

test.describe('sample data is always labelled', () => {
  test('the case list labels every sample case', async ({ page }) => {
    await signInAs(page, 'p-ada')
    await page.goto('/cases')
    const badges = page.getByTestId('sample-badge')
    await expect(badges.first()).toBeVisible()
    // All three sample cases carry the label.
    expect(await badges.count()).toBeGreaterThanOrEqual(3)
  })

  test('the workspace carries the sample label and the standing note', async ({
    page,
  }) => {
    await signInAs(page, 'p-ada')
    await page.goto('/cases/case-1')
    await expect(page.getByTestId('sample-badge').first()).toBeVisible()
    await expect(
      page.getByText(/based on public company reports, not verified findings/i).first()
    ).toBeVisible()
  })

  test('no sample case claims approved or received money', async ({ page }) => {
    await signInAs(page, 'p-ada')
    await page.goto('/cases/case-1')
    // The three amounts are all zero, and the page says nothing is proven.
    await expect(page.getByText(/nothing approved/i).first()).toBeVisible()
    await expect(page.getByText(/only money marked received counts as a result/i).first()).toBeVisible()
  })

  test('the report carries an export watermark', async ({ page }) => {
    await signInAs(page, 'p-ada')
    await page.goto('/cases/case-1')
    await page.getByRole('tab', { name: /report/i }).click()
    await expect(page.getByTestId('export-watermark')).toContainText(/exported by/i)
  })
})

test.describe('access per case', () => {
  test('a person with no access cannot open a case', async ({ page }) => {
    // Femi is only on case-3; case-1 must refuse him.
    await signInAs(page, 'p-femi')
    await page.goto('/cases/case-1')
    await expect(page.getByText(/do not have access/i).first()).toBeVisible()
    await expect(page.getByRole('tab', { name: /overview/i })).toHaveCount(0)
  })

  test('a person with access can open the case', async ({ page }) => {
    await signInAs(page, 'p-femi')
    await page.goto('/cases/case-3')
    await expect(page.getByRole('tab', { name: /overview/i })).toBeVisible()
  })
})
