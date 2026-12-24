import { expect, test } from '@playwright/test'
import { WIDTHS, hasHorizontalScroll, signInAs } from './helpers'

/**
 * Screen-size checks.
 *
 * The app must be perfect at 360, 768, 1280 and 1920 px, with no sideways
 * scrolling on any page at any size. Tables scroll inside their own container
 * rather than widening the page.
 */

const PUBLIC_PAGES = ['/', '/sign-in', '/sign-up', '/sample/case-1']
const AUTH_PAGES = [
  '/home',
  '/cases',
  '/cases/case-1',
  '/portfolio',
  '/help',
  '/settings',
  '/admin/team',
  '/admin/security',
  '/admin/audit',
]

test.describe('no sideways scrolling', () => {
  for (const width of WIDTHS) {
    test.describe(`at ${width}px`, () => {
      for (const path of PUBLIC_PAGES) {
        test(`public ${path}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
          expect(
            await hasHorizontalScroll(page),
            `${path} scrolls sideways at ${width}px`
          ).toBe(false)
        })
      }

      for (const path of AUTH_PAGES) {
        test(`signed-in ${path}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 })
          await signInAs(page, 'p-ada')
          await page.setViewportSize({ width, height: 900 })
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
          expect(
            await hasHorizontalScroll(page),
            `${path} scrolls sideways at ${width}px`
          ).toBe(false)
        })
      }
    })
  }
})

test.describe('touch targets', () => {
  test('controls are at least 44px on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await signInAs(page, 'p-ada')
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/cases')

    const tooSmall = await page.evaluate(() => {
      const out: string[] = []
      const nodes = document.querySelectorAll(
        'button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="menuitem"]'
      )
      nodes.forEach((el) => {
        const r = el.getBoundingClientRect()
        // Skip elements that are not rendered or are inline in a sentence.
        if (r.width === 0 && r.height === 0) return
        const isInlineLink = el.tagName === 'A' && el.closest('p, li:not([class*="grid"])')
        if (isInlineLink) return
        if (r.height < 44 || r.width < 44) {
          out.push(`${el.tagName}.${el.className.toString().slice(0, 40)} = ${Math.round(r.width)}x${Math.round(r.height)}`)
        }
      })
      return out
    })

    expect(tooSmall, `targets under 44px: ${tooSmall.join(' | ')}`).toEqual([])
  })
})

test.describe('phone navigation', () => {
  test('the bottom bar appears on a phone and the sidebar is hidden', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await signInAs(page, 'p-ada')
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/home')

    const bottomNav = page.locator('nav[aria-label="Primary"]')
    await expect(bottomNav).toBeVisible()
    await expect(bottomNav.locator('a').first()).toBeVisible()

    // On a wide screen the bottom bar goes away.
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(bottomNav).toBeHidden()
  })
})

test.describe('text resizing', () => {
  test('200% text does not break the layout', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/')
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(await hasHorizontalScroll(page)).toBe(false)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })
})
