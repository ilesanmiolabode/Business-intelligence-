import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, FileSpreadsheet, ListChecks, Scale, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useSessionStore } from '@/stores/session-store'
import { SAMPLE_CASES } from '@/domain/sample-data'
import { formatBillions, changeBetween } from '@/domain/money'
import { ACCESS_META, ROLE_META } from '@/domain/policy'
import { ThemeSwitch, LanguageSwitch } from '@/components/decision/controls'
import { SampleBadge } from '@/components/decision/badges'
import { Reveal } from '@/components/decision/motion'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Settings2 } from 'lucide-react'

/**
 * The public welcome page.
 *
 * The app never opens straight onto a login screen: a visitor sees what the
 * product does, who it is for, and three clearly-labelled sample cases first.
 * Signed-in visitors go straight to their home screen.
 */
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    const { signedIn } = useSessionStore.getState()
    if (signedIn) throw redirect({ to: '/home' })
  },
  component: WelcomePage,
})

const STEPS = [
  { key: 'step1', icon: FileSpreadsheet },
  { key: 'step2', icon: ListChecks },
  { key: 'step3', icon: Scale },
] as const

const AUDIENCES = ['finance', 'sales', 'operations', 'executives'] as const

const TRUST_POINTS = ['company', 'recorded', 'approval', 'manual', 'separate'] as const

function PublicHeader() {
  const { t } = useI18n()
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <span
            className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
            </svg>
          </span>
          <span>{t('brand.name')}</span>
        </Link>
        <div className="ms-auto flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon" aria-label={t('a11y.themeSwitch')}>
                <Settings2 aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-4">
              <ThemeSwitch />
              <LanguageSwitch />
            </PopoverContent>
          </Popover>
          <Button asChild>
            <Link to="/sign-in">{t('welcome.signIn')}</Link>
          </Button>
        </div>
      </div>
    </header>
  )
}

function WelcomePage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const enterSampleMode = useSessionStore((s) => s.enterSampleMode)

  const openSample = (caseId: string) => {
    enterSampleMode('p-ada')
    navigate({ to: '/sample/$caseId', params: { caseId } })
  }

  return (
    <div className="flex min-h-svh flex-col">
      <PublicHeader />

      <main id="content" className="flex-1">
        {/* ---------------------------------------------------------- promise */}
        <section className="mx-auto w-full max-w-6xl px-4 py-12 md:py-20">
          <div className="hero-rise max-w-3xl">
            <h1 className="text-3xl font-semibold leading-tight md:text-5xl">
              {t('welcome.promise')}
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">{t('brand.tagline')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => navigate({ to: '/sign-in' })}>
                {t('welcome.signIn')}
                <ArrowRight aria-hidden="true" />
              </Button>
              <Button size="lg" variant="outline" onClick={() => openSample('case-1')}>
                {t('welcome.seeSample')}
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {t('sample.readOnly')} {t('sample.notReal')}
            </p>
          </div>
        </section>

        {/* ------------------------------------------------------ how it works */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-4 py-12">
            <h2 className="text-2xl font-semibold">{t('welcome.howItWorks')}</h2>
            <ol className="mt-6 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <Reveal as="li" key={step.key} className="flex gap-4" delay={i * 80}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <step.icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-semibold">
                      <span className="me-1 text-muted-foreground">{i + 1}.</span>
                      {t(`welcome.${step.key}.title`)}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t(`welcome.${step.key}.body`)}
                    </p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* -------------------------------------------------------- who it's for */}
        <section className="mx-auto w-full max-w-6xl px-4 py-12">
          <h2 className="text-2xl font-semibold">{t('welcome.whoFor')}</h2>
          <Reveal as="ul" className="mt-4 flex flex-wrap gap-2">
            {AUDIENCES.map((a) => (
              <li
                key={a}
                className="rounded-full border bg-card px-4 py-2 text-sm font-medium"
              >
                {t(`welcome.whoFor.${a}`)}
              </li>
            ))}
          </Reveal>
        </section>

        {/* ------------------------------------------------------ sample cases */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-4 py-12">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-semibold">{t('welcome.samples')}</h2>
              <SampleBadge />
            </div>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {t('common.sampleLong')} {t('common.nothingProven')}
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {SAMPLE_CASES.map((c, i) => (
                <Reveal key={c.id} delay={i * 90}>
                  <Card className="card-lift flex h-full flex-col">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-lg leading-snug">{c.name}</CardTitle>
                        <SampleBadge withTooltip={false} />
                      </div>
                      <CardDescription>{c.summary}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t(`sector.${c.sector}`)}
                      </p>
                      {c.publicFigures?.length ? (
                        <ul className="mt-3 space-y-2">
                          {c.publicFigures.slice(0, 2).map((f) => {
                            const change = changeBetween(f.earlier, f.later)
                            return (
                              <li key={f.id} className="text-sm">
                                <span className="text-muted-foreground">{f.label}</span>
                                <span className="ms-2 tabular-nums">
                                  {formatBillions(f.earlier, f.currency)} →{' '}
                                  <strong className="font-semibold">
                                    {formatBillions(f.later, f.currency)}
                                  </strong>
                                </span>
                                <span className="ms-2 text-xs text-muted-foreground">
                                  ({change.label})
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      ) : null}
                    </CardContent>
                    <CardFooter>
                      <Button variant="outline" className="w-full" onClick={() => openSample(c.id)}>
                        {t('cases.open')}
                      </Button>
                    </CardFooter>
                  </Card>
                </Reveal>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              {t('money.billions', { currency: 'NGN' })}
            </p>
          </div>
        </section>

        {/* ------------------------------------------------------------ trust */}
        <section className="mx-auto w-full max-w-6xl px-4 py-12">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-1 size-6 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-2xl font-semibold">{t('welcome.trust')}</h2>
              <ul className="mt-4 grid gap-3 md:grid-cols-2">
                {TRUST_POINTS.map((key) => (
                  <li key={key} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                    <span>{t(`welcome.trust.${key}`)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
                We do not claim to be unhackable. We build layered protection and we are honest
                about what it does and does not cover.
              </p>
            </div>
          </div>

          {/* Role preview, so a visitor can see who sees what. */}
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {Object.values(ROLE_META).map((role, i) => (
              <Reveal key={role.key} delay={i * 70}>
                <Card className="card-lift">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{t(`role.${role.key}`)}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{role.summary}</p>
                  </CardContent>
                </Card>
              </Reveal>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {Object.values(ACCESS_META)
              .map((a) => a.label)
              .join(' · ')}
          </p>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{t('welcome.footer.rights')}</span>
          <nav aria-label={t('welcome.footer.help')} className="flex flex-wrap gap-4">
            <span>
              {t('welcome.footer.help')}{' '}
              <span className="text-xs">({t('welcome.footer.placeholder')})</span>
            </span>
            <span>
              {t('welcome.footer.contact')}{' '}
              <span className="text-xs">({t('welcome.footer.placeholder')})</span>
            </span>
            <span>
              {t('welcome.footer.legal')}{' '}
              <span className="text-xs">({t('welcome.footer.placeholder')})</span>
            </span>
          </nav>
        </div>
      </footer>
    </div>
  )
}
