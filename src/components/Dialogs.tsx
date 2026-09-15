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
  parseImport,
  planSchema,
  today,
  type Entry,
  type Plan,
} from '../lib/finance'
import {
  createSession,
  decryptVault,
  encryptPlan,
  getSyncToken,
  resolveVault,
  saveVault,
  setSyncToken,
  type Session,
} from '../lib/vault'
import { FormError, Modal } from './ui'

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.'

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
  const [date, setDate] = useState(entry?.date ?? today())
  const [balance, setBalance] = useState(entry ? String(entry.balance) : '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [error, setError] = useState('')
  return (
    <Modal
      title={entry ? 'Edit balance' : 'A little closer to home.'}
      subtitle={entry ? 'Update a balance from your history.' : 'Add your total savings balance.'}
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
              throw new Error(
                'A balance already exists for this date. Edit that entry or choose another date.',
              )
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
          Total savings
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
          Date
          <input
            required
            type="date"
            max={today()}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label>
          Note <span className="optional">Optional</span>
          <input
            maxLength={250}
            placeholder="A payday, a bonus, a milestone..."
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <FormError error={error} />
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? 'Saving...' : entry ? 'Save changes' : 'Add balance'}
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
  const [goal, setGoal] = useState(plan.goal)
  const [error, setError] = useState('')
  return (
    <Modal
      title="Make it your goal."
      subtitle="A place to call your own, at your own pace."
      onClose={onClose}
      busy={busy}
    >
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
          Goal name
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
            Purchase price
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
            Currency
            <select
              value={goal.currency}
              onChange={(event) =>
                setGoal({ ...goal, currency: event.target.value as Plan['goal']['currency'] })
              }
            >
              <option value="EUR">EUR - Euro</option>
              <option value="USD">USD - US Dollar</option>
              <option value="GBP">GBP - British Pound</option>
            </select>
          </label>
        </div>
        {goal.currency !== plan.goal.currency && (
          <p className="form-warning">
            Changing currency relabels existing amounts. It does not convert them.
          </p>
        )}
        <label className="deposit-label">
          Required cash deposit
          <div className="input-unit">
            <input
              aria-label="Required cash deposit percentage"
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
          aria-label="Deposit percentage slider"
          type="range"
          min="1"
          max="100"
          value={goal.depositPercent}
          onChange={(event) => setGoal({ ...goal, depositPercent: Number(event.target.value) })}
        />
        <div className="goal-breakdown">
          <div>
            <span>Your cash deposit</span>
            <strong>{formatMoney((goal.price * goal.depositPercent) / 100, goal.currency)}</strong>
          </div>
          <div>
            <span>Amount to borrow</span>
            <strong>
              {formatMoney(goal.price * (1 - goal.depositPercent / 100), goal.currency)}
            </strong>
          </div>
        </div>
        <FormError error={error} />
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? 'Saving...' : 'Save goal'}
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
  const [mode, setMode] = useState<'login' | 'create' | 'restore'>(
    initialUsername ? 'login' : 'create',
  )
  const [username, setUsername] = useState(initialUsername)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [backup, setBackup] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="auth-content">
      <span className="auth-symbol">
        <LockKeyhole size={25} />
      </span>
      <h2>
        {mode === 'create'
          ? 'A home for your plans.'
          : mode === 'restore'
            ? 'Bring your savings back.'
            : 'Welcome home.'}
      </h2>
      <p>
        {mode === 'create'
          ? 'Create your private savings vault.'
          : mode === 'restore'
            ? 'Restore an encrypted backup on this browser.'
            : 'Unlock your private savings vault.'}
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
            {value === 'login'
              ? 'Sign in'
              : value === 'create'
                ? 'Create account'
                : 'Restore backup'}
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
              if (!vault)
                throw new Error(
                  'No vault found for that username. Create an account or restore a backup.',
                )
              result = await decryptVault(username, password, vault)
            } else {
              if (await resolveVault(username))
                throw new Error(
                  'This username already has a vault. Sign in or use another username.',
                )
              if (mode === 'create') {
                if (password !== confirmation) throw new Error('The passwords do not match.')
                result = { plan: emptyPlan(), session: await createSession(username, password) }
              } else {
                if (!backup) throw new Error('Choose an encrypted backup file.')
                if (backup.size > 4_000_000)
                  throw new Error('The backup must be smaller than 4 MB.')
                result = await decryptVault(username, password, JSON.parse(await backup.text()))
              }
              await saveVault(result.plan, result.session)
            }
            localStorage.setItem('homestead:last-user', result.session.username)
            onUnlock(result.plan, result.session)
          } catch (problem) {
            setError(message(problem))
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Username
          <input
            autoFocus
            required
            autoComplete="username"
            pattern="[A-Za-z0-9_-]{3,32}"
            title="3-32 letters, numbers, underscores, or hyphens"
            minLength={3}
            maxLength={32}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label>
          {mode === 'restore' ? 'Backup password' : 'Password'}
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
            Confirm password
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
            Encrypted backup
            <input
              type="file"
              accept=".json,application/json"
              required
              onChange={(event) => setBackup(event.target.files?.[0] ?? null)}
            />
          </label>
        )}
        <FormError error={error} />
        <button className="button primary auth-submit" disabled={busy}>
          <KeyRound size={16} />
          {busy
            ? 'Securing your vault...'
            : mode === 'login'
              ? 'Unlock vault'
              : mode === 'restore'
                ? 'Restore vault'
                : 'Create private vault'}
        </button>
      </form>
      <div className="privacy-note">
        <ShieldCheck size={17} />
        <p>
          Encrypted on this browser. No cloud sync. Passwords cannot be reset; keep your password
          and encrypted backups safe.
        </p>
      </div>
      <button className="auth-cancel" disabled={busy} onClick={onCancel}>
        Continue with sample data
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
        setSyncStatus('Cloud sync turned off on this device.')
      } else if (session) {
        const { synced } = await saveVault(plan, session)
        setSyncStatus(
          synced
            ? 'Synced. Enter this same code on your other devices to keep them in step.'
            : 'Saved the code, but could not reach the sync server just now. It will retry on your next change.',
        )
      } else {
        setSyncStatus('Saved. Sign in to a private vault to start syncing.')
      }
    } catch (problem) {
      setError(message(problem))
    } finally {
      setSyncBusy(false)
    }
  }
  return (
    <Modal
      title="Your progress, to keep."
      subtitle="Export your goal, balance history, and mortgage assumptions."
      onClose={onClose}
      busy={busy}
    >
      <div className="export-options">
        <div>
          <span className="export-icon">
            <LockKeyhole size={22} />
          </span>
          <h3>Encrypted backup</h3>
          <p>Protected with your vault password. Restore it on another browser.</p>
          <button
            className="button primary"
            disabled={!session || busy}
            onClick={() => void exportFile(true)}
          >
            <Download size={16} />
            Download encrypted backup
          </button>
          {!session && <small>Available after creating a private vault.</small>}
        </div>
        <div>
          <span className="export-icon neutral">
            <FileJson size={22} />
          </span>
          <h3>Readable JSON</h3>
          <p>A portable file containing all of your financial data.</p>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={readable}
              onChange={(event) => setReadable(event.target.checked)}
            />
            I understand this file is not password-protected.
          </label>
          <button
            className="button secondary"
            disabled={!readable || busy}
            onClick={() => void exportFile(false)}
          >
            <Download size={16} />
            Download JSON
          </button>
        </div>
        <div>
          <span className="export-icon neutral">
            <RefreshCw size={22} />
          </span>
          <h3>Sync across your devices</h3>
          <p>
            Paste the same sync code here and on your other devices to keep one private vault up
            to date on all of them. Your password never leaves this device — only your already
            encrypted vault (the same bytes as the encrypted backup above) is stored for sync.
          </p>
          <div className="stack-form" style={{ marginBottom: 14 }}>
            <label>
              Sync code
              <input
                type="text"
                placeholder="Paste a sync code, or leave blank to turn sync off"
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
            {syncBusy ? 'Saving...' : 'Save sync code'}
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
  const [candidate, setCandidate] = useState<Plan | null>(null)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [filename, setFilename] = useState('')
  return (
    <Modal
      title="Bring your progress along."
      subtitle="Import a Homestead JSON data export."
      onClose={onClose}
      busy={busy}
    >
      <div className="stack-form">
        <label className="file-drop">
          <Upload size={26} />
          <strong>{filename || 'Choose a JSON file'}</strong>
          <span>Maximum file size: 2 MB</span>
          <input
            aria-label="Choose JSON data file"
            type="file"
            accept=".json,application/json"
            onChange={async (event) => {
              setError('')
              setCandidate(null)
              setConfirmed(false)
              const file = event.target.files?.[0]
              if (!file) return
              setFilename(file.name)
              try {
                if (file.size > 2_000_000) throw new Error('Choose a file smaller than 2 MB.')
                const text = await file.text()
                const parsed: unknown = JSON.parse(text)
                if (parsed && typeof parsed === 'object' && 'ciphertext' in parsed)
                  throw new Error(
                    'This is an encrypted backup. Lock the vault and choose Restore backup, using a new username to preserve your existing vault.',
                  )
                setCandidate(parseImport(text))
              } catch (problem) {
                setError(message(problem))
              }
            }}
          />
        </label>
        {candidate && (
          <>
            <div className="import-preview">
              <h3>{candidate.goal.name}</h3>
              <span>{candidate.entries.length} balances</span>
              <strong>{formatMoney(candidate.goal.price, candidate.goal.currency)} goal</strong>
            </div>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              Replace my current goal and all {plan.entries.length} balance entries.
            </label>
            {!session && (
              <p className="form-warning">
                Sample mode does not save your data. Create a private vault before importing
                sensitive information.
              </p>
            )}
          </>
        )}
        <FormError error={error} />
        <div className="modal-actions">
          <button className="button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            className="button primary"
            disabled={!candidate || !confirmed || busy}
            onClick={async () => {
              try {
                if (candidate) {
                  await onSave(candidate)
                  onClose()
                }
              } catch (problem) {
                setError(message(problem))
              }
            }}
          >
            <Upload size={16} />
            {busy ? 'Importing...' : 'Replace and import'}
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
  const [error, setError] = useState('')
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <div className="confirm-body">{children}</div>
      <FormError error={error} />
      <div className="modal-actions">
        <button className="button secondary" disabled={busy} onClick={onClose}>
          Cancel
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
          {busy ? 'Deleting...' : 'Delete balance'}
        </button>
      </div>
    </Modal>
  )
}
