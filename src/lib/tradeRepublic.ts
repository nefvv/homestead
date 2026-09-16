import { entrySchema, type Entry } from './finance'

// Turns a Trade Republic "transaction report" CSV export into the daily
// total-balance snapshots Homestead tracks. The export is a transaction
// log (deposits, trades, card spending, interest, fees...), not a balance
// history, and it carries no daily market valuations - so a BUY trade's
// principal is treated as a cost-neutral swap of cash for an asset (only
// its fee/tax changes the tracked total) rather than a drop in savings.
// Every other row (deposits, withdrawals, card spending, interest,
// saveback, and SELL proceeds) is counted in full.

const MAX_BYTES = 8_000_000
const requiredColumns = ['date', 'category', 'type', 'amount', 'fee', 'tax', 'currency'] as const

export interface TradeRepublicImportResult {
  entries: Entry[]
  transactionCount: number
  skippedCount: number
  from: string
  to: string
  latestBalance: number
  currencies: string[]
}

export interface TradeRepublicImportOptions {
  startingBalance?: number
  note?: string
}

export function parseTradeRepublicCsv(
  text: string,
  { startingBalance = 0, note = 'Imported from Trade Republic' }: TradeRepublicImportOptions = {},
): TradeRepublicImportResult {
  if (new TextEncoder().encode(text).length > MAX_BYTES)
    throw new Error('Choose a file smaller than 8 MB.')
  if (!Number.isFinite(startingBalance) || startingBalance < 0)
    throw new Error('Enter a starting balance of 0 or more.')

  const rows = parseCsvRows(text)
  if (rows.length < 2) throw new Error('This file has no transactions to import.')

  const header = rows[0].map((value) => value.trim().toLowerCase())
  const columns: Record<string, number> = {}
  header.forEach((name, position) => {
    columns[name] = position
  })
  if (!requiredColumns.every((column) => column in columns))
    throw new Error('This does not look like a Trade Republic transaction export.')
  const datetimeColumn = columns.datetime

  type Row = { date: string; order: string; delta: number }
  const parsed: Row[] = []
  const currencies = new Set<string>()
  let skippedCount = 0

  for (let index = 1; index < rows.length; index += 1) {
    const cells = rows[index]
    const date = (cells[columns.date] ?? '').trim()
    const datetime = datetimeColumn === undefined ? '' : (cells[datetimeColumn] ?? '').trim()
    const category = (cells[columns.category] ?? '').trim().toUpperCase()
    const type = (cells[columns.type] ?? '').trim().toUpperCase()
    const currency = (cells[columns.currency] ?? '').trim().toUpperCase()
    const amount = toNumber(cells[columns.amount])
    const fee = toNumber(cells[columns.fee])
    const tax = toNumber(cells[columns.tax])

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || amount === null || fee === null || tax === null) {
      skippedCount += 1
      continue
    }
    if (currency) currencies.add(currency)

    const isBuyPrincipal = category === 'TRADING' && type === 'BUY'
    const delta = isBuyPrincipal ? fee + tax : amount + fee + tax
    parsed.push({ date, order: datetime || date, delta })
  }
  if (parsed.length === 0) throw new Error('No rows in this file could be turned into a balance.')

  parsed.sort((first, second) => first.order.localeCompare(second.order))

  const byDate = new Map<string, number>()
  let running = startingBalance
  for (const row of parsed) {
    running = Math.round((running + row.delta) * 100) / 100
    if (running < 0)
      throw new Error(
        `The computed balance goes negative on ${row.date}. Increase the starting balance and try again.`,
      )
    byDate.set(row.date, running)
  }

  const dates = [...byDate.keys()].sort()
  const entries: Entry[] = dates.map((date) => ({
    id: crypto.randomUUID(),
    date,
    balance: byDate.get(date)!,
    note,
  }))
  if (entries.length > 5000)
    throw new Error('This file computes more than 5000 balance days. Import a shorter date range.')
  entries.forEach((entry) => entrySchema.parse(entry))

  return {
    entries,
    transactionCount: parsed.length,
    skippedCount,
    from: dates[0],
    to: dates.at(-1)!,
    latestBalance: entries.at(-1)!.balance,
    currencies: [...currencies],
  }
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined) return 0
  const trimmed = value.trim()
  if (trimmed === '') return 0
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

/** A small RFC 4180-style CSV tokenizer: handles quoted fields, escaped
 * `""` quotes, and commas or newlines inside quoted fields. */
function parseCsvRows(text: string): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }
    if (char === '"') inQuotes = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\r') {
      // Ignore; a following \n (or end of input) terminates the row.
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((candidate) => candidate.some((value) => value.trim() !== ''))
}
