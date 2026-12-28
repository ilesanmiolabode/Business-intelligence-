import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The external services registry.
 *
 * These tests exist because this module's whole job is to tell the truth about
 * what the app depends on. A registry that silently drops a service, or reports
 * "working" for something nobody configured, is worse than no registry at all.
 */

const { readDatabaseHealth, supabase } = vi.hoisted(() => ({
  readDatabaseHealth: vi.fn(),
  supabase: { storage: { listBuckets: vi.fn() } },
}))

vi.mock('./supabase', () => ({
  readDatabaseHealth,
  supabase,
  supabaseConfigured: true,
}))

import {
  checkAllServices,
  checkService,
  externalServices,
  overallStatus,
  type ServiceConfig,
} from './services'

const fullyConfigured: ServiceConfig = {
  supabaseUrl: 'https://example.supabase.co',
  supabaseKey: 'publishable-key',
  authEnabled: true,
  errorTrackingDsn: 'https://example.ingest.sentry.io/1',
  captchaSiteKey: 'site-key',
}

const noSupabase: ServiceConfig = {
  supabaseUrl: undefined,
  supabaseKey: undefined,
  authEnabled: false,
}

const byId = (config: ServiceConfig, id: string) => {
  const found = externalServices(config).find((s) => s.id === id)
  if (!found) throw new Error(`no service with id ${id}`)
  return found
}

beforeEach(() => {
  readDatabaseHealth.mockReset()
  supabase.storage.listBuckets.mockReset()
})

describe('the registry', () => {
  it('declares every service the app depends on', () => {
    const ids = externalServices(fullyConfigured).map((s) => s.id)

    expect(ids).toEqual([
      'database',
      'auth',
      'storage',
      'email',
      'error-tracking',
      'captcha',
    ])
  })

  it('says what breaks without each service, not just that it exists', () => {
    for (const service of externalServices(fullyConfigured)) {
      expect(service.purpose.length).toBeGreaterThan(10)
    }
  })

  it('marks email as required, because sign-up cannot finish without it', () => {
    expect(byId(fullyConfigured, 'email').required).toBe(true)
  })

  it('never claims email is configured, because a browser cannot know', () => {
    // This is the point of the module. Reporting email as healthy from the
    // browser would hide the exact failure that stops people signing up.
    expect(byId(fullyConfigured, 'email').configured).toBe(false)
    expect(byId(fullyConfigured, 'email').probe).toBeNull()
  })

  it('treats error tracking and captcha as optional', () => {
    expect(byId(fullyConfigured, 'error-tracking').required).toBe(false)
    expect(byId(fullyConfigured, 'captcha').required).toBe(false)
  })

  it('reports the database as unconfigured when there is no Supabase at all', () => {
    expect(byId(noSupabase, 'database').configured).toBe(false)
  })

  it('requires auth only when real sign-in is switched on', () => {
    expect(byId(noSupabase, 'auth').required).toBe(false)
    expect(byId(fullyConfigured, 'auth').required).toBe(true)
  })

  it('gives every service without a probe a note explaining the gap', () => {
    for (const service of externalServices(fullyConfigured)) {
      if (!service.probe) {
        expect(service.checkNote, `${service.id} needs a checkNote`).toBeTruthy()
      }
    }
  })
})

describe('checking one service', () => {
  it('says unconfigured rather than down when the app has no key', async () => {
    const report = await checkService(byId(noSupabase, 'database'))

    expect(report.state).toBe('unconfigured')
    // Nothing is asked of a service that was never set up.
    expect(readDatabaseHealth).not.toHaveBeenCalled()
  })

  it('says unchecked rather than inventing an answer when there is no probe', async () => {
    const report = await checkService(byId(fullyConfigured, 'error-tracking'))

    expect(report.state).toBe('unchecked')
  })

  it('reports the database as working when it answers', async () => {
    readDatabaseHealth.mockResolvedValue({ healthy: true })

    const report = await checkService(byId(fullyConfigured, 'database'))

    expect(report.state).toBe('ok')
  })

  it('reports the database as down when it answers nothing', async () => {
    readDatabaseHealth.mockResolvedValue(null)

    const report = await checkService(byId(fullyConfigured, 'database'))

    expect(report.state).toBe('down')
  })

  it('treats any storage answer as the service being up', async () => {
    // A permission error is still a live service refusing this caller.
    supabase.storage.listBuckets.mockResolvedValue({ data: null, error: { message: 'denied' } })

    const report = await checkService(byId(fullyConfigured, 'storage'))

    expect(report.state).toBe('ok')
  })

  it('reports storage as down when the call throws', async () => {
    supabase.storage.listBuckets.mockRejectedValue(new Error('network unreachable'))

    const report = await checkService(byId(fullyConfigured, 'storage'))

    expect(report.state).toBe('down')
    expect(report.detail).toBe('network unreachable')
  })

  it('never throws, even when a probe throws something unexpected', async () => {
    readDatabaseHealth.mockRejectedValue('a string, not an Error')

    const report = await checkService(byId(fullyConfigured, 'database'))

    expect(report.state).toBe('down')
    expect(report.detail).toBe('The check failed.')
  })

  it('checks auth against the auth health endpoint, not the database', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    const report = await checkService(byId(fullyConfigured, 'auth'))

    expect(report.state).toBe('ok')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/health',
      expect.objectContaining({ method: 'GET' })
    )
    vi.unstubAllGlobals()
  })
})

describe('checking every service', () => {
  it('returns one report per service, in the declared order', async () => {
    readDatabaseHealth.mockResolvedValue({ healthy: true })
    supabase.storage.listBuckets.mockResolvedValue({ data: [], error: null })

    const reports = await checkAllServices(fullyConfigured)

    expect(reports.map((r) => r.service.id)).toEqual([
      'database',
      'auth',
      'storage',
      'email',
      'error-tracking',
      'captcha',
    ])
  })

  it('does not let one failing service stop the others being checked', async () => {
    readDatabaseHealth.mockRejectedValue(new Error('boom'))
    supabase.storage.listBuckets.mockResolvedValue({ data: [], error: null })

    const reports = await checkAllServices(fullyConfigured)

    expect(reports).toHaveLength(6)
    expect(reports.find((r) => r.service.id === 'database')?.state).toBe('down')
    expect(reports.find((r) => r.service.id === 'storage')?.state).toBe('ok')
  })
})

describe('overall status', () => {
  const report = (id: string, required: boolean, state: ServiceReportState) => ({
    service: { id, required, label: id, purpose: 'x', configured: true, probe: null },
    state,
  })

  it('is ok when everything required is working', () => {
    expect(
      overallStatus([report('a', true, 'ok'), report('b', false, 'unchecked')])
    ).toBe('ok')
  })

  it('is down when a required service is down', () => {
    expect(overallStatus([report('a', true, 'down')])).toBe('down')
  })

  it('is degraded when a required service is unconfigured', () => {
    expect(overallStatus([report('a', true, 'unconfigured')])).toBe('degraded')
  })

  it('is degraded when only an optional service is down', () => {
    expect(overallStatus([report('a', false, 'down')])).toBe('degraded')
  })

  it('ignores an unconfigured optional service', () => {
    expect(overallStatus([report('a', false, 'unconfigured')])).toBe('ok')
  })
})

type ServiceReportState = 'ok' | 'down' | 'unconfigured' | 'unchecked'
