import { describe, expect, it } from 'vitest'
import { emptyPlan, mergeEntries, mortgageSummary, parseImport, savingsSummary } from './finance'

describe('savings goals', () => {
  it('separates the cash deposit from the purchase price', () => {
    const plan = emptyPlan()
    plan.entries = [{ id: 'first', date: '2025-01-01', balance: 48000, note: '' }]
    const summary = savingsSummary(plan)
    expect(summary.deposit).toBe(120000)
    expect(summary.remaining).toBe(72000)
    expect(summary.depositProgress).toBe(40)
    expect(summary.totalProgress).toBe(16)
    expect(summary.depositDate).toBeNull()
  })
  it('projects only from enough dated history and updates after editing', () => {
    const plan = emptyPlan()
    plan.entries = [
      { id: 'a', date: '2025-01-01', balance: 10000, note: '' },
      { id: 'b', date: '2025-02-01', balance: 12000, note: '' },
      { id: 'c', date: '2025-04-01', balance: 16000, note: '' },
    ]
    const asOf = new Date('2025-04-01T12:00:00')
    const original = savingsSummary(plan, asOf)
    expect(original.monthly).toBeCloseTo(2029.1667)
    expect(original.depositDate).not.toBeNull()
    const stale = savingsSummary(plan, new Date('2025-07-01T12:00:00'))
    expect(stale.stale).toBe(true)
    expect(stale.depositDate).toBeNull()
    plan.entries[2].balance = 10000
    expect(savingsSummary(plan, asOf).depositDate).toBeNull()
    plan.entries[2].balance = 9000
    expect(savingsSummary(plan, asOf).depositDate).toBeNull()
  })
  it('sorts history without mutating it and caps achieved progress', () => {
    const plan = emptyPlan()
    plan.entries = [
      { id: 'new', date: '2025-04-01', balance: 350000, note: '' },
      { id: 'old', date: '2025-01-01', balance: 100, note: '' },
    ]
    const summary = savingsSummary(plan)
    expect(plan.entries[0].id).toBe('new')
    expect(summary.balance).toBe(350000)
    expect(summary.remaining).toBe(0)
    expect(summary.totalProgress).toBe(100)
  })
})

describe('mortgage amortization', () => {
  it('calculates a fixed-rate amortizing mortgage', () => {
    const loan = mortgageSummary(180000, 3.5, 25)
    expect(loan.payment).toBeCloseTo(901.12243, 2)
    expect(loan.months).toBe(300)
    expect(loan.totalInterest).toBeCloseTo(90336.73039, 2)
    expect(loan.schedule.at(-1)?.balance).toBeCloseTo(0, 2)
  })
  it('supports zero interest, zero principal, and extra payments', () => {
    const zero = mortgageSummary(120000, 0, 10)
    expect(zero.payment).toBe(1000)
    expect(zero.totalInterest).toBe(0)
    expect(mortgageSummary(0, 3.5, 25).months).toBe(0)
    const extra = mortgageSummary(180000, 3.5, 25, 200)
    expect(extra.months).toBeLessThan(300)
    expect(extra.interestSaved).toBeGreaterThan(15000)
    expect(() => mortgageSummary(-1, 3.5, 25)).toThrow()
  })
})

describe('import validation', () => {
  it('round trips a plan and rejects bad data', () => {
    const plan = emptyPlan()
    expect(parseImport(JSON.stringify(plan))).toEqual(plan)
    expect(() => parseImport('{')).toThrow()
    expect(() =>
      parseImport(JSON.stringify({ ...plan, goal: { ...plan.goal, depositPercent: 0 } })),
    ).toThrow()
    plan.entries = [{ id: 'a', date: '2025-02-30', balance: -5, note: '' }]
    expect(() => parseImport(JSON.stringify(plan))).toThrow()
    plan.entries = Array(2).fill({ id: 'a', date: '2025-01-01', balance: 100, note: '' })
    expect(() => parseImport(JSON.stringify(plan))).toThrow()
    plan.entries = [{ id: 'a', date: '2099-01-01', balance: 100, note: '' }]
    expect(() => parseImport(JSON.stringify(plan))).toThrow()
  })
})

describe('mergeEntries', () => {
  it('replaces entries on matching dates and keeps the original id', () => {
    const existing = [
      { id: 'keep', date: '2025-01-01', balance: 100, note: 'old' },
      { id: 'untouched', date: '2025-02-01', balance: 200, note: '' },
    ]
    const imported = [{ id: 'new-id', date: '2025-01-01', balance: 150, note: 'imported' }]
    const merged = mergeEntries(existing, imported)
    expect(merged).toEqual([
      { id: 'keep', date: '2025-01-01', balance: 150, note: 'imported' },
      { id: 'untouched', date: '2025-02-01', balance: 200, note: '' },
    ])
  })
  it('adds entries on new dates and sorts the result', () => {
    const existing = [{ id: 'a', date: '2025-03-01', balance: 100, note: '' }]
    const imported = [{ id: 'b', date: '2025-01-01', balance: 50, note: '' }]
    expect(mergeEntries(existing, imported).map((entry) => entry.date)).toEqual([
      '2025-01-01',
      '2025-03-01',
    ])
  })
})
