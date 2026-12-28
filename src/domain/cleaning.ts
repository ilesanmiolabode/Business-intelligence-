import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import type { CleaningChange, DataFile, DataHealth, DataRow } from './types'

/**
 * Upload and cleaning.
 *
 * CSV is read with PapaParse; Excel is read with SheetJS. The original file is
 * never altered — cleaning produces a list of reversible changes and a set of
 * staged rows, and every change can be undone.
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB

export type ParseError =
  | 'too-large'
  | 'bad-type'
  | 'empty'
  | 'unreadable'
  // Added for connectors, which read from somewhere other than a local file.
  | 'network'
  | 'blocked'
  | 'bad-url'

export interface ParseResult {
  ok: true
  headers: string[]
  rows: Record<string, string>[]
  kind: 'csv' | 'excel'
}
export interface ParseFailure {
  ok: false
  error: ParseError
}

export function fileKind(name: string): 'csv' | 'excel' | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.csv')) return 'csv'
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'excel'
  return null
}

/**
 * Read CSV text with PapaParse.
 *
 * Kept separate from parseCsvFile so anything that already has the text - a
 * pasted table, a fetched URL - can use the same parser and get the same
 * answers as a file upload.
 */
export function parseCsvText(text: string): ParseResult | ParseFailure {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  })
  const rows = (parsed.data ?? []).filter(
    (r) => Object.values(r).some((v) => String(v ?? '').trim() !== '')
  )
  if (rows.length === 0) return { ok: false, error: 'empty' }
  const headers = Object.keys(rows[0])
  return { ok: true, headers, rows, kind: 'csv' }
}

/** Read a CSV file with PapaParse. */
export async function parseCsvFile(file: File): Promise<ParseResult | ParseFailure> {
  return parseCsvText(await file.text())
}

/** Read an Excel file with SheetJS. */
export async function parseExcelFile(file: File): Promise<ParseResult | ParseFailure> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return { ok: false, error: 'empty' }
  const sheet = workbook.Sheets[sheetName]
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  })
  const rows = json
    .map((r) => {
      const out: Record<string, string> = {}
      for (const [k, v] of Object.entries(r)) {
        out[String(k).trim()] = v === null || v === undefined ? '' : String(v)
      }
      return out
    })
    .filter((r) => Object.values(r).some((v) => v.trim() !== ''))
  if (rows.length === 0) return { ok: false, error: 'empty' }
  const headers = Object.keys(rows[0])
  return { ok: true, headers, rows, kind: 'excel' }
}

export async function parseUploadedFile(file: File): Promise<ParseResult | ParseFailure> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: 'too-large' }
  const kind = fileKind(file.name)
  if (!kind) return { ok: false, error: 'bad-type' }
  try {
    return kind === 'csv' ? await parseCsvFile(file) : await parseExcelFile(file)
  } catch {
    return { ok: false, error: 'unreadable' }
  }
}

// ---------------------------------------------------------------- cleaning

const DATE_COLUMNS = ['work_date', 'invoice_date', 'due_date']

function isBlank(value: string | undefined): boolean {
  return value === undefined || value === null || String(value).trim() === ''
}

function looksLikeDate(value: string): boolean {
  if (isBlank(value)) return true // blank is a missing field, not a wrong date
  const d = new Date(value.trim())
  return !Number.isNaN(d.getTime())
}

/** A duplicate is two rows with the same customer, contract, work date and service. */
function rowSignature(row: Record<string, string>): string {
  return [row.customer, row.contract_id, row.work_date, row.service]
    .map((v) => String(v ?? '').trim().toLowerCase())
    .join('|')
}

export interface CleanResult {
  rows: DataRow[]
  changes: CleaningChange[]
  health: DataHealth
}

/**
 * Stage the rows and record what we changed.
 *
 * We never rewrite a value in place. Each change is listed, with what it was
 * before and after, so a person can see it and undo it.
 */
export function cleanRows(
  parsed: ParseResult,
  ctx: { caseId: string; fileId: string; appliedBy: string; appliedAt: string }
): CleanResult {
  const { headers, rows } = parsed
  const changes: CleaningChange[] = []
  const staged: DataRow[] = []
  const seen = new Map<string, number>()

  let missingFields = 0
  let dateProblems = 0
  let duplicates = 0
  const currencies = new Set<string>()

  const totalCells = rows.length * headers.length
  let filledCells = 0

  rows.forEach((row, index) => {
    const sourceRow = index + 2 // +1 for the header line, +1 for 1-based rows
    const values: Record<string, string> = {}

    for (const header of headers) {
      const raw = String(row[header] ?? '')
      if (isBlank(raw)) {
        missingFields++
      } else {
        filledCells++
      }

      let value = raw.trim()

      // Trim surrounding spaces, and record it when that changed something.
      if (value !== raw) {
        changes.push({
          id: `ch-${ctx.fileId}-${sourceRow}-${header}`,
          fileId: ctx.fileId,
          column: header,
          row: sourceRow,
          what: 'Removed spaces at the start and end',
          before: JSON.stringify(raw),
          after: JSON.stringify(value),
          appliedBy: ctx.appliedBy,
          appliedAt: ctx.appliedAt,
          undone: false,
        })
      }

      // A wrong date is left as it is, but counted and flagged for a person.
      if (DATE_COLUMNS.includes(header) && !looksLikeDate(value)) {
        dateProblems++
      }

      if (header === 'currency' && !isBlank(value)) {
        currencies.add(value.toUpperCase())
      }

      values[header] = value
    }

    // Duplicates: keep the first, flag the rest. Nothing is deleted.
    const sig = rowSignature(values)
    const firstRow = seen.get(sig)
    if (firstRow !== undefined) {
      duplicates++
      changes.push({
        id: `ch-${ctx.fileId}-${sourceRow}-duplicate`,
        fileId: ctx.fileId,
        column: 'row',
        row: sourceRow,
        what: `Looks like a repeat of row ${firstRow}. Kept as it is; a person decides.`,
        before: 'present',
        after: 'flagged',
        appliedBy: ctx.appliedBy,
        appliedAt: ctx.appliedAt,
        undone: false,
      })
    } else {
      seen.set(sig, sourceRow)
    }

    staged.push({
      id: `row-${ctx.fileId}-${sourceRow}`,
      caseId: ctx.caseId,
      fileId: ctx.fileId,
      sourceRow,
      values,
    })
  })

  const health: DataHealth = {
    rows: staged.length,
    columns: headers.length,
    completeness: totalCells === 0 ? 0 : filledCells / totalCells,
    duplicates,
    missingFields,
    dateProblems,
    mixedCurrencies: currencies.size > 1 ? currencies.size : 0,
    checkedAt: ctx.appliedAt,
  }

  return { rows: staged, changes, health }
}

/** Build the file record. Originals are always read only. */
export function buildDataFile(
  file: File,
  parsed: ParseResult,
  ctx: {
    caseId: string
    fileId: string
    uploadedBy: string
    uploadedAt: string
    health: DataHealth
  }
): DataFile {
  return {
    id: ctx.fileId,
    caseId: ctx.caseId,
    name: file.name,
    kind: parsed.kind,
    sizeBytes: file.size,
    rowCount: parsed.rows.length,
    uploadedBy: ctx.uploadedBy,
    uploadedAt: ctx.uploadedAt,
    readOnly: true,
    // A demo file exists only in the browser, so there is nothing to download.
    storagePath: null,
    health: ctx.health,
  }
}
