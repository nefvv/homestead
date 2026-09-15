import { useState } from 'react'
import { addMonths, differenceInMonths, format, isBefore, parseISO, subMonths } from 'date-fns'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Download,
  Ellipsis,
  House,
  Landmark,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react'
import {
  formatMoney,
  mortgageSummary,
  savingsSummary,
  today,
  type Entry,
  type Plan,
} from '../lib/finance'
import { FormError, Progress } from './ui'

type ViewProps = {
  plan: Plan
  onAdd: () => void
  onEdit: (entry: Entry) => void
  onDelete: (entry: Entry) => void
}

function BalanceRows({
  entries,
  currency,
  onEdit,
  onDelete,
}: {
  entries: Entry[]
  currency: Plan['goal']['currency']
  onEdit: (entry: Entry) => void
  onDelete?: (entry: Entry) => void
}) {
  return (
    <div className="table-scroll">
      <table className="balance-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Note</th>
            <th className="numeric">Total balance</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td>
                <span className="date-cell">
                  <span className="transaction-icon">
                    <ArrowDownLeft size={16} />
                  </span>
                  {format(parseISO(entry.date), 'dd MMM yyyy')}
                </span>
              </td>
              <td className="note-cell">{entry.note || 'Balance update'}</td>
              <td className="numeric balance-value">{formatMoney(entry.balance, currency)}</td>
              <td>
                <div className="row-actions">
                  <button
                    className="icon-button"
                    title={`Edit balance from ${entry.date}`}
                    aria-label={`Edit balance from ${entry.date}`}
                    onClick={() => onEdit(entry)}
                  >
                    <Pencil size={15} />
                  </button>
                  {onDelete && (
                    <button
                      className="icon-button danger-icon"
                      title={`Delete balance from ${entry.date}`}
                      aria-label={`Delete balance from ${entry.date}`}
                      onClick={() => onDelete(entry)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SavingsChart({ plan }: { plan: Plan }) {
  const [range, setRange] = useState<'6M' | '1Y' | 'All'>('1Y')
  const [projection, setProjection] = useState(false)
  const summary = savingsSummary(plan)
  const last = summary.entries.at(-1)
  const cutoff =
    range === 'All'
      ? null
      : subMonths(last ? parseISO(last.date) : new Date(), range === '6M' ? 6 : 12)
  const entries = summary.entries.filter((entry) => !cutoff || parseISO(entry.date) >= cutoff)
  const data: { time: number; savings?: number; projected?: number }[] = entries.map((entry) => ({
    time: parseISO(entry.date).getTime(),
    savings: entry.balance,
  }))
  const canProject =
    summary.depositDate && summary.remaining > 0 && summary.monthly && summary.monthly > 0
  if (projection && canProject && data.length) {
    const lastPoint = data.at(-1)!
    lastPoint.projected = summary.balance
    const destination = summary.depositDate!.getTime()
    for (let step = 1; step <= 12; step += 1) {
      data.push({
        time: lastPoint.time + ((destination - lastPoint.time) * step) / 12,
        projected: summary.balance + (summary.remaining * step) / 12,
      })
    }
  }
  return (
    <section className="savings-section" aria-labelledby="savings-heading">
      <div className="section-heading">
        <div>
          <h2 id="savings-heading">Savings over time</h2>
          <p>Your balance, one step at a time.</p>
        </div>
        <div className="segmented" aria-label="Chart time range">
          {(['6M', '1Y', 'All'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={range === value}
              className={range === value ? 'selected' : ''}
              onClick={() => setRange(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-dot green" />
          Savings balance
        </span>
        <label className="switch-label">
          <input
            type="checkbox"
            checked={projection}
            disabled={!canProject}
            onChange={(event) => setProjection(event.target.checked)}
          />
          <span className="switch" />
          Projection
        </label>
      </div>
      {data.length ? (
        <div
          className="savings-chart"
          role="img"
          aria-label={`Savings history: latest balance ${formatMoney(summary.balance, plan.goal.currency)}. ${projection && canProject ? `Projected deposit date ${format(summary.depositDate!, 'MMMM yyyy')}.` : ''}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 25, right: 16, left: -18, bottom: 5 }}>
              <defs>
                <linearGradient id="savings-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4b9d83" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#4b9d83" stopOpacity={0.015} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#e9eceb" strokeDasharray="3 4" />
              <XAxis
                dataKey="time"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(value) => format(new Date(value), projection ? 'MMM yy' : 'MMM')}
                axisLine={false}
                tickLine={false}
                minTickGap={35}
                tickMargin={14}
                tick={{ fill: '#858b88', fontSize: 11 }}
              />
              <YAxis
                tickFormatter={(value) => formatMoney(value, plan.goal.currency, true)}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#858b88', fontSize: 11 }}
                tickMargin={10}
                width={75}
              />
              <Tooltip
                labelFormatter={(value) => format(new Date(Number(value)), 'dd MMM yyyy')}
                formatter={(value, name) => [
                  formatMoney(Number(value), plan.goal.currency),
                  name === 'savings' ? 'Savings' : 'Projected',
                ]}
                contentStyle={{ border: '1px solid #e5e9e6', borderRadius: 6, fontSize: 12 }}
              />
              {projection && canProject && (
                <ReferenceLine
                  y={summary.deposit}
                  stroke="#c18d4a"
                  strokeDasharray="5 5"
                  label={{
                    value: 'Deposit goal',
                    position: 'insideTopLeft',
                    fill: '#9b6f3e',
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="savings"
                stroke="#28755f"
                strokeWidth={2.5}
                fill="url(#savings-fill)"
                activeDot={{ r: 5, strokeWidth: 3, stroke: 'white' }}
                dot={data.length === 1}
                isAnimationActive={false}
              />
              <Area
                type="linear"
                dataKey="projected"
                stroke="#86a998"
                strokeWidth={2}
                strokeDasharray="6 5"
                fill="none"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="chart-empty">
          <TrendingUp size={32} />
          <h3>A fresh start</h3>
          <p>No balance history yet.</p>
        </div>
      )}
      <div className="chart-footnote">
        <span className="small-trend">
          <TrendingUp size={15} />
          {summary.entries.length > 1
            ? `${formatMoney(summary.balance - summary.entries[0].balance, plan.goal.currency)} net saved since ${format(parseISO(summary.entries[0].date), 'MMM yyyy')}`
            : 'Your savings journey starts here'}
        </span>
        <span>{summary.entries.length} balance updates</span>
      </div>
    </section>
  )
}

export function Overview({
  plan,
  onAdd,
  onEdit,
  onGoal,
  onHistory,
  onMortgage,
}: ViewProps & { onGoal: () => void; onHistory: () => void; onMortgage: () => void }) {
  const summary = savingsSummary(plan)
  const money = (value: number) => formatMoney(value, plan.goal.currency)
  const reached = summary.balance >= summary.deposit
  const latest = summary.entries.at(-1)
  const targetDate = summary.depositDate ? format(summary.depositDate, 'MMM yyyy') : null
  return (
    <>
      <section className="summary-band" aria-label="Savings summary">
        <div className="summary-stat primary-stat">
          <span className="stat-label">
            <Wallet size={16} />
            Total saved
          </span>
          <div className="stat-number">
            {money(summary.balance)}
            <span className="currency-label">{plan.goal.currency}</span>
          </div>
          <div className="stat-foot">
            {summary.latestChange !== null ? (
              <>
                <span className={`trend-tag ${summary.latestChange < 0 ? 'negative' : ''}`}>
                  <ArrowUpRight size={13} />
                  {summary.latestChange >= 0 ? '+' : ''}
                  {money(summary.latestChange)}
                </span>
                <span>since last update</span>
              </>
            ) : (
              <span>Your current savings balance</span>
            )}
          </div>
        </div>
        <div className="summary-stat">
          <span className="stat-label">
            <Target size={16} />
            Left for your deposit
          </span>
          <div className="stat-number">{money(summary.remaining)}</div>
          <div className="stat-foot">
            <span className="mini-dot" />
            <span>
              {summary.depositProgress.toFixed(1)}% of {money(summary.deposit)} saved
            </span>
          </div>
        </div>
        <div className="summary-stat">
          <span className="stat-label">
            <CalendarDays size={16} />
            {reached ? 'Deposit milestone' : 'Deposit ready by'}
          </span>
          <div className={`stat-number date-stat ${!targetDate ? 'no-estimate' : ''}`}>
            {reached
              ? 'Goal reached'
              : summary.stale
                ? 'Update your balance'
                : targetDate ||
                  (summary.monthly !== null && summary.monthly <= 0
                    ? 'No upward trend'
                    : 'Not enough history')}
          </div>
          <div className="stat-foot">
            <span>
              {reached
                ? 'Your next chapter can begin.'
                : summary.monthly && summary.monthly > 0
                  ? summary.stale
                    ? 'Latest balance is more than 60 days old'
                    : `At ${money(summary.monthly)}/month on average`
                  : summary.monthly !== null
                    ? 'Recent net savings are not positive'
                    : 'Needs 3 updates spanning at least 60 days'}
            </span>
          </div>
        </div>
      </section>
      <div className="overview-grid">
        <SavingsChart plan={plan} />
        <section className="goal-section" aria-labelledby="goal-heading">
          <div className="section-heading">
            <h2 id="goal-heading">The place you're saving for</h2>
            <button
              className="icon-button"
              title="Edit goal"
              aria-label="Edit goal"
              onClick={onGoal}
            >
              <Ellipsis size={20} />
            </button>
          </div>
          <article className="goal-card">
            <div className="goal-photo">
              <img src="/home.jpg" alt="A modern white home with a garden and large windows" />
              <span className="photo-label">
                <House size={13} />
                Home ownership
              </span>
            </div>
            <div className="goal-card-body">
              <div className="goal-name-row">
                <div>
                  <h3>{plan.goal.name}</h3>
                  <span>Your purchase goal</span>
                </div>
                <strong>{money(plan.goal.price)}</strong>
              </div>
              <div className="goal-progress-heading">
                <span>
                  <i className="legend-dot green" />
                  Cash deposit <small>{plan.goal.depositPercent}%</small>
                </span>
                <strong>{summary.depositProgress.toFixed(1)}%</strong>
              </div>
              <Progress value={summary.depositProgress} label="Cash deposit progress" />
              <div className="goal-progress-caption">
                <strong>{money(summary.balance)}</strong>
                <span>of {money(summary.deposit)}</span>
              </div>
              <div className="goal-progress-heading purchase">
                <span>
                  <i className="legend-dot gold" />
                  Full purchase price
                </span>
                <strong>{summary.totalProgress.toFixed(1)}%</strong>
              </div>
              <Progress value={summary.totalProgress} label="Full purchase price progress" warm />
              <div className="goal-progress-caption">
                <span>{money(Math.max(0, plan.goal.price - summary.balance))} left to save</span>
                <span>of {money(plan.goal.price)}</span>
              </div>
              <button className="goal-edit-link" onClick={onGoal}>
                Adjust your goal
                <ArrowRight size={14} />
              </button>
            </div>
          </article>
        </section>
      </div>
      <div className="insight-band">
        <span className="insight-icon">
          <Landmark size={20} />
        </span>
        <div>
          <h3>{reached ? 'Your deposit is ready.' : 'A deposit first. A home next.'}</h3>
          <p>
            With a {plan.goal.depositPercent}% deposit, your estimated mortgage is{' '}
            <strong>{money(plan.goal.price - summary.deposit)}</strong>.
          </p>
        </div>
        <button className="text-button" onClick={onMortgage}>
          Explore your mortgage
          <ArrowRight size={15} />
        </button>
      </div>
      <section className="recent-section">
        <div className="section-heading">
          <div>
            <h2>Recent activity</h2>
            <p>
              {latest
                ? `Last balance update on ${format(parseISO(latest.date), 'dd MMM yyyy')}`
                : 'No updates yet'}
            </p>
          </div>
          <button className="text-button" onClick={onHistory}>
            View all history
            <ArrowRight size={15} />
          </button>
        </div>
        {summary.entries.length ? (
          <BalanceRows
            entries={[...summary.entries].reverse().slice(0, 3)}
            currency={plan.goal.currency}
            onEdit={onEdit}
          />
        ) : (
          <div className="empty-state">
            <Wallet size={28} />
            <h3>Your first balance starts the story.</h3>
            <button className="button primary" onClick={onAdd}>
              <Plus size={16} />
              Add balance
            </button>
          </div>
        )}
      </section>
      <div className="dashboard-footer">
        <span>
          <span className="mini-dot" />
          {reached ? 'Deposit complete' : 'One goal. Steady progress.'}
        </span>
        <span>All amounts in {plan.goal.currency}</span>
      </div>
    </>
  )
}

export function History({
  plan,
  onAdd,
  onEdit,
  onDelete,
  onImport,
  onExport,
}: ViewProps & { onImport: () => void; onExport: () => void }) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const summary = savingsSummary(plan)
  const filtered = [...summary.entries]
    .reverse()
    .filter((entry) =>
      `${entry.date} ${entry.note} ${entry.balance}`.toLowerCase().includes(search.toLowerCase()),
    )
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const currentPage = Math.min(page, pages - 1)
  return (
    <>
      <section className="history-summary">
        <div>
          <span className="stat-label">Current balance</span>
          <strong>{formatMoney(summary.balance, plan.goal.currency)}</strong>
        </div>
        <div>
          <span className="stat-label">Balance updates</span>
          <strong>{plan.entries.length}</strong>
        </div>
        <div>
          <span className="stat-label">First recorded</span>
          <strong className="history-date">
            {summary.entries[0]
              ? format(parseISO(summary.entries[0].date), 'dd MMM yyyy')
              : 'Not yet'}
          </strong>
        </div>
      </section>
      <div className="history-toolbar">
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label="Search balance history"
            placeholder="Search history..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(0)
            }}
          />
        </label>
        <div className="toolbar-actions">
          <button className="button secondary" onClick={onImport}>
            <Upload size={16} />
            Import
          </button>
          <button className="button secondary" onClick={onExport}>
            <Download size={16} />
            Export
          </button>
        </div>
      </div>
      <section className="history-section" aria-label="Balance history">
        {filtered.length ? (
          <BalanceRows
            entries={filtered.slice(currentPage * 10, (currentPage + 1) * 10)}
            currency={plan.goal.currency}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ) : (
          <div className="empty-state">
            <Search size={30} />
            <h3>{search ? 'No matching balances' : 'No balances yet'}</h3>
            {!search && (
              <button className="button primary" onClick={onAdd}>
                <Plus size={16} />
                Add your first balance
              </button>
            )}
          </div>
        )}
        <div className="pagination">
          <span>
            {filtered.length
              ? `${currentPage * 10 + 1}-${Math.min((currentPage + 1) * 10, filtered.length)} of ${filtered.length} updates`
              : '0 updates'}
          </span>
          <div>
            <button
              className="icon-button"
              title="Previous page"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span>
              {currentPage + 1} / {pages}
            </span>
            <button
              className="icon-button"
              title="Next page"
              aria-label="Next page"
              disabled={currentPage >= pages - 1}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>
      <p className="fine-print">
        Entries are total balances, not individual deposits. Changes to any date update your savings
        trend.
      </p>
    </>
  )
}

export function Mortgage({
  plan,
  onSave,
  busy,
}: {
  plan: Plan
  onSave: (plan: Plan) => Promise<void>
  busy: boolean
}) {
  const [rate, setRate] = useState(String(plan.mortgage.interestRate))
  const [years, setYears] = useState(String(plan.mortgage.years))
  const [extra, setExtra] = useState(String(plan.mortgage.extraMonthly))
  const [startNow, setStartNow] = useState(false)
  const [error, setError] = useState('')
  const summary = savingsSummary(plan)
  const principal = Math.max(0, plan.goal.price - summary.deposit)
  const valid =
    rate !== '' &&
    years !== '' &&
    extra !== '' &&
    Number(rate) >= 0 &&
    Number(rate) <= 30 &&
    Number.isInteger(Number(years)) &&
    Number(years) >= 1 &&
    Number(years) <= 50 &&
    Number(extra) >= 0 &&
    Number(extra) <= 1_000_000_000
  const loan = valid ? mortgageSummary(principal, Number(rate), Number(years), Number(extra)) : null
  const start =
    !startNow && summary.depositDate && !isBefore(summary.depositDate, new Date())
      ? summary.depositDate
      : parseISO(today())
  const payoff = loan ? addMonths(start, loan.months) : null
  const money = (value: number) => formatMoney(value, plan.goal.currency)
  const dirty =
    Number(rate) !== plan.mortgage.interestRate ||
    Number(years) !== plan.mortgage.years ||
    Number(extra) !== plan.mortgage.extraMonthly
  return (
    <>
      <div className="mortgage-intro">
        <span className="mortgage-icon">
          <Landmark size={25} />
        </span>
        <div>
          <h2>A clearer picture of borrowing.</h2>
          <p>
            {money(plan.goal.price)} home - {money(summary.deposit)} cash deposit ={' '}
            <strong>{money(principal)} mortgage</strong>
          </p>
        </div>
      </div>
      <div className="mortgage-layout">
        <form
          className="mortgage-inputs"
          onSubmit={async (event) => {
            event.preventDefault()
            setError('')
            try {
              await onSave({
                ...plan,
                mortgage: {
                  interestRate: Number(rate),
                  years: Number(years),
                  extraMonthly: Number(extra),
                },
              })
            } catch (problem) {
              setError(problem instanceof Error ? problem.message : 'Could not save.')
            }
          }}
        >
          <h2>Your mortgage</h2>
          <label>
            Annual interest rate
            <div className="input-unit">
              <input
                type="number"
                min="0"
                max="30"
                step="0.05"
                required
                value={rate}
                onChange={(event) => setRate(event.target.value)}
              />
              <span>%</span>
            </div>
          </label>
          <label>
            Loan term
            <div className="input-unit">
              <input
                type="number"
                min="1"
                max="50"
                step="1"
                required
                value={years}
                onChange={(event) => setYears(event.target.value)}
              />
              <span>years</span>
            </div>
          </label>
          <label>
            Extra monthly repayment
            <div className="input-unit">
              <input
                type="number"
                min="0"
                max="1000000000"
                step="0.01"
                required
                value={extra}
                onChange={(event) => setExtra(event.target.value)}
              />
              <span>{plan.goal.currency}</span>
            </div>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={startNow}
              onChange={(event) => setStartNow(event.target.checked)}
            />
            Assume the loan starts today
          </label>
          <div className="start-date">
            <CalendarDays size={16} />
            <span>
              Assumed start: <strong>{format(start, 'MMM yyyy')}</strong>
            </span>
          </div>
          <FormError error={error} />
          <button className="button primary" disabled={busy || !valid || !dirty}>
            <Check size={16} />
            {busy ? 'Saving...' : 'Save assumptions'}
          </button>
        </form>
        <section className="mortgage-results" aria-label="Mortgage calculation">
          {loan ? (
            <>
              <div className="loan-metrics">
                <div>
                  <span className="stat-label">Monthly repayment</span>
                  <strong>{money(loan.payment + (principal > 0 ? Number(extra) : 0))}</strong>
                  <small>
                    {Number(extra) > 0
                      ? `Includes ${money(Number(extra))} extra`
                      : 'Principal + interest'}
                  </small>
                </div>
                <div>
                  <span className="stat-label">Total interest</span>
                  <strong className="interest-number">{money(loan.totalInterest)}</strong>
                  <small>In addition to {money(principal)} borrowed</small>
                </div>
                <div>
                  <span className="stat-label">Mortgage-free by</span>
                  <strong>{principal ? format(payoff!, 'MMM yyyy') : 'No loan needed'}</strong>
                  <small>
                    {Math.floor(loan.months / 12)} years {loan.months % 12} months
                  </small>
                </div>
              </div>
              <div className="section-heading amortization-heading">
                <h2>Your remaining mortgage</h2>
                <span className="chart-key">
                  <i className="legend-dot green" />
                  Outstanding balance
                </span>
              </div>
              <div
                className="mortgage-chart"
                role="img"
                aria-label={`Loan paid off after ${loan.months} months, with ${money(loan.totalInterest)} total interest`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={loan.schedule}
                    margin={{ top: 15, right: 10, left: -15, bottom: 10 }}
                  >
                    <CartesianGrid vertical={false} stroke="#e9eceb" strokeDasharray="3 4" />
                    <XAxis
                      dataKey="year"
                      type="number"
                      domain={[0, Math.max(1, loan.months / 12)]}
                      tickFormatter={(value) => `Year ${Math.round(value)}`}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#858b88' }}
                    />
                    <YAxis
                      tickFormatter={(value) => money(value).replace(',000', 'k')}
                      axisLine={false}
                      tickLine={false}
                      width={85}
                      tick={{ fontSize: 11, fill: '#858b88' }}
                    />
                    <Tooltip
                      labelFormatter={(value) => `Year ${Number(value).toFixed(1)}`}
                      formatter={(value) => [money(Number(value)), 'Balance']}
                      contentStyle={{ borderRadius: 6, fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="#28755f"
                      fill="#e7f1eb"
                      strokeWidth={2.5}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="loan-total">
                <span>Total repaid to the bank</span>
                <strong>{money(loan.totalPaid)}</strong>
              </div>
              {loan.interestSaved > 1 && (
                <div className="interest-saving">
                  <TrendingUp size={18} />
                  <span>
                    Extra repayments save <strong>{money(loan.interestSaved)}</strong> in interest
                    and <strong>{Number(years) * 12 - loan.months} months</strong>.
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <CircleDollarSign size={28} />
              <h3>Check your loan assumptions</h3>
              <p>Use an interest rate from 0-30% and a term from 1-50 years.</p>
            </div>
          )}
        </section>
      </div>
      {loan && loan.schedule.length > 1 && (
        <details className="repayment-schedule">
          <summary>
            Annual repayment schedule<span>{loan.schedule.length - 1} periods</span>
          </summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Through</th>
                  <th className="numeric">Principal repaid</th>
                  <th className="numeric">Interest paid</th>
                  <th className="numeric">Balance left</th>
                </tr>
              </thead>
              <tbody>
                {loan.schedule.slice(1).map((row) => (
                  <tr key={row.year}>
                    <td>{format(addMonths(start, Math.round(row.year * 12)), 'MMM yyyy')}</td>
                    <td className="numeric">{money(row.principal)}</td>
                    <td className="numeric">{money(row.interest)}</td>
                    <td className="numeric">{money(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <p className="fine-print">
        Estimate only, not a loan offer. Assumes a fixed rate, monthly repayments, and no fees,
        taxes, insurance, or early-repayment penalties.{' '}
        {!summary.depositDate && !startNow
          ? 'No deposit forecast is available, so the loan is assumed to start today.'
          : 'The default start date follows your deposit forecast, or today if already reached.'}
      </p>
    </>
  )
}

export function ProjectionNote({ plan }: { plan: Plan }) {
  const summary = savingsSummary(plan)
  const months = summary.depositDate
    ? Math.max(0, differenceInMonths(summary.depositDate, new Date()))
    : null
  return (
    <div className="projection-note">
      <TrendingUp size={16} />
      <p>
        {summary.balance >= summary.deposit
          ? 'Deposit target reached.'
          : summary.monthly !== null && summary.monthly <= 0
            ? 'Your recent balance is flat or declining. There is no reliable completion date yet.'
            : summary.stale
              ? 'Your latest balance is more than 60 days old. A current balance is needed for a reliable forecast.'
              : months !== null
                ? `Deposit in about ${months > 0 ? `${months} months` : 'one month or less'}. Full purchase price projected for ${summary.purchaseDate ? format(summary.purchaseDate, 'MMM yyyy') : 'beyond the forecast range'}.`
                : 'A forecast needs at least 3 balances spanning 60 days within the latest 6 months.'}{' '}
        <span>
          Projections use recent net savings, not investment returns, and are not guaranteed.
        </span>
      </p>
    </div>
  )
}
