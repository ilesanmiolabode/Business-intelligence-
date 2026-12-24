import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { en } from './en'
import { ar } from './ar'
import { fr } from './fr'
import { pt } from './pt'
import { es } from './es'

/**
 * All on-screen text lives in translation files, so French, Portuguese,
 * Spanish and Arabic (right to left) can be added without touching a screen.
 *
 * English is the complete dictionary. The other languages override what has
 * been translated and fall back to English for the rest, so nothing is ever
 * blank. `dir` is set on <html> so right-to-left layouts work from the start.
 */

export type LanguageCode = 'en' | 'fr' | 'pt' | 'es' | 'ar'

export interface LanguageMeta {
  code: LanguageCode
  label: string
  /** Written name of the language in that language. */
  nativeName: string
  dir: 'ltr' | 'rtl'
}

export const LANGUAGES: LanguageMeta[] = [
  { code: 'en', label: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'fr', label: 'French', nativeName: 'Français', dir: 'ltr' },
  { code: 'pt', label: 'Portuguese', nativeName: 'Português', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeName: 'Español', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
]

const DICTIONARIES: Record<LanguageCode, Record<string, string>> = {
  en,
  fr,
  pt,
  es,
  ar,
}

export type TranslationKey = keyof typeof en

const LANGUAGE_COOKIE = 'dl-language'

function readLanguage(): LanguageCode {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${LANGUAGE_COOKIE}=([^;]*)`))
    const raw = match ? decodeURIComponent(match[1]) : ''
    if (LANGUAGES.some((l) => l.code === raw)) return raw as LanguageCode
  } catch {
    /* no cookie access: fall through to English */
  }
  return 'en'
}

function writeLanguage(code: LanguageCode) {
  try {
    document.cookie = `${LANGUAGE_COOKIE}=${encodeURIComponent(code)};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`
  } catch {
    /* ignore */
  }
}

function lookup(dict: Record<string, string>, key: string): string | undefined {
  if (key in dict) return dict[key]
  // Allow dotted keys that address nested objects, e.g. "stages.draft".
  const parts = key.split('.')
  let node: unknown = dict
  for (const part of parts) {
    if (node && typeof node === 'object' && part in (node as Record<string, unknown>)) {
      node = (node as Record<string, unknown>)[part]
    } else {
      return undefined
    }
  }
  return typeof node === 'string' ? node : undefined
}

export function interpolate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    name in vars ? String(vars[name]) : match
  )
}

export interface I18nState {
  language: LanguageCode
  setLanguage: (code: LanguageCode) => void
  dir: 'ltr' | 'rtl'
  meta: LanguageMeta
  t: (key: TranslationKey | (string & {}), vars?: Record<string, string | number>) => string
  /** True when the active language has its own translation for this key. */
  isTranslated: (key: string) => boolean
}

const I18nContext = createContext<I18nState | null>(null)

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => readLanguage())

  const meta = LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0]

  useEffect(() => {
    const root = document.documentElement
    root.lang = language
    root.dir = meta.dir
  }, [language, meta.dir])

  const value = useMemo<I18nState>(() => {
    const dict = DICTIONARIES[language]
    const t: I18nState['t'] = (key, vars) => {
      const found = lookup(dict, key) ?? lookup(en, key) ?? key
      return interpolate(found, vars)
    }
    return {
      language,
      dir: meta.dir,
      meta,
      setLanguage: (code: LanguageCode) => {
        writeLanguage(code)
        setLanguageState(code)
      },
      t,
      isTranslated: (key: string) => lookup(dict, key) !== undefined,
    }
  }, [language, meta])

  return <I18nContext value={value}>{children}</I18nContext>
}

export function useI18n(): I18nState {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within an I18nProvider')
  return ctx
}

/** Translate outside a component (tests, formatting helpers). */
export function translate(
  key: string,
  vars?: Record<string, string | number>,
  language: LanguageCode = 'en'
): string {
  const found = lookup(DICTIONARIES[language], key) ?? lookup(en, key) ?? key
  return interpolate(found, vars)
}

export { en, fr, pt, es, ar }
