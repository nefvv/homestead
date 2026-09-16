import {
  addDays,
  addMonths,
  differenceInDays,
  format,
  isValid,
  parseISO,
  startOfMonth,
} from 'date-fns'
import { pmt } from 'financial'
import { z } from 'zod'

export const today = () => format(new Date(), 'yyyy-MM-dd')
const amount = z.number().finite().min(0).max(1_000_000_000)
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = parseISO(value)
    return isValid(parsed) && format(parsed, 'yyyy-MM-dd') === value && value <= today()
  }, 'Choose a valid date that is not in the future.')

export const entrySchema = z.object({
  id: z.string().min(1).max(100),
  date,
  balance: amount,
  note: z.string().max(250),
})

export const planSchema = z.object({
  version: z.literal(1),
  goal: z.object({
    name: z.string().trim().min(1).max(60),
    price: amount.refine((value) => value > 0, 'Enter a price above zero.'),
    depositPercent: z.number().min(1).max(100),
    currency: z.enum(['EUR', 'USD', 'GBP']),
  }),
  mortgage: z.object({
    interestRate: z.number().min(0).max(30),
    years: z.number().int().min(1).max(50),
    extraMonthly: amount,
  }),
  entries: z
    .array(entrySchema)
    .max(5000)
    .superRefine((entries, context) => {
      if (new Set(entries.map((entry) => entry.date)).size !== entries.length) {
        context.addIssue({ code: 'custom', message: 'Only one balance is allowed per date.' })
      }
      if (new Set(entries.map((entry) => entry.id)).size !== entries.length) {
        context.addIssue({ code: 'custom', message: 'Balance IDs must be unique.' })
      }
    }),
})

export type Plan = z.infer<typeof planSchema>
export type Entry = z.infer<typeof entrySchema>

export function emptyPlan(): Plan {
  return {
    version: 1,
    goal: { name: 'My first home', price: 300000, depositPercent: 40, currency: 'EUR' },
    mortgage: { interestRate: 3.5, years: 25, extraMonthly: 0 },
    entries: [],
  }
}

export function demoPlan(): Plan {
  const balances = [21600, 24500, 28000, 31000, 34300, 37500, 41600, 44700, 48600]
  const plan = emptyPlan()
  plan.entries = balances.map((balance, index) => ({
    id: `sample-${index}`,
    date:
      index === balances.length - 1
        ? today()
        : format(addMonths(startOfMonth(new Date()), index - 8), 'yyyy-MM-dd'),
    balance,
    note: index === balances.length - 1 ? 'Monthly savings + a little extra' : 'Monthly savings',
  }))
  return plan
}

export function sortedEntries(entries: Entry[]) {
  return [...entries].sort((first, second) => first.date.localeCompare(second.date))
}

/**
 * Merges imported entries into an existing list, one balance per date.
 * An imported entry replaces any existing entry on the same date (keeping
 * that entry's id), and is otherwise added as a new entry.
 */
export function mergeEntries(existing: Entry[], imported: Entry[]): Entry[] {
  const byDate = new Map(existing.map((entry) => [entry.date, entry]))
  for (const entry of imported) {
    const prior = byDate.get(entry.date)
    byDate.set(entry.date, prior ? { ...entry, id: prior.id } : entry)
  }
  return sortedEntries([...byDate.values()])
}

export function savingsSummary(plan: Plan, asOf = new Date()) {
  const entries = sortedEntries(plan.entries)
  const latest = entries.at(-1)
  const balance = latest?.balance ?? 0
  const stale = !!latest && differenceInDays(asOf, parseISO(latest.date)) > 60
  const deposit = (plan.goal.price * plan.goal.depositPercent) / 100
  const recent = entries.filter(
    (entry) => latest && differenceInDays(parseISO(latest.date), parseISO(entry.date)) <= 183,
  )
  const days =
    recent.length > 1
      ? differenceInDays(parseISO(recent.at(-1)!.date), parseISO(recent[0].date))
      : 0
  const monthly =
    days >= 60 && recent.length >= 3 ? ((balance - recent[0].balance) / days) * (365.25 / 12) : null
  const estimate = (target: number) => {
    if (!latest) return null
    if (balance >= target) return parseISO(latest.date)
    if (stale || !monthly || monthly <= 0) return null
    const daysRemaining = Math.ceil(((target - balance) / monthly) * (365.25 / 12))
    if (daysRemaining > 36525) return null
    return addDays(parseISO(latest.date), daysRemaining)
  }
  return {
    entries,
    balance,
    deposit,
    monthly,
    stale,
    remaining: Math.max(0, deposit - balance),
    depositProgress: Math.min(100, (balance / deposit) * 100),
    totalProgress: Math.min(100, (balance / plan.goal.price) * 100),
    depositDate: estimate(deposit),
    purchaseDate: estimate(plan.goal.price),
    latestChange: entries.length > 1 ? balance - entries.at(-2)!.balance : null,
  }
}

export function mortgageSummary(
  principal: number,
  annualRate: number,
  years: number,
  extraMonthly = 0,
) {
  if (
    ![principal, annualRate, years, extraMonthly].every(Number.isFinite) ||
    principal < 0 ||
    annualRate < 0 ||
    annualRate > 30 ||
    years < 1 ||
    years > 50 ||
    !Number.isInteger(years) ||
    extraMonthly < 0
  ) {
    throw new Error('Invalid mortgage inputs.')
  }
  if (principal === 0)
    return { payment: 0, totalInterest: 0, totalPaid: 0, months: 0, schedule: [], interestSaved: 0 }
  const rate = annualRate / 1200
  const payment = rate === 0 ? principal / (years * 12) : -pmt(rate, years * 12, principal)
  let balance = principal
  let totalInterest = 0
  let months = 0
  const schedule = [{ year: 0, balance: principal, interest: 0, principal: 0 }]
  while (balance > 0.005 && months < years * 12) {
    const interest = balance * rate
    const repayment = Math.min(balance, payment + extraMonthly - interest)
    totalInterest += interest
    balance = Math.max(0, balance - repayment)
    months += 1
    if (months % 12 === 0 || balance <= 0.005) {
      schedule.push({
        year: months / 12,
        balance,
        interest: totalInterest,
        principal: principal - balance,
      })
    }
  }
  return {
    payment,
    totalInterest,
    totalPaid: principal + totalInterest,
    months,
    schedule,
    interestSaved: Math.max(0, payment * years * 12 - principal - totalInterest),
  }
}

export function formatMoney(
  value: number,
  currency: Plan['goal']['currency'],
  compact = false,
  locale = 'en-IE',
) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
    ...(compact ? { notation: 'compact' } : {}),
  }).format(value)
}

export function parseImport(text: string): Plan {
  if (new TextEncoder().encode(text).length > 2_000_000)
    throw new Error('Choose a file smaller than 2 MB.')
  const result = planSchema.safeParse(JSON.parse(text))
  if (!result.success)
    throw new Error(result.error.issues[0]?.message ?? 'This file does not contain a valid plan.')
  return result.data
}
