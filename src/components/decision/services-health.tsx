import { useEffect, useState } from 'react'
import { Plug, RefreshCw } from 'lucide-react'
import { useI18n } from '@/i18n'
import {
  checkAllServices,
  overallStatus,
  type ServiceReport,
  type ServiceState,
} from '@/lib/services'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

/**
 * The colour of a service's dot.
 *
 * Three states, not two. "Working" and "not answering" are the easy ones; the
 * third is the important one — a service nobody has configured, or one a
 * browser cannot honestly check. Painting those green would be a lie.
 */
function dotClass(state: ServiceState): string {
  switch (state) {
    case 'ok':
      return 'bg-success'
    case 'down':
      return 'bg-destructive'
    case 'unconfigured':
      return 'bg-warning'
    default:
      return 'bg-muted-foreground'
  }
}

/**
 * Shows every external service the app depends on, and whether each one is
 * configured and answering.
 *
 * This exists because the failure mode it prevents is quiet: a missing key or a
 * paused project does not announce itself, it just makes one button stop
 * working. An admin should be able to see that in ten seconds.
 */
export function ServicesHealthCard() {
  const { t } = useI18n()
  const [reports, setReports] = useState<ServiceReport[]>([])
  const [loading, setLoading] = useState(false)

  const check = async () => {
    setLoading(true)
    setReports(await checkAllServices())
    setLoading(false)
  }

  // The first check runs on its own rather than through check(), because
  // setting state synchronously inside an effect causes a cascading render.
  // Awaiting first means the state update happens after the effect returns.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const result = await checkAllServices()
      if (!cancelled) setReports(result)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const overall = reports.length ? overallStatus(reports) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Plug aria-hidden="true" className="size-4" />
          {t('services.title')}
        </CardTitle>
        <CardDescription>{t('services.detail')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {overall ? (
          <p className="flex items-center gap-2 text-sm" role="status">
            <span
              aria-hidden="true"
              className={
                overall === 'ok'
                  ? 'size-2 rounded-full bg-success'
                  : overall === 'down'
                    ? 'size-2 rounded-full bg-destructive'
                    : 'size-2 rounded-full bg-warning'
              }
            />
            <span>{t(`services.overall.${overall}`)}</span>
          </p>
        ) : null}

        <ul className="space-y-3">
          {reports.map(({ service, state, detail }) => (
            <li key={service.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-2 shrink-0 rounded-full ${dotClass(state)}`}
                />
                <span className="font-medium">{service.label}</span>
                <Badge variant="outline" className="ml-auto">
                  {t(`services.status.${state}`)}
                </Badge>
                {service.required ? (
                  <Badge variant="secondary">{t('services.required')}</Badge>
                ) : (
                  <Badge variant="secondary">{t('services.optional')}</Badge>
                )}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{service.purpose}</p>
              {state === 'unchecked' && service.checkNote ? (
                <p className="mt-1 text-sm text-muted-foreground">{service.checkNote}</p>
              ) : null}
              {state === 'down' && detail ? (
                <p className="mt-1 text-sm text-destructive">{detail}</p>
              ) : null}
            </li>
          ))}
        </ul>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void check()}
          disabled={loading}
          aria-label={t('services.check')}
        >
          <RefreshCw aria-hidden="true" className={loading ? 'animate-spin' : undefined} />
          {t('services.check')}
        </Button>
      </CardContent>
    </Card>
  )
}
