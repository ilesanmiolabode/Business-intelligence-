import { expect, type Page } from '@playwright/test'

/** The four widths the app must be perfect at. */
export const WIDTHS = [360, 768, 1280, 1920] as const

/** The three themes that must all pass contrast checks. */
export const THEMES = ['light', 'dark', 'high-contrast'] as const

/** Sample people used by the demo, and the role each one holds. */
export const SAMPLE_USERS = [
  { id: 'p-ada', name: 'Ada Okafor', role: 'admin' },
  { id: 'p-tunde', name: 'Tunde Balogun', role: 'analyst' },
  { id: 'p-ngozi', name: 'Ngozi Eze', role: 'executive' },
  { id: 'p-emeka', name: 'Emeka Nwosu', role: 'department_user' },
] as const

/**
 * Sign in as a sample person.
 *
 * The build runs on sample data in the browser, so signing in writes the
 * session straight to the store the app reads. This is the same state a real
 * sign-in would produce.
 */
export async function signInAs(page: Page, personId: string) {
  await page.goto('/sign-in')
  await page.evaluate((id) => {
    const key = 'decision-layer-session'
    const raw = window.localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
    parsed.state = {
      ...parsed.state,
      signedIn: true,
      sampleMode: true,
      viewingAsId: id,
      currentPersonId: id,
    }
    window.localStorage.setItem(key, JSON.stringify(parsed))
  }, personId)
  await page.goto('/home')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

/**
 * Switch the sample-mode test user.
 *
 * The control is a Radix Select, so it is opened and an option is picked rather
 * than set as a native value.
 */
export async function switchUser(page: Page, name: string) {
  await page.getByLabel(/switch test user/i).click()
  await page.getByRole('option', { name: new RegExp(name) }).click()
  await expect(page.getByText(/you are viewing as/i)).toContainText(name)
}

/** Set the appearance before a page loads, so there is no flash. */
export async function setTheme(page: Page, theme: string) {
  await page.addInitScript((t) => {
    document.cookie = `dl-theme=${t};path=/;max-age=31536000`
  }, theme)
}

/** Collect console errors and page errors for the life of the page. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}

/**
 * True when the page scrolls sideways.
 *
 * We compare the document scroll width with the viewport width, allowing a
 * single pixel of rounding.
 */
export async function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const doc = document.documentElement
    return doc.scrollWidth > doc.clientWidth + 1
  })
}
