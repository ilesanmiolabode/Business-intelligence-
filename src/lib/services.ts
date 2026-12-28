/**
 * Every external service this app depends on, declared in one place.
 *
 * Why this exists
 * ---------------
 * An app that talks to the outside world has to answer three questions about
 * each dependency, and it is easy to answer none of them:
 *
 *   1. Is it configured?   A missing key fails quietly, at the moment a person
 *                          presses a button, weeks after the deploy.
 *   2. Is it reachable?    A paused database or an expired credential looks
 *                          identical to a bug in the app.
 *   3. What breaks without it?  So the person reading the screen knows whether
 *                          this is cosmetic or whether nobody can sign in.
 *
 * This module answers all three from one list, so the settings screen can show
 * the truth instead of a green tick that means nothing.
 *
 * A note on honesty
 * -----------------
 * Not every service can be checked from a browser. Email is sent by the server,
 * so a browser cannot prove it works — and pretending otherwise would be worse
 * than saying so. Where there is no reliable probe, `probe` is null and the
 * screen says "not checked" rather than guessing.
 *
 * That is deliberate. A diagnostics panel that invents good news is worse than
 * one that admits what it cannot see.
 */

import { readDatabaseHealth, supabase } from './supabase'

/** What is true of one service right now. */
export type ServiceState = 'ok' | 'down' | 'unconfigured' | 'unchecked'

export interface ServiceConfig {
  supabaseUrl?: string
  supabaseKey?: string
  authEnabled?: boolean
  errorTrackingDsn?: string
  captchaSiteKey?: string
}

export interface ExternalService {
  id: string
  /** Technical name. Deliberately not translated — this is a diagnostics view. */
  label: string
  /** What stops working if this is unavailable. */
  purpose: string
  /** True when the product cannot do its job without it. */
  required: boolean
  /** Whether the app has what it needs to use this service at all. */
  configured: boolean
  /**
   * How to find out whether it is actually answering.
   *
   * Null means there is no honest way to check from a browser.
   */
  probe: (() => Promise<boolean>) | null
  /** Shown when there is no probe, so the screen can explain the gap. */
  checkNote?: string
}

export interface ServiceReport {
  service: ExternalService
  state: ServiceState
  /** Set when the probe threw or returned an unexpected shape. */
  detail?: string
}

/** Reads the build-time configuration. Kept separate so tests can inject it. */
export function readServiceConfig(): ServiceConfig {
  return {
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
    supabaseKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
    authEnabled: import.meta.env.VITE_SUPABASE_AUTH === 'on',
    errorTrackingDsn: import.meta.env.VITE_ERROR_TRACKING_DSN as string | undefined,
    captchaSiteKey: import.meta.env.VITE_CAPTCHA_SITE_KEY as string | undefined,
  }
}

/**
 * A probe must never hang the settings screen. Five seconds is long enough for
 * a cold start and short enough that a person does not wait.
 */
const PROBE_TIMEOUT_MS = 5000

/**
 * Probes throw when the service is not answering, and return true when it is.
 *
 * Throwing rather than returning false is deliberate: it lets checkService()
 * record *why* something failed, which is the difference between "storage is
 * down" and "storage is down because the network is unreachable". A person
 * reading the screen needs the second one.
 */

async function probeDatabase(): Promise<boolean> {
  // A paused project answers nothing, so a null verdict means it is down.
  const health = await readDatabaseHealth()
  if (health === null) throw new Error('The database did not answer.')
  return true
}

async function probeAuth(url: string): Promise<boolean> {
  const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/health`, {
    method: 'GET',
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Auth health returned ${response.status}.`)
  return true
}

async function probeStorage(): Promise<boolean> {
  if (!supabase) throw new Error('No database client is configured.')
  // Any answer at all means the service is up. A permission error is still a
  // live service refusing this caller, which is the correct answer for a
  // browser that is not an administrator. Only a thrown error — a network
  // failure — means the service itself is not answering.
  await supabase.storage.listBuckets()
  return true
}

/**
 * The registry. Order is deliberate: the things that stop people working come
 * first.
 */
export function externalServices(config: ServiceConfig = readServiceConfig()): ExternalService[] {
  const supabaseConfigured = Boolean(config.supabaseUrl && config.supabaseKey)

  return [
    {
      id: 'database',
      label: 'Supabase Database',
      purpose: 'Cases, findings, actions, receipts and the Decision Ledger.',
      required: true,
      configured: supabaseConfigured,
      probe: supabaseConfigured ? probeDatabase : null,
    },
    {
      id: 'auth',
      label: 'Supabase Auth',
      purpose: 'Signing in, sessions, and who is allowed to do what.',
      required: Boolean(config.authEnabled),
      configured: Boolean(config.authEnabled),
      probe: supabaseConfigured && config.authEnabled
        ? () => probeAuth(config.supabaseUrl as string)
        : null,
    },
    {
      id: 'storage',
      label: 'Supabase Storage',
      purpose: 'The original files people uploaded, so they can be downloaded again.',
      required: true,
      configured: supabaseConfigured,
      probe: supabaseConfigured ? probeStorage : null,
    },
    {
      id: 'email',
      label: 'Transactional email',
      purpose: 'Confirmation, invitation and password-reset messages.',
      required: true,
      // Sending happens on the server, so a browser cannot know or prove it.
      // Reported as unconfigured until an operator confirms it, which is the
      // honest answer rather than a silent pass.
      configured: false,
      probe: null,
      checkNote:
        'Sent by the server, not the browser. Confirm SMTP is set in the Supabase dashboard.',
    },
    {
      id: 'error-tracking',
      label: 'Error tracking',
      purpose: 'Tells us when something breaks for a real person.',
      required: false,
      configured: Boolean(config.errorTrackingDsn),
      probe: null,
      checkNote: 'Optional. Errors are only visible to whoever is watching the console.',
    },
    {
      id: 'captcha',
      label: 'Bot protection',
      purpose: 'Stops automated sign-ups and sign-in attempts.',
      required: false,
      configured: Boolean(config.captchaSiteKey),
      probe: null,
      checkNote: 'Optional. Without it, sign-up is open to automated abuse.',
    },
  ]
}

/** Runs one service's probe, never throwing. */
export async function checkService(service: ExternalService): Promise<ServiceReport> {
  if (!service.configured) {
    return { service, state: 'unconfigured' }
  }
  if (!service.probe) {
    return { service, state: 'unchecked' }
  }
  try {
    const reachable = await service.probe()
    return { service, state: reachable ? 'ok' : 'down' }
  } catch (error) {
    return {
      service,
      state: 'down',
      detail: error instanceof Error ? error.message : 'The check failed.',
    }
  }
}

/** Checks every service. Failures are reported, never thrown. */
export async function checkAllServices(
  config: ServiceConfig = readServiceConfig()
): Promise<ServiceReport[]> {
  const services = externalServices(config)
  return Promise.all(services.map(checkService))
}

/**
 * Whether the product can do its job at all.
 *
 * A missing optional service is not a problem. A missing required one is, and
 * saying so plainly is the point of this module.
 */
export function overallStatus(reports: ServiceReport[]): 'ok' | 'degraded' | 'down' {
  const required = reports.filter((r) => r.service.required)
  if (required.some((r) => r.state === 'down')) return 'down'
  if (required.some((r) => r.state === 'unconfigured')) return 'degraded'
  if (reports.some((r) => r.state === 'down')) return 'degraded'
  return 'ok'
}
