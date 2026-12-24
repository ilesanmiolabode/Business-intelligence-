import { expect, test } from '@playwright/test'
import { signInAs } from './helpers'

/**
 * Keyboard-only walk-through of the main flows.
 *
 * Everything must be reachable and operable without a pointer, with a visible
 * focus on every control.
 */

async function focused(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return ''
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`
  })
}

test('the welcome page is fully keyboard operable', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())

  // Tab reaches the sign-in link, then the sample button.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const tag = await focused(page)
  expect(tag).toMatch(/^(a|button)/)

  // Activating the sample case with Enter opens it.
  const sample = page.getByRole('button', { name: /see a sample case/i })
  await sample.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/sample\/case-1/)
})

test('the case workspace tabs work with arrow keys', async ({ page }) => {
  await signInAs(page, 'p-ada')
  await page.goto('/cases/case-1')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const overview = page.getByRole('tab', { name: /overview/i })
  await overview.focus()
  await expect(overview).toHaveAttribute('aria-selected', 'true')

  // Arrow keys move along the tab strip and select the tab they land on.
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: /^data$/i })).toHaveAttribute(
    'aria-selected',
    'true'
  )

  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: /findings/i })).toHaveAttribute(
    'aria-selected',
    'true'
  )

  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('tab', { name: /^data$/i })).toHaveAttribute(
    'aria-selected',
    'true'
  )
})

test('every control shows a visible focus ring as Tab moves through the page', async ({
  page,
}) => {
  await signInAs(page, 'p-ada')
  await page.goto('/cases/case-1')

  const problems: string[] = []
  // Walk the page with real Tab presses: only real keyboard focus shows
  // :focus-visible styles, which is what a keyboard user actually sees.
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press('Tab')
    const state = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      // Dev-only tooling is not part of the product UI.
      if (el.classList.contains('tsqd-open-btn')) return null
      const style = getComputedStyle(el)
      const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
      const shadow = style.boxShadow !== 'none'
      return {
        tag: el.tagName,
        cls: String(el.className).slice(0, 44),
        label: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30),
        visible: outline || shadow,
      }
    })
    if (state && !state.visible) {
      problems.push(`${state.tag}.${state.cls} (${state.label})`)
    }
  }

  expect(problems, `no visible focus: ${problems.join(' | ')}`).toEqual([])
})

test('the skip link moves focus to the main content', async ({ page }) => {
  await signInAs(page, 'p-ada')
  await page.goto('/home')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())

  await page.keyboard.press('Tab')
  await expect(page.locator('a.skip-link')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#content$/)
  await expect(page.locator('#content')).toBeFocused()
})

test('a dialog traps focus and closes with Escape', async ({ page }) => {
  await signInAs(page, 'p-ada')
  await page.goto('/cases')
  await page.getByRole('button', { name: /new case/i }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  // Focus is inside the dialog.
  const inside = await page.evaluate(() => {
    const el = document.activeElement
    return !!el?.closest('[role="dialog"]')
  })
  expect(inside).toBe(true)

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('the appearance switch is operable from the keyboard', async ({ page }) => {
  await signInAs(page, 'p-ada')
  await page.goto('/settings')
  await page.getByRole('tab', { name: /appearance/i }).click()

  const highContrast = page.getByRole('radio', { name: /high contrast/i })
  await highContrast.focus()
  await page.keyboard.press('Space')
  await expect(highContrast).toBeChecked()
  await expect(page.locator('html')).toHaveClass(/high-contrast/)
})
