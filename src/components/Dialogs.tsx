import { useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Download,
  FileJson,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { format } from 'date-fns'
import {
  emptyPlan,
  formatMoney,
  mergeEntries,
  parseImport,
  planSchema,
  today,
  type Entry,
  type Plan,
} from '../lib/finance'
import { parseTradeRepublicCsv, type TradeRepublicImportResult } from '../lib/tradeRepublic'
import {
  createSession,
  decryptVault,
  encryptPlan,
  getSyncToken,
  rememberDevice,
  resolveVault,
  saveVault,
  setSyncToken,
  type Session,
} from '../lib/vault'
import { useI18n } from '../lib/i18n'
import { FormError, Modal } from './ui'

const genericError = (t: ReturnType<typeof useI18n>['t']) => (error: unknown) =>
  error instanceof Error ? error.message : t.common.somethingWrong

export function BalanceDialog({
  entry,
  plan,
  onSave,
  onClose,
  busy,
}: {
  entry?: Entry
  plan: Plan
  onSave: (plan: Plan) => Promise<void>
  onClose: () => void
  busy: boolean
}) {
  const { t } = useI18n()
  const message = genericError(t)
  const [date, setDate] = useState(entry?.date ?? today())
  const [balance, setBalance] = useState(entry ? String(entry.balance) : '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [error, setError] = useState('')
  return (
    <Modal
      title={entry ? t.balanceDialog.titleEdit : t.balanceDialog.titleAdd}
      subtitle={entry ? t.balanceDialog.subtitleEdit : t.balanceDialog.subtitleAdd}
      onClose={onClose}
      busy={busy}
    >
      <form
        className="stack-form"
        onSubmit={async (event) => {
          event.preventDefault()
          setError('')
          try {
            if (plan.entries.some((item) => item.date === date && item.id !== entry?.id))
              throw new Error(t.balanceDialog.errorDuplicateDate)
            const updated = {
              id: entry?.id ?? crypto.randomUUID(),
              date,
              balance: Number(balance),
              note: note.trim(),
            }
            const next = {
              ...plan,
              entries: entry
                ? plan.entries.map((item) => (item.id === entry.id ? updated : item))
                : [...plan.entries, updated],
            }
            const validated = planSchema.safeParse(next)
            if (!validated.success) throw new Error(validated.error.issues[0].message)
            await onSave(validated.data)
            onClose()
          } catch (problem) {
            setError(message(problem))
          }
        }}
      >
        <label>
          {t.balanceDialog.totalSavings}
          <div className="input-unit large-input">
            <input
              autoFocus
              required
              type="number"
              min="0"
              max="1000000000"
              step="0.01"
              placeholder="0.00"
              value={balance}
              onChange={(event) => setBalance(event.target.value)}
            />
            <span>{plan.goal.currency}</span>
          </div>
        </label>
        <label>
          {t.balanceDialog.date}
          <input
            required
            type="date"
            max={today()}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label>
          {t.balanceDialog.note} <span className="optional">{t.common.optional}</span>
          <input
            maxLength={250}
            placeholder={t.balanceDialog.notePlaceholder}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <FormError error={error} />
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button className="button primary" disabled={busy}>
            {busy
              ? t.balanceDialog.submitBusy
              : entry
                ? t.balanceDialog.submitEdit
                : t.balanceDialog.submitAdd}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function GoalDialog({
  plan,
  onSave,
  onClose,
  busy,
}: {
  plan: Plan
  onSave: (plan: Plan) => Promise<void>
  onClose: () => void
  busy: boolean
}) {
  const { t, intlLocale } = useI18n()
  const message = genericError(t)
  const [goal, setGoal] = useState(plan.goal)
  const [error, setError] = useState('')
  return (
    <Modal title={t.goalDialog.title} subtitle={t.goalDialog.subtitle} onClose={onClose} busy={busy}>
      <form
        className="stack-form"
        onSubmit={async (event) => {
          event.preventDefault()
          setError('')
          try {
            const result = planSchema.safeParse({ ...plan, goal })
            if (!result.success) throw new Error(result.error.issues[0].message)
            await onSave(result.data)
            onClose()
          } catch (problem) {
            setError(message(problem))
          }
        }}
      >
        <label>
          {t.goalDialog.goalName}
          <input
            autoFocus
            required
            maxLength={60}
            value={goal.name}
            onChange={(event) => setGoal({ ...goal, name: event.target.value })}
          />
        </label>
        <div className="form-columns">
          <label>
            {t.goalDialog.purchasePrice}
            <input
              required
              type="number"
              min="1"
              max="1000000000"
              step="0.01"
              value={goal.price || ''}
              onChange={(event) => setGoal({ ...goal, price: Number(event.target.value) })}
            />
          </label>
          <label>
            {t.goalDialog.currency}
            <select
              value={goal.currency}
              onChange={(event) =>
                setGoal({ ...goal, currency: event.target.value as Plan['goal']['currency'] })
              }
            >
              <option value="EUR">{t.goalDialog.currencyEur}</option>
              <option value="USD">{t.goalDialog.currencyUsd}</option>
              <option value="GBP">{t.goalDialog.currencyGbp}</option>
            </select>
          </label>
        </div>
        {goal.currency !== plan.goal.currency && (
          <p className="form-warning">{t.goalDialog.currencyChangeWarning}</p>
        )}
        <label className="deposit-label">
          {t.goalDialog.requiredDeposit}
          <div className="input-unit">
            <input
              aria-label={t.goalDialog.depositPercentageAria}
              required
              type="number"
              min="1"
              max="100"
              step="1"
              value={goal.depositPercent || ''}
              onChange={(event) => setGoal({ ...goal, depositPercent: Number(event.target.value) })}
            />
            <span>%</span>
          </div>
        </label>
        <input
          className="deposit-slider"
          aria-label={t.goalDialog.depositSliderAria}
          type="range"
          min="1"
          max="100"
          value={goal.depositPercent}
          onChange={(event) => setGoal({ ...goal, depositPercent: Number(event.target.value) })}
        />
        <div className="goal-breakdown">
          <div>
            <span>{t.goalDialog.yourCashDeposit}</span>
            <strong>
              {formatMoney((goal.price * goal.depositPercent) / 100, goal.currency, false, intlLocale)}
            </strong>
          </div>
          <div>
            <span>{t.goalDialog.amountToBorrow}</span>
            <strong>
              {formatMoney(goal.price * (1 - goal.depositPercent / 100), goal.currency, false, intlLocale)}
            </strong>
          </div>
        </div>
        <FormError error={error} />
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? t.goalDialog.submitBusy : t.goalDialog.submit}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function AuthForm({
  onUnlock,
  onCancel,
  initialUsername = '',
}: {
  onUnlock: (plan: Plan, session: Session) => void
  onCancel: () => void
  initialUsername?: string
}) {
  const { t } = useI18n()
  const message = genericError(t)
  const [mode, setMode] = useState<'login' | 'create' | 'restore'>(
    initialUsername ? 'login' : 'create',
  )
  const [username, setUsername] = useState(initialUsername)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [backup, setBackup] = useState<File | null>(null)
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="auth-content">
      <span className="auth-symbol">
        <LockKeyhole size={25} />
      </span>
      <h2>
        {mode === 'create'
          ? t.auth.titleCreate
          : mode === 'restore'
            ? t.auth.titleRestore
            : t.auth.titleLogin}
      </h2>
      <p>
        {mode === 'create'
          ? t.auth.subtitleCreate
          : mode === 'restore'
            ? t.auth.subtitleRestore
            : t.auth.subtitleLogin}
      </p>
      <div className="auth-tabs">
        {(['login', 'create', 'restore'] as const).map((value) => (
          <button
            type="button"
            key={value}
            disabled={busy}
            aria-pressed={mode === value}
            className={mode === value ? 'active' : ''}
            onClick={() => {
              setMode(value)
              setError('')
            }}
          >
            {value === 'login' ? t.auth.tabLogin : value === 'create' ? t.auth.tabCreate : t.auth.tabRestore}
          </button>
        ))}
      </div>
      <form
        className="stack-form"
        onSubmit={async (event) => {
          event.preventDefault()
          setError('')
          setBusy(true)
          try {
            let result: { plan: Plan; session: Session }
            if (mode === 'login') {
              const vault = await resolveVault(username)
              if (!vault) throw new Error(t.auth.errorNoVault)
              result = await decryptVault(username, password, vault)
            } else {
              if (await resolveVault(username)) throw new Error(t.auth.errorVaultExists)
              if (mode === 'create') {
                if (password !== confirmation) throw new Error(t.auth.errorPasswordMismatch)
                result = { plan: emptyPlan(), session: await createSession(username, password) }
              } else {
                if (!backup) throw new Error(t.auth.errorChooseBackup)
                if (backup.size > 4_000_000) throw new Error(t.auth.errorBackupTooLarge)
                result = await decryptVault(username, password, JSON.parse(await backup.text()))
              }
              await saveVault(result.plan, result.session)
            }
            localStorage.setItem('homestead:last-user', result.session.username)
            if (remember) await rememberDevice(result.session)
            onUnlock(result.plan, result.session)
          } catch (problem) {
            setError(message(problem))
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          {t.auth.username}
          <input
            autoFocus
            required
            autoComplete="username"
            pattern="[A-Za-z0-9_-]{3,32}"
            title={t.auth.usernameHint}
            minLength={3}
            maxLength={32}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label>
          {mode === 'restore' ? t.auth.backupPassword : t.auth.password}
          <input
            type="password"
            required
            minLength={mode === 'create' ? 12 : 1}
            maxLength={256}
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {mode === 'create' && (
          <label>
            {t.auth.confirmPassword}
            <input
              required
              type="password"
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
        )}
        {mode === 'restore' && (
          <label>
            {t.auth.encryptedBackup}
            <input
              type="file"
              accept=".json,application/json"
              required
              onChange={(event) => setBackup(event.target.files?.[0] ?? null)}
            />
          </label>
        )}
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          {t.auth.rememberDevice}
        </label>
        <small>{t.auth.rememberDeviceHint}</small>
        <FormError error={error} />
        <button className="button primary auth-submit" disabled={busy}>
          <KeyRound size={16} />
          {busy
            ? t.auth.submitBusy
            : mode === 'login'
              ? t.auth.submitLogin
              : mode === 'restore'
                ? t.auth.submitRestore
                : t.auth.submitCreate}
        </button>
      </form>
      <div className="privacy-note">
        <ShieldCheck size={17} />
        <p>{t.auth.privacyNote}</p>
      </div>
      <button className="auth-cancel" disabled={busy} onClick={onCancel}>
        {t.auth.continueSample}
        <ArrowRight size={13} />
      </button>
    </div>
  )
}

function download(value: unknown, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ExportDialog({
  plan,
  session,
  onClose,
}: {
  plan: Plan
  session: Session | null
  onClose: () => void
}) {
  const { t } = useI18n()
  const message = genericError(t)
  const [readable, setReadable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [syncCode, setSyncCode] = useState(getSyncToken())
  const [syncBusy, setSyncBusy] = useState(false)
  const [syncStatus, setSyncStatus] = useState('')
  const exportFile = async (encrypted: boolean) => {
    setBusy(true)
    setError('')
    try {
      const value = encrypted && session ? await encryptPlan(plan, session) : plan
      download(
        value,
        `homestead-${encrypted ? 'encrypted' : 'data'}-${format(new Date(), 'yyyy-MM-dd')}.json`,
      )
      onClose()
    } catch (problem) {
      setError(message(problem))
      setBusy(false)
    }
  }
  const saveSync = async () => {
    setSyncBusy(true)
    setSyncStatus('')
    setError('')
    try {
      setSyncToken(syncCode)
      if (!syncCode.trim()) {
        setSyncStatus(t.exportDialog.syncOff)
      } else if (session) {
        const { synced } = await saveVault(plan, session)
        setSyncStatus(synced ? t.exportDialog.syncSuccess : t.exportDialog.syncSavedNoReach)
      } else {
        setSyncStatus(t.exportDialog.syncNeedsVault)
      }
    } catch (problem) {
      setError(message(problem))
    } finally {
      setSyncBusy(false)
    }
  }
  return (
    <Modal title={t.exportDialog.title} subtitle={t.exportDialog.subtitle} onClose={onClose} busy={busy}>
      <div className="export-options">
        <div>
          <span className="export-icon">
            <LockKeyhole size={22} />
          </span>
          <h3>{t.exportDialog.encryptedTitle}</h3>
          <p>{t.exportDialog.encryptedBody}</p>
          <button
            className="button primary"
            disabled={!session || busy}
            onClick={() => void exportFile(true)}
          >
            <Download size={16} />
            {t.exportDialog.downloadEncrypted}
          </button>
          {!session && <small>{t.exportDialog.encryptedUnavailable}</small>}
        </div>
        <div>
          <span className="export-icon neutral">
            <FileJson size={22} />
          </span>
          <h3>{t.exportDialog.jsonTitle}</h3>
          <p>{t.exportDialog.jsonBody}</p>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={readable}
              onChange={(event) => setReadable(event.target.checked)}
            />
            {t.exportDialog.jsonConsent}
          </label>
          <button
            className="button secondary"
            disabled={!readable || busy}
            onClick={() => void exportFile(false)}
          >
            <Download size={16} />
            {t.exportDialog.downloadJson}
          </button>
        </div>
        <div>
          <span className="export-icon neutral">
            <RefreshCw size={22} />
          </span>
          <h3>{t.exportDialog.syncTitle}</h3>
          <p>{t.exportDialog.syncBody}</p>
          <div className="stack-form" style={{ marginBottom: 14 }}>
            <label>
              {t.exportDialog.syncCodeLabel}
              <input
                type="text"
                placeholder={t.exportDialog.syncCodePlaceholder}
                value={syncCode}
                onChange={(event) => setSyncCode(event.target.value)}
              />
            </label>
          </div>
          <button
            className="button secondary"
            disabled={syncBusy}
            onClick={() => void saveSync()}
          >
            <RefreshCw size={16} />
            {syncBusy ? t.exportDialog.syncSaving : t.exportDialog.syncSave}
          </button>
          {syncStatus && <small>{syncStatus}</small>}
        </div>
      </div>
      <FormError error={error} />
    </Modal>
  )
}

export function ImportDialog({
  plan,
  session,
  onSave,
  onClose,
  busy,
}: {
  plan: Plan
  session: Session | null
  onSave: (plan: Plan) => Promise<void>
  onClose: () => void
  busy: boolean
}) {
  const { t, intlLocale } = useI18n()
  const message = genericError(t)
  const [source, setSource] = useState<'json' | 'csv'>('json')
  const [candidate, setCandidate] = useState<Plan | null>(null)
  const [csvResult, setCsvResult] = useState<TradeRepublicImportResult | null>(null)
  const [startingBalance, setStartingBalance] = useState('0')
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [filename, setFilename] = useState('')

  const resetFile = () => {
    setError('')
    setCandidate(null)
    setCsvResult(null)
    setConfirmed(false)
    setFilename('')
  }

  const overlap = csvResult
    ? csvResult.entries.filter((entry) => plan.entries.some((item) => item.date === entry.date)).length
    : 0
  const currencyMismatch = !!csvResult?.currencies.some((currency) => currency !== plan.goal.currency)
  const ready = source === 'json' ? !!candidate && confirmed : !!csvResult && confirmed

  return (
    <Modal title={t.importDialog.title} subtitle={t.importDialog.subtitle} onClose={onClose} busy={busy}>
      <div className="stack-form">
        <div className="auth-tabs">
          {(['json', 'csv'] as const).map((value) => (
            <button
              type="button"
              key={value}
              disabled={busy}
              aria-pressed={source === value}
              className={source === value ? 'active' : ''}
              onClick={() => {
                setSource(value)
                resetFile()
              }}
            >
              {value === 'json' ? t.importDialog.sourceJson : t.importDialog.sourceCsv}
            </button>
          ))}
        </div>
        {source === 'json' ? (
          <label className="file-drop">
            <Upload size={26} />
            <strong>{filename || t.importDialog.chooseFile}</strong>
            <span>{t.importDialog.maxFileSize}</span>
            <input
              aria-label={t.importDialog.chooseFileAria}
              type="file"
              accept=".json,application/json"
              onChange={async (event) => {
                resetFile()
                const file = event.target.files?.[0]
                if (!file) return
                setFilename(file.name)
                try {
                  if (file.size > 2_000_000) throw new Error(t.importDialog.errorTooLarge)
                  const text = await file.text()
                  const parsed: unknown = JSON.parse(text)
                  if (parsed && typeof parsed === 'object' && 'ciphertext' in parsed)
                    throw new Error(t.importDialog.errorEncryptedFile)
                  setCandidate(parseImport(text))
                } catch (problem) {
                  setError(message(problem))
                }
              }}
            />
          </label>
        ) : (
          <>
            <p>
              <small>{t.importDialog.csvHelp}</small>
            </p>
            <label>
              {t.importDialog.startingBalanceLabel}
              <div className="input-unit">
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  step="0.01"
                  value={startingBalance}
                  onChange={(event) => setStartingBalance(event.target.value)}
                />
                <span>{plan.goal.currency}</span>
              </div>
              <small>{t.importDialog.startingBalanceHint}</small>
            </label>
            <label className="file-drop">
              <Upload size={26} />
              <strong>{filename || t.importDialog.chooseCsvFile}</strong>
              <span>{t.importDialog.maxCsvFileSize}</span>
              <input
                aria-label={t.importDialog.chooseCsvFileAria}
                type="file"
                accept=".csv,text/csv"
                onChange={async (event) => {
                  resetFile()
                  const file = event.target.files?.[0]
                  if (!file) return
                  setFilename(file.name)
                  try {
                    const text = await file.text()
                    setCsvResult(
                      parseTradeRepublicCsv(text, {
                        startingBalance: Number(startingBalance) || 0,
                        note: t.importDialog.csvImportedNote,
                      }),
                    )
                  } catch (problem) {
                    setError(message(problem))
                  }
                }}
              />
            </label>
          </>
        )}
        {source === 'json' && candidate && (
          <>
            <div className="import-preview">
              <h3>{candidate.goal.name}</h3>
              <span>{t.importDialog.balancesCount(candidate.entries.length)}</span>
              <strong>
                {formatMoney(candidate.goal.price, candidate.goal.currency, false, intlLocale)}{' '}
                {t.importDialog.goalSuffix}
              </strong>
            </div>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              {t.importDialog.replaceConfirm(plan.entries.length)}
            </label>
            {!session && <p className="form-warning">{t.importDialog.sampleWarning}</p>}
          </>
        )}
        {source === 'csv' && csvResult && (
          <>
            <div className="import-preview">
              <h3>{t.importDialog.csvPreviewSummary(csvResult.entries.length, csvResult.from, csvResult.to)}</h3>
              <span>
                {t.importDialog.csvPreviewLatest(
                  formatMoney(csvResult.latestBalance, plan.goal.currency, false, intlLocale),
                )}
              </span>
              {csvResult.skippedCount > 0 && (
                <span>{t.importDialog.csvSkippedRows(csvResult.skippedCount)}</span>
              )}
            </div>
            {currencyMismatch && (
              <p className="form-warning">
                {t.importDialog.csvCurrencyWarning(csvResult.currencies.join(', '), plan.goal.currency)}
              </p>
            )}
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              {t.importDialog.csvMergeConfirm(csvResult.entries.length, overlap)}
            </label>
            {!session && <p className="form-warning">{t.importDialog.sampleWarning}</p>}
          </>
        )}
        <FormError error={error} />
        <div className="modal-actions">
          <button className="button secondary" disabled={busy} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            className="button primary"
            disabled={!ready || busy}
            onClick={async () => {
              try {
                if (source === 'json' && candidate) {
                  await onSave(candidate)
                  onClose()
                } else if (source === 'csv' && csvResult) {
                  await onSave({ ...plan, entries: mergeEntries(plan.entries, csvResult.entries) })
                  onClose()
                }
              } catch (problem) {
                setError(message(problem))
              }
            }}
          >
            <Upload size={16} />
            {busy ? t.importDialog.submitBusy : source === 'json' ? t.importDialog.submit : t.importDialog.submitCsv}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function ConfirmDialog({
  title,
  children,
  onConfirm,
  onClose,
  busy,
}: {
  title: string
  children: ReactNode
  onConfirm: () => Promise<void>
  onClose: () => void
  busy: boolean
}) {
  const { t } = useI18n()
  const message = genericError(t)
  const [error, setError] = useState('')
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <div className="confirm-body">{children}</div>
      <FormError error={error} />
      <div className="modal-actions">
        <button className="button secondary" disabled={busy} onClick={onClose}>
          {t.common.cancel}
        </button>
        <button
          className="button danger"
          disabled={busy}
          onClick={async () => {
            try {
              await onConfirm()
              onClose()
            } catch (problem) {
              setError(message(problem))
            }
          }}
        >
          {busy ? t.confirmDialog.submitBusy : t.confirmDialog.submit}
        </button>
      </div>
    </Modal>
  )
}
