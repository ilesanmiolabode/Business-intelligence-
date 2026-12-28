/**
 * External data sources.
 *
 * A connector's only job is to turn somewhere else's data into the same shape a
 * file upload produces. Once it has done that, cleaning, health, findings and
 * storage all work exactly as they do for a spreadsheet — which is the point.
 * The pipeline should not care where the rows came from.
 *
 * What is honestly possible from a browser
 * ---------------------------------------
 * A browser can read a file the person chose, text they pasted, and any URL
 * whose server allows other sites to read it. That last part is not a choice we
 * get to make: a server that does not send CORS headers cannot be fetched from
 * a web page, no matter how the request is written. Sources that need a login —
 * a bank feed, a private Google Drive file — need a server-side component holding
 * a credential, and are deliberately not pretended here.
 *
 * A published Google Sheet is the exception worth having: publishing makes it
 * readable by anyone with the link, so it can be fetched directly. That covers
 * most "keep the numbers in Sheets" workflows without any OAuth.
 */

import {
  MAX_FILE_BYTES,
  parseCsvFile,
  parseCsvText,
  parseExcelFile,
  type ParseResult,
  type ParseFailure,
} from './cleaning'

/** What a connector needs in order to do its job. */
export interface ConnectorInput {
  file?: File
  text?: string
  url?: string
}

export type ConnectorId = 'file' | 'paste' | 'url' | 'sheets'

export interface Connector {
  id: ConnectorId
  label: string
  /** One sentence on what this reads, for the picker. */
  describes: string
  /** Which parts of ConnectorInput this connector needs. */
  needs: Array<keyof ConnectorInput>
  fetch(input: ConnectorInput): Promise<ParseResult | ParseFailure>
}

/** Turn any cell value into the string the cleaning pipeline expects. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    // ExcelJS-style rich text, formula results and hyperlinks all arrive as
    // objects. Take the readable part rather than "[object Object]".
    if (Array.isArray(record.richText)) {
      return record.richText.map((part) => String((part as { text?: unknown }).text ?? '')).join('')
    }
    if ('result' in record) return String(record.result ?? '')
    if ('text' in record) return String(record.text ?? '')
    return ''
  }
  return String(value)
}

/**
 * Turns a JSON array of objects into rows.
 *
 * Real APIs wrap their payload in different places, so the common shapes are
 * unwrapped rather than rejected: a bare array, or an object holding one.
 */
function jsonToRows(payload: unknown): ParseResult | ParseFailure {
  let list: unknown = payload

  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>
    const holder = ['data', 'rows', 'items', 'results', 'records'].find((key) =>
      Array.isArray(record[key])
    )
    if (holder) list = record[holder]
  }

  if (!Array.isArray(list) || list.length === 0) return { ok: false, error: 'empty' }

  const headers: string[] = []
  for (const item of list) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      for (const key of Object.keys(item as Record<string, unknown>)) {
        if (!headers.includes(key)) headers.push(key)
      }
    }
  }
  if (headers.length === 0) return { ok: false, error: 'unreadable' }

  const rows = list.map((item) => {
    const record = (item ?? {}) as Record<string, unknown>
    const out: Record<string, string> = {}
    for (const header of headers) out[header] = cellText(record[header])
    return out
  })

  return { ok: true, headers, rows, kind: 'csv' }
}

/**
 * Reads a published Google Sheet as CSV.
 *
 * Only the id and the tab are taken from the URL, and only to build the export
 * address. A sheet has to be published to the web for this to work; a private
 * one will come back empty rather than half-read.
 */
