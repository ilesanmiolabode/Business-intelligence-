import { createFileRoute } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { GLOSSARY } from '@/domain/plain-language'
import { AppHeader } from '@/components/layout/app-header'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

/** Short guides, a glossary of plain terms, and where to get in touch. */
export const Route = createFileRoute('/_authenticated/help')({
  component: HelpPage,
})

const GUIDES = ['cases', 'upload', 'approve', 'sample'] as const

function HelpPage() {
  const { t } = useI18n()
  return (
    <>
      <AppHeader title={t('help.title')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('help.intro')}</p>

        <section aria-labelledby="guides-heading">
          <h2 id="guides-heading" className="text-lg font-semibold">
            {t('help.guides')}
          </h2>
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {GUIDES.map((g) => (
              <li key={g}>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">{t(`help.guide.${g}`)}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      {t(`help.guide.${g}`)}. {t('common.notAvailable')}.
                    </p>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="glossary-heading">
          <h2 id="glossary-heading" className="text-lg font-semibold">
            {t('help.glossary')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('help.glossary.intro')}</p>
          <dl className="mt-3 grid gap-3 md:grid-cols-2">
            {GLOSSARY.map((entry) => (
              <div key={entry.term} className="rounded-lg border bg-card p-3">
                <dt className="font-medium">{entry.term}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{entry.meaning}</dd>
                {entry.insteadOf?.length ? (
                  <dd className="mt-2 flex flex-wrap gap-1">
                    {entry.insteadOf.map((jargon) => (
                      <Badge key={jargon} variant="outline" className="text-xs line-through">
                        {jargon}
                      </Badge>
                    ))}
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="contact-heading">
          <h2 id="contact-heading" className="text-lg font-semibold">
            {t('help.contact')}
          </h2>
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">{t('help.contact')}</CardTitle>
              <CardDescription>{t('help.contactBody')}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {t('welcome.footer.placeholder')}. {t('help.contactBody')}
              </p>
            </CardContent>
          </Card>
        </section>
      </div>
    </>
  )
}
