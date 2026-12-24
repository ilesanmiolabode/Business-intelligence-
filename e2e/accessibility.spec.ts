import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { THEMES, signInAs } from './helpers'

/**
 * Accessibility checks with axe-core (WCAG 2.2 AA).
 *
 * Every page is checked in light, dark and high contrast, because the three
 * themes read the same tokens but must each pass on their own.
 */

/** Public pages, reachable without a session. */
const PUBLIC_PAGES = [
  { path: '/', name: 'welcome' },
  { path: '/sign-in', name: 'sign-in' },
  { path: '/sign-up', name: 'sign-up' },
  { path: '/forgot-password', name: 'forgot-password' },
  { path: '/otp', name: 'second step' },
  { path: '/sample/case-1', name: 'sample case' },
]

/** Signed-in pages. */
const AUTH_PAGES = [
  { path: '/home', name: 'home' },
  { path: '/cases', name: 'case list' },
  { path: '/cases/case-1', name: 'case workspace' },
  { path: '/portfolio', name: 'portfolio' },
  { path: '/help', name: 'help' },
  { path: '/settings', name: 'settings' },
  { path: '/admin/team', name: 'people and access' },
  { path: '/admin/security', name: 'security check-up' },
  { path: '/admin/audit', name: 'audit history' },
]

async function runAxe(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()

  const serious = results.violations.filter((v) =>
    ['critical', 'serious'].includes(v.impact ?? '')
  )

  expect(
    serious,
    `${label}: ${serious
      .map((v) => `${v.id} (${v.impact}) — ${v.nodes.length} node(s): ${v.help}`)
      .join('\n')}`
  ).toEqual([])
}

test.describe('public pages', () => {
  for (const theme of THEMES) {
    for (const p of PUBLIC_PAGES) {
      test(`${p.name} — ${theme}`, async ({ page }) => {
        await page.addInitScript((t) => {
          document.cookie = `dl-theme=${t};path=/;max-age=31536000`
        }, theme)
        await page.goto(p.path)
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
        await runAxe(page, `${p.name} (${theme})`)
      })
    }
  }
})

test.describe('signed-in pages', () => {
  for (const theme of THEMES) {
    for (const p of AUTH_PAGES) {
      test(`${p.name} — ${theme}`, async ({ page }) => {
        await signInAs(page, 'p-ada')
        await page.addInitScript((t) => {
          document.cookie = `dl-theme=${t};path=/;max-age=31536000`
        }, theme)
        await page.goto(p.path)
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
        await runAxe(page, `${p.name} (${theme})`)
      })
    }
  }
})

test.describe('contrast', () => {
  for (const theme of THEMES) {
    test(`text contrast passes in ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => {
        document.cookie = `dl-theme=${t};path=/;max-age=31536000`
      }, theme)
      await page.goto('/')
      const results = await new AxeBuilder({ page })
        .withRules(['color-contrast'])
        .analyze()
      expect(
        results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)
      ).toEqual([])
    })
  }
})

test.describe('structure', () => {
  test('every page has exactly one h1', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

    await page.goto('/sign-in')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

    await signInAs(page, 'p-ada')
    await page.goto('/cases')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  })

  test('images and icons carry labels or are hidden from screen readers', async ({
    page,
  }) => {
    await page.goto('/')
    const results = await new AxeBuilder({ page })
      .withRules(['image-alt', 'svg-img-alt', 'aria-hidden-focus'])
      .analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
  })

  test('form fields have labels', async ({ page }) => {
    await page.goto('/sign-up')
    const results = await new AxeBuilder({ page })
      .withRules(['label', 'form-field-multiple-labels'])
      .analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
  })

  test('the skip link reaches the main content', async ({ page }) => {
    await signInAs(page, 'p-ada')
    await page.goto('/home')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    await page.keyboard.press('Tab')
    const skip = page.locator('a.skip-link')
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#content$/)
  })
})