export function googleSheetExportUrl(url: string): string | null {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
  if (!match) return null
  const id = match[1]
  const gid = url.match(/[#&?]gid=(\d+)/)?.[1] ?? '0'
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`
}

/**
 * Fetches text from a URL.
 *
 * A failure is reported as "blocked" rather than "network" when the request
 * never got an answer at all, because in a browser that almost always means the
 * server refused to let another site read it. Saying which is which is the
 * difference between a person retrying and a person giving up.
 */
async function fetchText(url: string): Promise<{ ok: true; text: string } | { ok: false }> {
  let response: Response
  try {
    response = await fetch(url, { method: 'GET', redirect: 'follow' })
  } catch {
    return { ok: false }
  }
  if (!response.ok) return { ok: false }

  const text = await response.text()
  if (text.length > MAX_FILE_BYTES) return { ok: false }
  return { ok: true, text }
}

const fileConnector: Connector = {
  id: 'file',
  label: 'A file on this device',
  describes: 'A CSV or Excel file you already have.',
  needs: ['file'],
  async fetch({ file }) {
    if (!file) return { ok: false, error: 'bad-type' }
    return parseCsvFile(file).then(async (csv) => {
      if (csv.ok || file.name.toLowerCase().endsWith('.csv')) return csv
      return parseExcelFile(file)
    })
  },
}

const pasteConnector: Connector = {
  id: 'paste',
  label: 'A pasted table',
  describes: 'Rows copied out of a spreadsheet or an email.',
  needs: ['text'],
  fetch({ text }) {
    if (!text || text.trim() === '') return Promise.resolve({ ok: false, error: 'empty' })
    return Promise.resolve(parseCsvText(text))
  },
}

const urlConnector: Connector = {
  id: 'url',
  label: 'A link to a file or a feed',
  describes: 'A CSV, an Excel file, or a JSON feed at a public address.',
  needs: ['url'],
  async fetch({ url }) {
    if (!url) return { ok: false, error: 'bad-url' }
    const lower = url.toLowerCase()

    if (lower.includes('.xlsx') || lower.includes('.xls')) {
      // Excel cannot be read as text, so it goes through the file reader.
      const response = await fetch(url).catch(() => null)
      if (!response || !response.ok) return { ok: false, error: 'blocked' }
      const blob = await response.blob()
      return parseExcelFile(new File([blob], 'download.xlsx', { type: blob.type }))
    }

    const result = await fetchText(url)
    if (!result.ok) return { ok: false, error: 'blocked' }

    if (lower.includes('.json') || result.text.trimStart().startsWith('[') || result.text.trimStart().startsWith('{')) {
      try {
        return jsonToRows(JSON.parse(result.text))
      } catch {
        return { ok: false, error: 'unreadable' }
      }
    }
    return parseCsvText(result.text)
  },
}

const sheetsConnector: Connector = {
  id: 'sheets',
  label: 'A published Google Sheet',
  describes: 'A Google Sheet shared with anyone who has the link.',
  needs: ['url'],
  async fetch({ url }) {
    if (!url) return { ok: false, error: 'bad-url' }
    const exportUrl = googleSheetExportUrl(url)
    if (!exportUrl) return { ok: false, error: 'bad-url' }

    const result = await fetchText(exportUrl)
    if (!result.ok) {
      // A private sheet and an unpublished one both fail here. Saying so
      // plainly is more useful than a stack trace.
      return { ok: false, error: 'blocked' }
    }
    return parseCsvText(result.text)
  },
}

/** Every connector, in the order they should be offered. */
export const connectors: Connector[] = [
  fileConnector,
  sheetsConnector,
  urlConnector,
  pasteConnector,
]

export function getConnector(id: ConnectorId): Connector | undefined {
  return connectors.find((c) => c.id === id)
}

/**
 * Reads from a connector, never throwing.
 *
 * A connector that throws is a bug in the connector, not something a person
 * should see as a crash. Anything unexpected becomes a plain "could not read
 * it" so the screen can say so and let them try another source.
 */
export async function fetchFromConnector(
  id: ConnectorId,
  input: ConnectorInput
): Promise<ParseResult | ParseFailure> {
  const connector = getConnector(id)
  if (!connector) return { ok: false, error: 'bad-type' }

  for (const need of connector.needs) {
    if (input[need] === undefined) return { ok: false, error: 'bad-type' }
  }

  try {
    return await connector.fetch(input)
  } catch {
    return { ok: false, error: 'unreadable' }
  }
}
