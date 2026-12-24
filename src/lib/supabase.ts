import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * The Supabase client.
 *
 * It is created only when the project URL and publishable key are present, so
 * the app still runs on sample data when no database is configured. The
 * publishable key is safe in the browser: every table is protected by row level
 * security, and the secret key is never shipped to the client.
 */

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key)

export const supabase: SupabaseClient | null =
  supabaseConfigured ? createClient(url as string, key as string) : null

export interface DatabaseHealth {
  last_check: string | null
  hours_since_check: number | null
  checks_recorded: number
  healthy: boolean
  verdict: string
}

/** Asks the database whether it is awake and being checked daily. */
export async function readDatabaseHealth(): Promise<DatabaseHealth | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('database_health')
  if (error) return null
  const row = Array.isArray(data) ? data[0] : data
  return (row as DatabaseHealth) ?? null
}
