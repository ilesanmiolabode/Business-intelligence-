import { useMemo, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Plus, Search } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore, useVisibleCases } from '@/stores/session-store'
import { CASE_STAGES, SECTORS, type CaseStage, type Sector } from '@/domain/types'
import { relativeTime } from '@/domain/money'
import { personById } from '@/domain/sample-data'
import { AppHeader } from '@/components/layout/app-header'
import { AmountsInline } from '@/components/decision/amounts'
import { SampleBadge, StageBadge, PersonChip } from '@/components/decision/badges'
import { CardSkeleton, EmptyState } from '@/components/decision/states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/**
 * The case list — the main screen after sign-in.
 *
 * Every card shows the stage, the owner, the people involved, when it last
 * moved, and the three amounts kept apart.
 */
export const Route = createFileRoute('/_authenticated/cases/')({
  validateSearch: (search: Record<string, unknown>) => ({
    stage: typeof search.stage === 'string' ? search.stage : undefined,
    q: typeof search.q === 'string' ? search.q : undefined,
  }),
  component: CasesPage,
})

function CasesPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const person = useCurrentPerson()
  const cases = useVisibleCases()
  const createCase = useSessionStore((s) => s.createCase)

  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<CaseStage | 'all'>('all')
  const [sector, setSector] = useState<Sector | 'all'>('all')
  const [owner, setOwner] = useState<string>('all')
  const [waitingOnMe, setWaitingOnMe] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  const [newName, setNewName] = useState('')
  const [newSummary, setNewSummary] = useState('')
  const [newSector, setNewSector] = useState<Sector>('technology_services')
  const [newError, setNewError] = useState<string | null>(null)

  const owners = useMemo(
    () => Array.from(new Set(cases.map((c) => c.ownerId))),
    [cases]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return cases.filter((c) => {
      if (q) {
        const ownerName = personById(c.ownerId)?.name.toLowerCase() ?? ''
        const haystack = `${c.name} ${c.summary} ${c.sector} ${ownerName}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (stage !== 'all' && c.stage !== stage) return false
      if (sector !== 'all' && c.sector !== sector) return false
      if (owner !== 'all' && c.ownerId !== owner) return false
      if (waitingOnMe && c.waitingOnId !== person?.id) return false
      return true
    })
  }, [cases, query, stage, sector, owner, waitingOnMe, person?.id])

  const onCreate = () => {
    if (!newName.trim()) {
      setNewError(t('cases.empty.title'))
      return
    }
    if (!person) return
    const created = createCase({
      name: newName.trim(),
      summary: newSummary.trim() || 'A new case. Upload a spreadsheet to begin.',
      sector: newSector,
      currency: 'NGN',
      ownerId: person.id,
    })
    setDialogOpen(false)
    setNewName('')
    setNewSummary('')
    navigate({ to: '/cases/$caseId', params: { caseId: created.id } })
  }

  const hasFilters =
    query.trim() !== '' || stage !== 'all' || sector !== 'all' || owner !== 'all' || waitingOnMe

  return (
    <>
      <AppHeader
        title={t('cases.title')}
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus aria-hidden="true" />
            {t('cases.new')}
          </Button>
        }
      />

      <div className="space-y-6">
        {/* ------------------------------------------------------------ filters */}
        <div className="rounded-xl border bg-card p-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="space-y-2 xl:col-span-2">
              <Label htmlFor="case-search">{t('cases.search')}</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="case-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('cases.search')}
                  className="ps-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="filter-stage">{t('cases.filter.stage')}</Label>
              <Select value={stage} onValueChange={(v) => setStage(v as CaseStage | 'all')}>
                <SelectTrigger id="filter-stage" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('common.all')}</SelectItem>
                  {CASE_STAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`stage.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="filter-sector">{t('cases.filter.sector')}</Label>
              <Select value={sector} onValueChange={(v) => setSector(v as Sector | 'all')}>
                <SelectTrigger id="filter-sector" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('common.all')}</SelectItem>
                  {SECTORS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`sector.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="filter-owner">{t('cases.filter.owner')}</Label>
              <Select value={owner} onValueChange={setOwner}>
                <SelectTrigger id="filter-owner" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('common.all')}</SelectItem>
                  {owners.map((o) => (
                    <SelectItem key={o} value={o}>
                      {personById(o)?.name ?? o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={waitingOnMe}
                onCheckedChange={(v) => setWaitingOnMe(!!v)}
              />
              {t('cases.filter.waitingOnMe')}
            </label>
            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery('')
                  setStage('all')
                  setSector('all')
                  setOwner('all')
                  setWaitingOnMe(false)
                }}
              >
                {t('common.clear')}
              </Button>
            ) : null}
            <p className="ms-auto text-sm text-muted-foreground" aria-live="polite">
              {filtered.length} / {cases.length}
            </p>
          </div>
        </div>

        {/* -------------------------------------------------------------- list */}
        {cases.length === 0 ? (
          <CardSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={t('cases.noMatch.title')}
            body={t('cases.noMatch.body')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setQuery('')
                  setStage('all')
                  setSector('all')
                  setOwner('all')
                  setWaitingOnMe(false)
                }}
              >
                {t('common.clear')}
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((c) => {
              const ownerPerson = personById(c.ownerId)
              const visibleMembers = c.members.filter((m) => m.access !== 'none')
              return (
                <li key={c.id}>
                  <Card className="flex h-full flex-col">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <CardTitle className="text-base leading-snug">
                          <Link
                            to="/cases/$caseId"
                            params={{ caseId: c.id }}
                            className="underline-offset-4 hover:underline"
                          >
                            {c.name}
                          </Link>
                        </CardTitle>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {c.isSample ? <SampleBadge withTooltip={false} /> : null}
                          {person && c.waitingOnId === person.id ? (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                              {t('cases.waitingOnYou')}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {t(`sector.${c.sector}`)}
                      </p>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-3">
                      <StageBadge stage={c.stage} />
                      <div className="flex flex-wrap items-center gap-3">
                        {ownerPerson ? (
                          <PersonChip
                            name={ownerPerson.name}
                            initials={ownerPerson.initials}
                          />
                        ) : null}
                        <span className="text-xs text-muted-foreground">
                          {t('cases.people', { count: visibleMembers.length })}
                        </span>
                      </div>
                      <AmountsInline triple={c.amounts} />
                    </CardContent>
                    <CardFooter className="justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {t('cases.lastActivity', { when: relativeTime(c.lastActivityAt) })}
                      </span>
                      <Button variant="outline" size="sm" asChild>
                        <Link to="/cases/$caseId" params={{ caseId: c.id }}>
                          {t('cases.open')}
                        </Link>
                      </Button>
                    </CardFooter>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* --------------------------------------------------------- new case */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('cases.new')}</DialogTitle>
            <DialogDescription>{t('cases.empty.body')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-name">{t('cases.detail.name')}</Label>
              <Input
                id="new-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('cases.new')}
              />
              {newError ? (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {newError}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-sector">{t('cases.detail.sector')}</Label>
              <Select value={newSector} onValueChange={(v) => setNewSector(v as Sector)}>
                <SelectTrigger id="new-sector" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SECTORS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`sector.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-summary">{t('cases.detail.summary')}</Label>
              <Textarea
                id="new-summary"
                rows={3}
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder={t('cases.detail.summary')}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={onCreate}>{t('common.create')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}


