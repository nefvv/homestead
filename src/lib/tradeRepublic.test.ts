import { describe, expect, it } from 'vitest'
import { parseTradeRepublicCsv } from './tradeRepublic'

const header =
  'datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code'

function csv(rows: string[]) {
  return [header, ...rows].join('\n')
}

describe('parseTradeRepublicCsv', () => {
  it('turns deposits, trades, and spending into daily balances', () => {
    const result = parseTradeRepublicCsv(
      csv([
        '2024-06-03T15:49:22Z,2024-06-03,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,700.00,,,EUR,,,,,tx1,,,,',
        // A buy's principal is cost-neutral; only its fee changes the tracked balance.
        '2024-06-03T20:11:02Z,2024-06-03,DEFAULT,TRADING,BUY,FUND,Fund,IE00,7,91.48,-640.33,-1.00,,EUR,,,,,tx2,,,,',
        '2024-06-29T08:38:56Z,2024-06-29,DEFAULT,CASH,CARD_TRANSACTION,,Shop,,,,-1.04,,,EUR,,,,,tx3,,,,',
        '2024-07-01T09:16:40Z,2024-07-01,DEFAULT,CASH,INTEREST_PAYMENT,,,,,,0.23,,-0.06,EUR,,,,,tx4,,,,',
      ]),
    )
    expect(result.entries).toEqual([
      { id: expect.any(String), date: '2024-06-03', balance: 699, note: 'Imported from Trade Republic' },
      { id: expect.any(String), date: '2024-06-29', balance: 697.96, note: 'Imported from Trade Republic' },
      { id: expect.any(String), date: '2024-07-01', balance: 698.13, note: 'Imported from Trade Republic' },
    ])
    expect(result.transactionCount).toBe(4)
    expect(result.skippedCount).toBe(0)
    expect(result.from).toBe('2024-06-03')
    expect(result.to).toBe('2024-07-01')
    expect(result.latestBalance).toBe(698.13)
    expect(result.currencies).toEqual(['EUR'])
  })

  it('counts a sale in full, unlike a buy', () => {
    const result = parseTradeRepublicCsv(
      csv([
        '2024-06-03T15:49:22Z,2024-06-03,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,1000.00,,,EUR,,,,,tx1,,,,',
        '2024-06-04T15:49:22Z,2024-06-04,DEFAULT,TRADING,BUY,FUND,Fund,IE00,10,10.00,-100.00,,,EUR,,,,,tx2,,,,',
        '2024-06-05T15:49:22Z,2024-06-05,DEFAULT,TRADING,SELL,FUND,Fund,IE00,10,12.00,120.00,-1.00,,EUR,,,,,tx3,,,,',
      ]),
    )
    // Deposit 1000, buy is cost-neutral (still 1000), sale adds its full proceeds minus fee.
    expect(result.latestBalance).toBe(1119)
  })

  it('collapses same-day rows into one balance using the last computed value', () => {
    const result = parseTradeRepublicCsv(
      csv([
        '2024-06-03T08:00:00Z,2024-06-03,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,100.00,,,EUR,,,,,tx1,,,,',
        '2024-06-03T20:00:00Z,2024-06-03,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,50.00,,,EUR,,,,,tx2,,,,',
      ]),
    )
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0].balance).toBe(150)
  })

  it('applies an optional starting balance', () => {
    const result = parseTradeRepublicCsv(
      csv(['2024-06-03T08:00:00Z,2024-06-03,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,50.00,,,EUR,,,,,tx1,,,,']),
      { startingBalance: 1000 },
    )
    expect(result.entries[0].balance).toBe(1050)
  })

  it('skips unreadable rows instead of failing the whole import', () => {
    const result = parseTradeRepublicCsv(
      csv([
        '2024-06-03T08:00:00Z,2024-06-03,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,100.00,,,EUR,,,,,tx1,,,,',
        ',not-a-date,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,50.00,,,EUR,,,,,tx2,,,,',
      ]),
    )
    expect(result.skippedCount).toBe(1)
    expect(result.transactionCount).toBe(1)
    expect(result.entries).toHaveLength(1)
  })

  it('rejects a balance that goes negative', () => {
    expect(() =>
      parseTradeRepublicCsv(
        csv(['2024-06-03T08:00:00Z,2024-06-03,DEFAULT,CASH,CARD_TRANSACTION,,Shop,,,,-50.00,,,EUR,,,,,tx1,,,,']),
      ),
    ).toThrow('negative')
  })

  it('rejects files that are not a Trade Republic export', () => {
    expect(() => parseTradeRepublicCsv('a,b,c\n1,2,3')).toThrow('does not look like')
    expect(() => parseTradeRepublicCsv(header)).toThrow('no transactions')
  })

  it('handles quoted fields containing commas', () => {
    const result = parseTradeRepublicCsv(
      csv([
        '2024-06-20T13:00:00Z,2024-06-20,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,10.00,,,EUR,,,,,tx1,,,,',
        '2024-06-21T13:12:00Z,2024-06-21,DEFAULT,TRADING,BUY,FUND,"MSCI EM Asia EUR (Acc)",LU16,8,37.4,-299.16,-1.00,,EUR,,,,"Buy trade, quantity: 8",tx2,,,,',
      ]),
    )
    expect(result.transactionCount).toBe(2)
    expect(result.entries.map((entry) => entry.balance)).toEqual([10, 9])
  })
})
