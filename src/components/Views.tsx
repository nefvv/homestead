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
import { useI18n } from '../lib/i18n'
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
  const { t, dateLocale, intlLocale } = useI18n()
  return (
    <div className="table-scroll">
      <table className="balance-table">
        <thead>
          <tr>
            <th>{t.views.date}</th>
            <th>{t.views.note}</th>
            <th className="numeric">{t.views.totalBalance}</th>
            <th>
              <span className="sr-only">{t.views.actions}</span>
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
                  {format(parseISO(entry.date), 'dd MMM yyyy', { locale: dateLocale })}
                </span>
              </td>
              <td className="note-cell">{entry.note || t.views.balanceUpdate}</td>
              <td className="numeric balance-value">
                {formatMoney(entry.balance, currency, false, intlLocale)}
              </td>
              <td>
                <div className="row-actions">
                  <button
                    className="icon-button"
                    title={t.views.editBalanceFrom(entry.date)}
                    aria-label={t.views.editBalanceFrom(entry.date)}
                    onClick={() => onEdit(entry)}
                  >
                    <Pencil size={15} />
                  </button>
                  {onDelete && (
                    <button
                      className="icon-button danger-icon"
                      title={t.views.deleteBalanceFrom(entry.date)}
                      aria-label={t.views.deleteBalanceFrom(entry.date)}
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
  const { t, dateLocale, intlLocale } = useI18n()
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
          <h2 id="savings-heading">{t.views.savingsOverTime}</h2>
          <p>{t.views.savingsOverTimeSubtitle}</p>
        </div>
        <div className="segmented" aria-label={t.views.chartTimeRange}>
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
          {t.views.savingsBalance}
        </span>
        <label className="switch-label">
          <input
            type="checkbox"
            checked={projection}
            disabled={!canProject}
            onChange={(event) => setProjection(event.target.checked)}
          />
          <span className="switch" />
          {t.views.projection}
        </label>
      </div>
      {data.length ? (
        <div
          className="savings-chart"
          role="img"
          aria-label={t.views.savingsHistoryAria(
            formatMoney(summary.balance, plan.goal.currency, false, intlLocale),
            projection && canProject
              ? t.views.projectedDepositAria(format(summary.depositDate!, 'MMMM yyyy', { locale: dateLocale }))
              : '',
          )}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 25, right: 16, left: -18, bottom: 5 }}>
              <defs>
                <linearGradient id="savings-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-fill)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--chart-fill)" stopOpacity={0.015} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 4" />
              <XAxis
                dataKey="time"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(value) =>
                  format(new Date(value), projection ? 'MMM yy' : 'MMM', { locale: dateLocale })
                }
                axisLine={false}
                tickLine={false}
                minTickGap={35}
                tickMargin={14}
                tick={{ fill: 'var(--chart-tick)', fontSize: 11 }}
              />
              <YAxis
                tickFormatter={(value) => formatMoney(value, plan.goal.currency, true, intlLocale)}
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--chart-tick)', fontSize: 11 }}
                tickMargin={10}
                width={75}
              />
              <Tooltip
                labelFormatter={(value) =>
                  format(new Date(Number(value)), 'dd MMM yyyy', { locale: dateLocale })
                }
                formatter={(value, name) => [
                  formatMoney(Number(value), plan.goal.currency, false, intlLocale),
                  name === 'savings' ? t.views.tooltipSavings : t.views.tooltipProjected,
                ]}
                contentStyle={{
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  border: '1px solid var(--chart-tooltip-border)',
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              {projection && canProject && (
                <ReferenceLine
                  y={summary.deposit}
                  stroke="var(--chart-goal-line)"
                  strokeDasharray="5 5"
                  label={{
                    value: t.views.depositGoalLabel,
                    position: 'insideTopLeft',
                    fill: 'var(--chart-goal-label)',
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="savings"
                stroke="var(--chart-line)"
                strokeWidth={2.5}
                fill="url(#savings-fill)"
                activeDot={{ r: 5, strokeWidth: 3, stroke: 'var(--surface)' }}
                dot={data.length === 1}
                isAnimationActive={false}
              />
              <Area
                type="linear"
                dataKey="projected"
                stroke="var(--chart-projected)"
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
          <h3>{t.views.freshStartTitle}</h3>
          <p>{t.views.freshStartBody}</p>
        </div>
      )}
      <div className="chart-footnote">
        <span className="small-trend">
          <TrendingUp size={15} />
          {summary.entries.length > 1
            ? t.views.netSavedSince(
                formatMoney(
                  summary.balance - summary.entries[0].balance,
                  plan.goal.currency,
                  false,
                  intlLocale,
                ),
                format(parseISO(summary.entries[0].date), 'MMM yyyy', { locale: dateLocale }),
              )
            : t.views.journeyStarts}
        </span>
        <span>{t.views.balanceUpdatesCount(summary.entries.length)}</span>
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
  const { t, dateLocale, intlLocale } = useI18n()
  const summary = savingsSummary(plan)
  const money = (value: number) => formatMoney(value, plan.goal.currency, false, intlLocale)
  const reached = summary.balance >= summary.deposit
  const latest = summary.entries.at(-1)
  const targetDate = summary.depositDate
    ? format(summary.depositDate, 'MMM yyyy', { locale: dateLocale })
    : null
  return (
    <>
      <section className="summary-band" aria-label={t.views.totalSaved}>
        <div className="summary-stat primary-stat">
          <span className="stat-label">
            <Wallet size={16} />
            {t.views.totalSaved}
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
                <span>{t.views.sinceLastUpdate}</span>
              </>
            ) : (
              <span>{t.views.currentBalanceLabel}</span>
            )}
          </div>
        </div>
        <div className="summary-stat">
          <span className="stat-label">
            <Target size={16} />
            {t.views.leftForDeposit}
          </span>
          <div className="stat-number">{money(summary.remaining)}</div>
          <div className="stat-foot">
            <span className="mini-dot" />
            <span>{t.views.percentOfSaved(summary.depositProgress.toFixed(1), money(summary.deposit))}</span>
          </div>
        </div>
        <div className="summary-stat">
          <span className="stat-label">
            <CalendarDays size={16} />
            {reached ? t.views.depositMilestone : t.views.depositReadyBy}
          </span>
          <div className={`stat-number date-stat ${!targetDate ? 'no-estimate' : ''}`}>
            {reached
              ? t.views.goalReached
              : summary.stale
                ? t.views.updateBalancePrompt
                : targetDate ||
                  (summary.monthly !== null && summary.monthly <= 0
                    ? t.views.noUpwardTrend
                    : t.views.notEnoughHistory)}
          </div>
          <div className="stat-foot">
            <span>
              {reached
                ? t.views.nextChapterBegin
                : summary.monthly && summary.monthly > 0
                  ? summary.stale
                    ? t.views.staleBalance
                    : t.views.monthlyAverage(money(summary.monthly))
                  : summary.monthly !== null
                    ? t.views.notPositive
                    : t.views.needsThreeUpdates}
            </span>
          </div>
        </div>
      </section>
      <div className="overview-grid">
        <SavingsChart plan={plan} />
        <section className="goal-section" aria-labelledby="goal-heading">
          <div className="section-heading">
            <h2 id="goal-heading">{t.views.placeYoureSavingFor}</h2>
            <button
              className="icon-button"
              title={t.views.editGoal}
              aria-label={t.views.editGoal}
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
                {t.views.homeOwnership}
              </span>
            </div>
            <div className="goal-card-body">
              <div className="goal-name-row">
                <div>
                  <h3>{plan.goal.name}</h3>
                  <span>{t.views.yourPurchaseGoal}</span>
                </div>
                <strong>{money(plan.goal.price)}</strong>
              </div>
              <div className="goal-progress-heading">
                <span>
                  <i className="legend-dot green" />
                  {t.views.cashDeposit} <small>{plan.goal.depositPercent}%</small>
                </span>
                <strong>{summary.depositProgress.toFixed(1)}%</strong>
              </div>
              <Progress value={summary.depositProgress} label={t.views.cashDepositProgressAria} />
              <div className="goal-progress-caption">
                <strong>{money(summary.balance)}</strong>
                <span>{t.views.ofAmount(money(summary.deposit))}</span>
              </div>
              <div className="goal-progress-heading purchase">
                <span>
                  <i className="legend-dot gold" />
                  {t.views.fullPurchasePrice}
                </span>
                <strong>{summary.totalProgress.toFixed(1)}%</strong>
              </div>
              <Progress
                value={summary.totalProgress}
                label={t.views.fullPurchasePriceProgressAria}
                warm
              />
              <div className="goal-progress-caption">
                <span>{t.views.leftToSave(money(Math.max(0, plan.goal.price - summary.balance)))}</span>
                <span>{t.views.ofAmount(money(plan.goal.price))}</span>
              </div>
              <button className="goal-edit-link" onClick={onGoal}>
                {t.views.adjustGoal}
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
          <h3>{reached ? t.views.depositReadyTitle : t.views.depositFirstTitle}</h3>
          <p>
            {t.views.depositEstimateMortgage.before(plan.goal.depositPercent)}
            <strong>{money(plan.goal.price - summary.deposit)}</strong>
            {t.views.depositEstimateMortgage.after}
          </p>
        </div>
        <button className="text-button" onClick={onMortgage}>
          {t.views.exploreYourMortgage}
          <ArrowRight size={15} />
        </button>
      </div>
      <section className="recent-section">
        <div className="section-heading">
          <div>
            <h2>{t.views.recentActivity}</h2>
            <p>
              {latest
                ? t.views.lastUpdateOn(format(parseISO(latest.date), 'dd MMM yyyy', { locale: dateLocale }))
                : t.views.noUpdatesYet}
            </p>
          </div>
          <button className="text-button" onClick={onHistory}>
            {t.views.viewAllHistory}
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
            <h3>{t.views.firstBalanceStory}</h3>
            <button className="button primary" onClick={onAdd}>
              <Plus size={16} />
              {t.views.addFirstBalance}
            </button>
          </div>
        )}
      </section>
      <div className="dashboard-footer">
        <span>
          <span className="mini-dot" />
          {reached ? t.views.depositComplete : t.views.oneGoalSteadyProgress}
        </span>
        <span>{t.views.allAmountsIn(plan.goal.currency)}</span>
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
  const { t, dateLocale, intlLocale } = useI18n()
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
          <span className="stat-label">{t.views.currentBalance}</span>
          <strong>{formatMoney(summary.balance, plan.goal.currency, false, intlLocale)}</strong>
        </div>
        <div>
          <span className="stat-label">{t.views.balanceUpdatesStat}</span>
          <strong>{plan.entries.length}</strong>
        </div>
        <div>
          <span className="stat-label">{t.views.firstRecorded}</span>
          <strong className="history-date">
            {summary.entries[0]
              ? format(parseISO(summary.entries[0].date), 'dd MMM yyyy', { locale: dateLocale })
              : t.views.notYet}
          </strong>
        </div>
      </section>
      <div className="history-toolbar">
        <label className="search-field">
          <Search size={17} />
          <input
            aria-label={t.views.searchHistory}
            placeholder={t.views.searchPlaceholder}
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
            {t.views.import}
          </button>
          <button className="button secondary" onClick={onExport}>
            <Download size={16} />
            {t.views.export}
          </button>
        </div>
      </div>
      <section className="history-section" aria-label={t.views.balanceHistoryAria}>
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
            <h3>{search ? t.views.noMatchingBalances : t.views.noBalancesYet}</h3>
            {!search && (
              <button className="button primary" onClick={onAdd}>
                <Plus size={16} />
                {t.views.addFirstBalance}
              </button>
            )}
          </div>
        )}
        <div className="pagination">
          <span>
            {filtered.length
              ? t.views.paginationRange(
                  currentPage * 10 + 1,
                  Math.min((currentPage + 1) * 10, filtered.length),
                  filtered.length,
                )
              : t.views.paginationZero}
          </span>
          <div>
            <button
              className="icon-button"
              title={t.views.previousPage}
              aria-label={t.views.previousPage}
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span>{t.views.pageOf(currentPage + 1, pages)}</span>
            <button
              className="icon-button"
              title={t.views.nextPage}
              aria-label={t.views.nextPage}
              disabled={currentPage >= pages - 1}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>
      <p className="fine-print">{t.views.historyFinePrint}</p>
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
  const { t, dateLocale, intlLocale } = useI18n()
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
  const money = (value: number) => formatMoney(value, plan.goal.currency, false, intlLocale)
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
          <h2>{t.views.mortgageIntroTitle}</h2>
          <p>
            {t.views.mortgageEquation.before(money(plan.goal.price), money(summary.deposit))}
            <strong>{t.views.mortgageEquation.bold(money(principal))}</strong>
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
              setError(problem instanceof Error ? problem.message : t.common.somethingWrong)
            }
          }}
        >
          <h2>{t.views.yourMortgage}</h2>
          <label>
            {t.views.annualInterestRate}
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
            {t.views.loanTerm}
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
              <span>{t.views.years}</span>
            </div>
          </label>
          <label>
            {t.views.extraMonthlyRepayment}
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
            {t.views.assumeLoanStartsToday}
          </label>
          <div className="start-date">
            <CalendarDays size={16} />
            <span>
              {t.views.assumedStart} <strong>{format(start, 'MMM yyyy', { locale: dateLocale })}</strong>
            </span>
          </div>
          <FormError error={error} />
          <button className="button primary" disabled={busy || !valid || !dirty}>
            <Check size={16} />
            {busy ? t.views.savingBusy : t.views.saveAssumptions}
          </button>
        </form>
        <section className="mortgage-results" aria-label={t.views.remainingMortgage}>
          {loan ? (
            <>
              <div className="loan-metrics">
                <div>
                  <span className="stat-label">{t.views.monthlyRepayment}</span>
                  <strong>{money(loan.payment + (principal > 0 ? Number(extra) : 0))}</strong>
                  <small>
                    {Number(extra) > 0
                      ? t.views.includesExtra(money(Number(extra)))
                      : t.views.principalPlusInterest}
                  </small>
                </div>
                <div>
                  <span className="stat-label">{t.views.totalInterest}</span>
                  <strong className="interest-number">{money(loan.totalInterest)}</strong>
                  <small>{t.views.inAdditionTo(money(principal))}</small>
                </div>
                <div>
                  <span className="stat-label">{t.views.mortgageFreeBy}</span>
                  <strong>
                    {principal ? format(payoff!, 'MMM yyyy', { locale: dateLocale }) : t.views.noLoanNeeded}
                  </strong>
                  <small>{t.views.yearsMonths(Math.floor(loan.months / 12), loan.months % 12)}</small>
                </div>
              </div>
              <div className="section-heading amortization-heading">
                <h2>{t.views.remainingMortgage}</h2>
                <span className="chart-key">
                  <i className="legend-dot green" />
                  {t.views.outstandingBalance}
                </span>
              </div>
              <div
                className="mortgage-chart"
                role="img"
                aria-label={t.views.mortgageChartAria(loan.months, money(loan.totalInterest))}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={loan.schedule}
                    margin={{ top: 15, right: 10, left: -15, bottom: 10 }}
                  >
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 4" />
                    <XAxis
                      dataKey="year"
                      type="number"
                      domain={[0, Math.max(1, loan.months / 12)]}
                      tickFormatter={(value) => t.views.yearTick(Math.round(value))}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                    />
                    <YAxis
                      tickFormatter={(value) => money(value).replace(',000', 'k')}
                      axisLine={false}
                      tickLine={false}
                      width={85}
                      tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                    />
                    <Tooltip
                      labelFormatter={(value) => t.views.yearTick(Number(Number(value).toFixed(1)))}
                      formatter={(value) => [money(Number(value)), t.views.tooltipBalance]}
                      contentStyle={{
                        background: 'var(--surface)',
                        color: 'var(--text)',
                        border: '1px solid var(--chart-tooltip-border)',
                        borderRadius: 6,
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="var(--chart-line)"
                      fill="var(--chart-mortgage-fill)"
                      strokeWidth={2.5}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="loan-total">
                <span>{t.views.totalRepaidToBank}</span>
                <strong>{money(loan.totalPaid)}</strong>
              </div>
              {loan.interestSaved > 1 && (
                <div className="interest-saving">
                  <TrendingUp size={18} />
                  <span>
                    {t.views.interestSaving.before}
                    <strong>{money(loan.interestSaved)}</strong>
                    {t.views.interestSaving.middle}
                    <strong>{t.views.interestSaving.monthsText(Number(years) * 12 - loan.months)}</strong>
                    {t.views.interestSaving.after}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <CircleDollarSign size={28} />
              <h3>{t.views.checkAssumptions}</h3>
              <p>{t.views.checkAssumptionsBody}</p>
            </div>
          )}
        </section>
      </div>
      {loan && loan.schedule.length > 1 && (
        <details className="repayment-schedule">
          <summary>
            {t.views.repaymentSchedule}
            <span>{t.views.periodsCount(loan.schedule.length - 1)}</span>
          </summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t.views.through}</th>
                  <th className="numeric">{t.views.principalRepaid}</th>
                  <th className="numeric">{t.views.interestPaid}</th>
                  <th className="numeric">{t.views.balanceLeft}</th>
                </tr>
              </thead>
              <tbody>
                {loan.schedule.slice(1).map((row) => (
                  <tr key={row.year}>
                    <td>
                      {format(addMonths(start, Math.round(row.year * 12)), 'MMM yyyy', {
                        locale: dateLocale,
                      })}
                    </td>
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
        {t.views.mortgageFinePrint(
          !summary.depositDate && !startNow
            ? t.views.mortgageFinePrintNoDeposit
            : t.views.mortgageFinePrintWithDeposit,
        )}
      </p>
    </>
  )
}

export function ProjectionNote({ plan }: { plan: Plan }) {
  const { t, dateLocale } = useI18n()
  const summary = savingsSummary(plan)
  const months = summary.depositDate
    ? Math.max(0, differenceInMonths(summary.depositDate, new Date()))
    : null
  return (
    <div className="projection-note">
      <TrendingUp size={16} />
      <p>
        {summary.balance >= summary.deposit
          ? t.views.depositTargetReached
          : summary.monthly !== null && summary.monthly <= 0
            ? t.views.flatOrDeclining
            : summary.stale
              ? t.views.staleNeedsCurrent
              : months !== null
                ? t.views.depositInMonths(
                    months,
                    summary.purchaseDate
                      ? format(summary.purchaseDate, 'MMM yyyy', { locale: dateLocale })
                      : t.views.beyondForecastRange,
                  )
                : t.views.needsThreeBalances}{' '}
        <span>{t.views.projectionDisclaimer}</span>
      </p>
    </div>
  )
}
