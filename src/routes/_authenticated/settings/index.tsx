import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Monitor, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore } from '@/stores/session-store'
import { relativeTime } from '@/domain/money'
import { AppHeader } from '@/components/layout/app-header'
import { ThemeSwitch, LanguageSwitch } from '@/components/decision/controls'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { DatabaseHealthCard } from '@/components/decision/database-health'
import { ServicesHealthCard } from '@/components/decision/services-health'

/** Settings: profile, notifications, devices, privacy, appearance, language, security. */
export const Route = createFileRoute('/_authenticated/settings/')({
  component: SettingsPage,
})

const SECTIONS = [
  'profile',
  'notifications',
  'devices',
  'privacy',
  'appearance',
  'language',
  'security',
] as const

function SettingsPage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const notifications = useSessionStore((s) => s.notifications)
  const devices = useSessionStore((s) => s.devices)
  const signOutEverywhere = useSessionStore((s) => s.signOutEverywhere)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)

  const myNotices = person ? notifications.filter((n) => n.personId === person.id) : []

  return (
    <>
      <AppHeader title={t('settings.title')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground" role="status">
          {saved}
        </p>

        <Tabs defaultValue="profile">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
            {SECTIONS.map((s) => (
              <TabsTrigger key={s} value={s} className="min-h-11">
                {t(`settings.${s}`)}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* ---------------------------------------------------------- profile */}
          <TabsContent value="profile" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.profile')}</CardTitle>
              </CardHeader>
              <CardContent className="max-w-md space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="profile-name">{t('settings.profile.name')}</Label>
                  <Input id="profile-name" defaultValue={person?.name} readOnly />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="profile-email">{t('settings.profile.email')}</Label>
                  <Input id="profile-email" type="email" defaultValue={person?.email} readOnly />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="profile-title">{t('settings.profile.title')}</Label>
                  <Input id="profile-title" defaultValue={person?.title} readOnly />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="profile-team">{t('settings.profile.team')}</Label>
                  <Input id="profile-team" defaultValue={person?.team ?? '—'} readOnly />
                </div>
                <p className="text-xs text-muted-foreground">{t('settings.profile.saved')}</p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ----------------------------------------------------- notifications */}
          <TabsContent value="notifications" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.notifications')}</CardTitle>
                <CardDescription>{t('settings.notifications.quiet.help')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  ['settings.notifications.approvalWaiting', true],
                  ['settings.notifications.deadlineClose', true],
                  ['settings.notifications.newFinding', false],
                  ['settings.notifications.email', true],
                ].map(([label, initial]) => (
                  <label key={String(label)} className="flex items-center justify-between gap-4">
                    <span className="text-sm">{t(String(label))}</span>
                    <Switch defaultChecked={Boolean(initial)} onCheckedChange={() => setSaved(t('settings.notifications.saved'))} />
                  </label>
                ))}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="quiet-start">{t('settings.notifications.quiet')}</Label>
                    <Input id="quiet-start" type="time" defaultValue="21:00" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quiet-end">{t('settings.notifications.quiet')}</Label>
                    <Input id="quiet-end" type="time" defaultValue="07:00" />
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">{t('settings.notifications')}</h3>
                  {myNotices.length === 0 ? (
                    <p className="mt-1 text-sm text-muted-foreground">{t('home.attention.empty')}</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {myNotices.slice(0, 5).map((n) => (
                        <li key={n.id} className="rounded-lg border p-2 text-sm">
                          <span className="font-medium">{n.title}</span>
                          <span className="ms-2 text-xs text-muted-foreground">
                            {relativeTime(n.at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------------------------------------------------------- devices */}
          <TabsContent value="devices" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.devices')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {devices.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('settings.devices.none')}</p>
                ) : (
                  <ul className="space-y-3">
                    {devices.map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                        <Monitor className="size-4 text-muted-foreground" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">
                            {d.device}
                            {d.current ? (
                              <Badge variant="secondary" className="ms-2">
                                {t('settings.devices.current')}
                              </Badge>
                            ) : null}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {d.browser} · {d.location} · {t('common.lastUpdated', { when: relativeTime(d.lastSeenAt) })}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <Button variant="outline" onClick={() => signOutEverywhere()}>
                  {t('settings.devices.signOutEverywhere')}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------------------------------------------------------- privacy */}
          <TabsContent value="privacy" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.privacy')}</CardTitle>
                <CardDescription>{t('settings.privacy.intro')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">{t('settings.privacy.note')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setSaved(t('settings.privacy.export'))}>
                    {t('settings.privacy.export')}
                  </Button>
                  <Button variant="outline" onClick={() => setSaved(t('settings.privacy.delete'))}>
                    {t('settings.privacy.delete')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ------------------------------------------------------- appearance */}
          <TabsContent value="appearance" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.appearance')}</CardTitle>
                <CardDescription>{t('settings.appearance.intro')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <ThemeSwitch />
                <div>
                  <label className="flex items-center justify-between gap-4">
                    <span className="text-sm">{t('state.error.offline')}</span>
                    <Switch
                      checked={reduceMotion}
                      onCheckedChange={(v) => {
                        setReduceMotion(v)
                        document.documentElement.classList.toggle('reduce-motion', v)
                      }}
                    />
                  </label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('theme.help')}
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* --------------------------------------------------------- language */}
          <TabsContent value="language" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.language')}</CardTitle>
                <CardDescription>{t('settings.language.intro')}</CardDescription>
              </CardHeader>
              <CardContent>
                <LanguageSwitch />
              </CardContent>
            </Card>
          </TabsContent>

          {/* --------------------------------------------------------- security */}
          <TabsContent value="security" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('settings.security')}</CardTitle>
                <CardDescription>{t('settings.security.intro')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t('settings.security.secondStep')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('settings.security.secondStepHelp')}
                    </p>
                  </div>
                  <Badge variant="secondary">{t('settings.security.secondStepOff')}</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setSaved(t('settings.security.changePassword'))}>
                    {t('settings.security.changePassword')}
                  </Button>
                  <Button variant="outline" onClick={() => setSaved(t('settings.security.enableSecondStep'))}>
                    {t('settings.security.enableSecondStep')}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('settings.security.lastChanged', { when: relativeTime('2026-09-14T10:00:00.000Z') })}
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <ServicesHealthCard />

        <DatabaseHealthCard />
      </div>
    </>
  )
}
