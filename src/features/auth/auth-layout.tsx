import { Link } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { ThemeSwitch, LanguageSwitch } from '@/components/decision/controls'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'

/**
 * The sign-in family of pages: simple, separate from the app, and readable at
 * 360px with no sideways scrolling.
 */
export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-svh flex-col bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-md items-center gap-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span
              className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
              </svg>
            </span>
            {t('brand.name')}
          </Link>
        </div>
      </header>

      <main id="content" className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-6">
          <Card>
            <CardHeader>
              {/* A real heading, so the page has one h1 for screen readers. */}
              <h1 className="text-2xl font-semibold leading-tight">{title}</h1>
              {description ? <CardDescription>{description}</CardDescription> : null}
            </CardHeader>
            <CardContent className="space-y-4">{children}</CardContent>
          </Card>
          {footer}
          <div className="rounded-lg border bg-card p-4">
            <ThemeSwitch />
            <div className="mt-4">
              <LanguageSwitch />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

/** A single error, written so it says what happened and what to do next. */
export function FieldError({ id, children }: { id: string; children?: React.ReactNode }) {
  if (!children) return null
  return (
    <p id={id} role="alert" className="text-sm font-medium text-destructive">
      {children}
    </p>
  )
}
