import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * External data sources.
 *
 * The contract that matters: every connector produces the same shape a file
 * upload produces, so cleaning, health, findings and storage do not need to know
 * where the rows came from. If a connector returns anything else, the rest of
 * the app breaks in a way that is hard to trace back to this file.
 *
 * The other thing these tests pin is honesty about failure. A browser cannot
 * fetch a URL whose server refuses cross-origin reads, and pretending otherwise
 * would send a person retrying something that can never work.
 */

import {
  connectors,
  fetchFromConnector,
  getConnector,
  googleSheetExportUrl,
  type ConnectorId,
} from './connectors'

const okCsv = (body: string) => ({
  ok: true,
  status: 200,
  text: async () => body,
})

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const fetchMock = () => globalThis.fetch as unknown as ReturnType<typeof vi.fn>

describe('the registry', () => {
  it('offers every source a person can realistically have', () => {
    expect(connectors.map((c) => c.id)).toEqual(['file', 'sheets', 'url', 'paste'])
  })

  it('says what each source is for, in words a person can read', () => {
    for (const connector of connectors) {
      expect(connector.describes.length).toBeGreaterThan(10)
      expect(connector.label.length).toBeGreaterThan(3)
    }
  })

  it('declares what each source needs, so the UI knows what to ask for', () => {
    expect(getConnector('file')?.needs).toEqual(['file'])
    expect(getConnector('paste')?.needs).toEqual(['text'])
    expect(getConnector('url')?.needs).toEqual(['url'])
    expect(getConnector('sheets')?.needs).toEqual(['url'])
  })
})

describe('reading a published Google Sheet', () => {
  it('builds the export address from a normal sheet link', () => {
    expect(
      googleSheetExportUrl('https://docs.google.com/spreadsheets/d/ABC123/edit#gid=0')
    ).toBe('https://docs.google.com/spreadsheets/d/ABC123/export?format=csv&gid=0')
  })

  it('keeps the tab that was open, rather than always reading the first', () => {
    const url = googleSheetExportUrl('https://docs.google.com/spreadsheets/d/ABC123/edit#gid=987654')
    expect(url).toContain('gid=987654')
  })

  it('reads the first tab when the link does not name one', () => {
    expect(googleSheetExportUrl('https://docs.google.com/spreadsheets/d/ABC123/edit')).toContain(
      'gid=0'
    )
  })

  it('refuses a link that is not a spreadsheet', () => {
    expect(googleSheetExportUrl('https://example.com/some/other/page')).toBeNull()
  })

  it('reads the sheet and produces the same shape as a file upload', async () => {
    fetchMock().mockResolvedValue(okCsv('customer,amount\nAcme,100\nBeta,200'))

    const result = await fetchFromConnector('sheets', {
      url: 'https://docs.google.com/spreadsheets/d/ABC123/edit',
    })

    expect(result).toEqual({
      ok: true,
      headers: ['customer', 'amount'],
      rows: [
        { customer: 'Acme', amount: '100' },
        { customer: 'Beta', amount: '200' },
      ],
      kind: 'csv',
    })
    // It must ask for the CSV export, not the HTML page.
    expect(fetchMock().mock.calls[0][0]).toContain('/export?format=csv')
  })

  it('says the sheet could not be read when it is private or unpublished', async () => {
    fetchMock().mockResolvedValue({ ok: false, status: 401, text: async () => '' })

    const result = await fetchFromConnector('sheets', {
      url: 'https://docs.google.com/spreadsheets/d/ABC123/edit',
    })

    expect(result).toEqual({ ok: false, error: 'blocked' })
  })

  it('refuses a link that is not a spreadsheet at all', async () => {
    const result = await fetchFromConnector('sheets', { url: 'https://example.com/not-a-sheet' })

    expect(result).toEqual({ ok: false, error: 'bad-url' })
  })
})

describe('reading a link', () => {
  it('reads a CSV from a URL', async () => {
    fetchMock().mockResolvedValue(okCsv('customer,amount\nAcme,100'))

    const result = await fetchFromConnector('url', { url: 'https://example.com/data.csv' })

    expect(result).toEqual({
      ok: true,
      headers: ['customer', 'amount'],
      rows: [{ customer: 'Acme', amount: '100' }],
      kind: 'csv',
    })
  })

  it('reads a JSON array, taking the union of keys as columns', async () => {
    fetchMock().mockResolvedValue(okCsv('[{"a":"1"},{"a":"2","b":"3"}]'))

    const result = await fetchFromConnector('url', { url: 'https://example.com/data.json' })

    expect(result).toEqual({
      ok: true,
      headers: ['a', 'b'],
      rows: [
        { a: '1', b: '' },
        { a: '2', b: '3' },
      ],
      kind: 'csv',
    })
  })

  it('unwraps the array real APIs hide inside an object', async () => {
    fetchMock().mockResolvedValue(okCsv('{"data":[{"a":"1"}]}'))

    const result = await fetchFromConnector('url', { url: 'https://example.com/api' })

    expect(result).toEqual({
      ok: true,
      headers: ['a'],
      rows: [{ a: '1' }],
      kind: 'csv',
    })
  })

  it('says blocked rather than network when the fetch never got an answer', async () => {
    // In a browser this is almost always CORS. Saying "network" would send a
    // person retrying something that can never work.
    fetchMock().mockRejectedValue(new TypeError('Failed to fetch'))

    const result = await fetchFromConnector('url', { url: 'https://example.com/data.csv' })

    expect(result).toEqual({ ok: false, error: 'blocked' })
  })

  it('says blocked when the server answers but refuses', async () => {
    fetchMock().mockResolvedValue({ ok: false, status: 403, text: async () => '' })

    const result = await fetchFromConnector('url', { url: 'https://example.com/data.csv' })

    expect(result).toEqual({ ok: false, error: 'blocked' })
  })

  it('refuses an empty address', async () => {
    const result = await fetchFromConnector('url', { url: '' })

    expect(result).toEqual({ ok: false, error: 'bad-url' })
  })
})

describe('reading a pasted table', () => {
  it('parses rows pasted out of a spreadsheet', async () => {
    const result = await fetchFromConnector('paste', { text: 'customer,amount\nAcme,100' })

    expect(result).toEqual({
      ok: true,
      headers: ['customer', 'amount'],
      rows: [{ customer: 'Acme', amount: '100' }],
      kind: 'csv',
    })
  })

  it('says empty rather than inventing rows', async () => {
    const result = await fetchFromConnector('paste', { text: '   ' })

    expect(result).toEqual({ ok: false, error: 'empty' })
  })
})

describe('asking for a source', () => {
  it('refuses a source that does not exist', async () => {
    const result = await fetchFromConnector('nope' as ConnectorId, {})

    expect(result).toEqual({ ok: false, error: 'bad-type' })
  })

  it('refuses when the source needs something the person did not give', async () => {
    // The sheet connector needs a URL; asking for it without one must not
    // silently fetch something.
    const result = await fetchFromConnector('sheets', {})

    expect(result).toEqual({ ok: false, error: 'bad-type' })
    expect(fetchMock()).not.toHaveBeenCalled()
  })

  it('never throws, even when a connector blows up', async () => {
    fetchMock().mockRejectedValue(new Error('unexpected'))

    const result = await fetchFromConnector('url', { url: 'https://example.com/data.csv' })

    expect(result.ok).toBe(false)
  })
})
