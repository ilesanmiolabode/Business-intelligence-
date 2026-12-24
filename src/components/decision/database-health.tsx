import { useEffect, useState } from 'react'
import { Database, RefreshCw } from 'lucide-react'
import { useI18n } from '@/i18n'
import { readDatabaseHealth, supabaseConfigured, type DatabaseHealth } from '@/lib/supabase'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

/**
 * Shows whether the company database is awake and being checked every day.
 * A paused database means nobody can work, so this is worth seeing at a glance.
 */
export function DatabaseHealthCard() {
  const { t } = useI18n()
  const [health, setHealth] = useState<DatabaseHealth | null>(null)
  const [loading, setLoading] = useState(false)

  const check = async () => {
    setLoading(true)
    setHealth(await readDatabaseHealth())
    setLoading(false)
  }

  useEffect(() => {
    void check()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Database aria-hidden="true" className="size-4" />
          {t('settings.database.title')}
        </CardTitle>
        <CardDescription>{t('settings.database.detail')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!supabaseConfigured ? (
          <p className="text-sm text-muted-foreground">{t('settings.database.notConfigured')}</p>
        ) : health ? (
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={health.healthy ? 'size-2 rounded-full bg-success' : 'size-2 rounded-full bg-destructive'}
              />
              <span>{health.verdict}</span>
            </p>
            <dl className="grid gap-1 text-muted-foreground">
              <div className="flex justify-between gap-4">
                <dt>{t('settings.database.lastCheck')}</dt>
                <dd>{health.last_check ? new Date(health.last_check).toLocaleString() : '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>{t('settings.database.checks')}</dt>
                <dd>{health.checks_recorded}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>{t('settings.database.hoursSince')}</dt>
                <dd>{health.hours_since_check ?? '—'}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('settings.database.unreachable')}</p>
        )}
        <Button variant="outline" size="sm" onClick={() => void check()} disabled={loading || !supabaseConfigured}>
          <RefreshCw aria-hidden="true" className={loading ? 'animate-spin' : undefined} />
          {t('settings.database.check')}
        </Button>
      </CardContent>
    </Card>
  )
}
