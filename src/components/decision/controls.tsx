import { Monitor, Moon, Sun, Contrast } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { useTheme, type Theme } from '@/context/theme-provider'
import { LANGUAGES } from '@/i18n'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'

const THEME_ICONS: Record<Theme, typeof Sun> = {
  light: Sun,
  dark: Moon,
  'high-contrast': Contrast,
  system: Monitor,
}

/**
 * Appearance switch: light, dark, high contrast and match device.
 * All four read the same design tokens, so a component written once works
 * everywhere. The choice is remembered on this device.
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const { t } = useI18n()
  const { theme, setTheme } = useTheme()

  const options: Theme[] = ['light', 'dark', 'high-contrast', 'system']

  return (
    <fieldset className={cn('space-y-2', className)}>
      <legend className="text-sm font-medium">{t('theme.label')}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const Icon = THEME_ICONS[option]
          const selected = theme === option
          return (
            <label
              key={option}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                selected
                  ? 'border-primary bg-primary/10 font-medium'
                  : 'border-border bg-card hover:bg-accent'
              )}
            >
              <input
                type="radio"
                name="theme"
                value={option}
                checked={selected}
                onChange={() => setTheme(option)}
                className="sr-only"
              />
              <Icon className="size-4" aria-hidden="true" />
              {t(`theme.${option === 'high-contrast' ? 'highContrast' : option}`)}
              {selected ? <span className="sr-only">(selected)</span> : null}
            </label>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t('theme.help')}</p>
    </fieldset>
  )
}

/** Language switch, with right-to-left layouts handled by the provider. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t, language, setLanguage, meta } = useI18n()
  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor="language-select">{t('language.label')}</Label>
      <Select value={language} onValueChange={(v) => setLanguage(v as typeof language)}>
        <SelectTrigger id="language-select" className="w-full max-w-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LANGUAGES.map((l) => (
            <SelectItem key={l.code} value={l.code}>
              {l.nativeName} — {l.label}
              {l.dir === 'rtl' ? ' (right to left)' : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {t('language.help')} {meta.dir === 'rtl' ? 'This layout reads right to left.' : ''}
      </p>
    </div>
  )
}
