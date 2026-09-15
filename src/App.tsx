import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CircleHelp,
  House,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import {
  AuthForm,
  BalanceDialog,
  ConfirmDialog,
  ExportDialog,
  GoalDialog,
  ImportDialog,
} from './components/Dialogs'
import { History, Mortgage, Overview, ProjectionNote } from './components/Views'
import { Modal } from './components/ui'
import { demoPlan, formatMoney, planSchema, type Entry, type Plan } from './lib/finance'
import { saveVault, type Session } from './lib/vault'
import './App.css'

type View = 'overview' | 'history' | 'mortgage'
type Dialog = 'balance' | 'goal' | 'auth' | 'export' | 'import' | 'delete' | 'privacy' | null

function rememberedUsername() {
  try {
    return localStorage.getItem('homestead:last-user') ?? ''
  } catch {
    return ''
  }
}

function App() {
  const [plan, setPlan] = useState<Plan>(demoPlan)
  const [session, setSession] = useState<Session | null>(null)
  const [locked, setLocked] = useState(() => !!rememberedUsername())
  const [view, setView] = useState<View>('overview')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [selectedEntry, setSelectedEntry] = useState<Entry | undefined>()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const saveInProgress = useRef(false)
  const epoch = useRef(0)
  const sample = !session

  const lock = () => {
    epoch.current += 1
    setSession(null)
    setPlan(demoPlan())
    setLocked(true)
    setDialog(null)
    setSelectedEntry(undefined)
    setToast('')
    setMenuOpen(false)
  }
  const lockOnIdle = useEffectEvent(lock)
  useEffect(() => {
    if (!session) return
    let lastActivity = Date.now()
    let timer = window.setTimeout(() => lockOnIdle(), 600000)
    const activity = () => {
      if (Date.now() - lastActivity >= 600000) {
        lockOnIdle()
        return
      }
      lastActivity = Date.now()
      window.clearTimeout(timer)
      timer = window.setTimeout(() => lockOnIdle(), 600000)
    }
    const visibility = () => {
      if (!document.hidden && Date.now() - lastActivity >= 600000) lockOnIdle()
    }
    window.addEventListener('pointerdown', activity)
    window.addEventListener('keydown', activity)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', activity)
      window.removeEventListener('keydown', activity)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [session])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.title = locked
      ? 'Homestead | Private savings'
      : `Homestead | ${view === 'overview' ? 'Overview' : view === 'history' ? 'Savings history' : 'Mortgage planner'}`
  }, [view, locked])

  const commit = async (next: Plan) => {
    if (saveInProgress.current) throw new Error('A save is already in progress. Please try again.')
    const validated = planSchema.parse(next)
    const started = epoch.current
    saveInProgress.current = true
    setBusy(true)
    try {
      const result = session ? await saveVault(validated, session) : null
      if (started !== epoch.current) return
      setPlan(validated)
      setToast(
        session
          ? result?.synced
            ? 'Changes saved and synced to your other devices'
            : 'Changes saved to your encrypted vault'
          : 'Sample updated. Changes are not saved.',
      )
    } finally {
      saveInProgress.current = false
      setBusy(false)
    }
  }

  const open = (next: Dialog) => {
    setSelectedEntry(undefined)
    setDialog(next)
    setMenuOpen(false)
  }
  const edit = (entry: Entry) => {
    setSelectedEntry(entry)
    setDialog('balance')
  }
  const remove = (entry: Entry) => {
    setSelectedEntry(entry)
    setDialog('delete')
  }
  const close = () => setDialog(null)
  const navigate = (next: View) => {
    setView(next)
    setMenuOpen(false)
  }
  const unlock = (next: Plan, nextSession: Session) => {
    epoch.current += 1
    setPlan(next)
    setSession(nextSession)
    setLocked(false)
    setDialog(null)
    setView('overview')
    setToast('Your private vault is unlocked')
  }
  const demo = () => {
    epoch.current += 1
    setPlan(demoPlan())
    setSession(null)
    setLocked(false)
    setDialog(null)
  }
  const navigation = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'history', label: 'Savings history', icon: ChartNoAxesCombined },
    { id: 'mortgage', label: 'Mortgage planner', icon: House },
  ] as const

  if (locked)
    return (
      <div className="locked-page">
        <div className="locked-brand">
          <span className="brand-symbol">
            <House size={22} strokeWidth={1.7} />
          </span>
          homestead<span className="brand-period">.</span>
        </div>
        <AuthForm initialUsername={rememberedUsername()} onUnlock={unlock} onCancel={demo} />
        <span className="locked-footer">
          <ShieldCheck size={15} />
          Your numbers stay yours.
        </span>
      </div>
    )

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault()
            navigate('overview')
          }}
        >
          <span className="brand-symbol">
            <House size={22} strokeWidth={1.7} />
          </span>
          homestead<span className="brand-period">.</span>
        </a>
        <button className="workspace-picker" onClick={() => open('goal')}>
          <span className="workspace-symbol">
            <House size={16} />
          </span>
          <span>
            <strong>My personal space</strong>
            <small>One step closer</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <span className="nav-eyebrow">YOUR FINANCES</span>
        <nav>
          {navigation.map((item) => (
            <button
              key={item.id}
              aria-current={view === item.id ? 'page' : undefined}
              className={`nav-item ${view === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <item.icon size={18} strokeWidth={1.7} />
              {item.label}
              {view === item.id && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="nav-divider" />
        <button className="nav-item" onClick={() => open('goal')}>
          <Settings2 size={18} strokeWidth={1.7} />
          Goal settings
        </button>
        <button className="nav-item" onClick={() => open('export')}>
          <ArrowDownToLine size={18} strokeWidth={1.7} />
          Export & backup
        </button>
        <div className="sidebar-bottom">
          <div className="sidebar-message">
            <span className="message-icon">
              <Sparkles size={19} strokeWidth={1.5} />
            </span>
            <h3>
              Small steps.
              <br />A place of your own.
            </h3>
            <p>
              Every bit you save brings
              <br />
              your next chapter closer.
            </p>
            <div className="message-line">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          </div>
          <button className="nav-item privacy-nav" onClick={() => open('privacy')}>
            <CircleHelp size={18} strokeWidth={1.7} />
            Privacy & information
          </button>
          <div className="profile">
            <span className="avatar">
              {session ? session.username.slice(0, 2).toUpperCase() : 'JD'}
            </span>
            <div>
              <strong>{session?.username ?? 'Jamie Davis'}</strong>
              <span>{sample ? 'Sample account' : 'Private account'}</span>
            </div>
            <button
              className="icon-button"
              title={sample ? 'Sign in to your vault' : 'Lock your vault'}
              aria-label={sample ? 'Sign in to your vault' : 'Lock your vault'}
              disabled={busy}
              onClick={() => (sample ? open('auth') : lock())}
            >
              <LockKeyhole size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              title="Open navigation"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={20} />
            </button>
            <House size={15} />
            <span>Personal space</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{navigation.find((item) => item.id === view)?.label}</strong>
          </div>
          <button className="privacy-status" onClick={() => open(sample ? 'auth' : 'privacy')}>
            <ShieldCheck size={14} />
            {sample ? 'Your numbers stay yours' : 'Encrypted & private'}
          </button>
        </header>
        {sample && (
          <div className="demo-banner">
            <span>
              <span className="sample-badge">SAMPLE</span>
              <span>A little inspiration for your own savings journey.</span>
            </span>
            <button onClick={() => open('auth')}>
              Create your private space
              <ArrowRight size={14} />
            </button>
          </div>
        )}
        <main id="main-content" className="main-content">
          <div className="page-heading">
            <div>
              <div className="page-eyebrow">YOUR NEXT CHAPTER</div>
              <h1>
                {view === 'overview'
                  ? 'Closer to your own front door.'
                  : view === 'history'
                    ? 'Every step, accounted for.'
                    : 'Plan beyond the deposit.'}
              </h1>
              <p>
                {view === 'overview'
                  ? 'A little today. A place of your own tomorrow.'
                  : view === 'history'
                    ? 'Your savings journey, from the very first balance.'
                    : 'See what your future mortgage could look like.'}
              </p>
            </div>
            <button
              className="button primary add-balance"
              disabled={busy}
              onClick={() => open('balance')}
            >
              <Plus size={17} />
              Add balance
            </button>
          </div>
          {view === 'overview' && (
            <Overview
              plan={plan}
              onAdd={() => open('balance')}
              onEdit={edit}
              onDelete={remove}
              onGoal={() => open('goal')}
              onHistory={() => navigate('history')}
              onMortgage={() => navigate('mortgage')}
            />
          )}
          {view === 'history' && (
            <History
              plan={plan}
              onAdd={() => open('balance')}
              onEdit={edit}
              onDelete={remove}
              onImport={() => open('import')}
              onExport={() => open('export')}
            />
          )}
          {view === 'mortgage' && (
            <Mortgage
              key={`${plan.mortgage.interestRate}-${plan.mortgage.years}-${plan.mortgage.extraMonthly}`}
              plan={plan}
              onSave={commit}
              busy={busy}
            />
          )}
          {view === 'overview' && <ProjectionNote plan={plan} />}
        </main>
      </div>
      {dialog === 'balance' && (
        <BalanceDialog
          entry={selectedEntry}
          plan={plan}
          onSave={commit}
          onClose={close}
          busy={busy}
        />
      )}
      {dialog === 'goal' && <GoalDialog plan={plan} onSave={commit} onClose={close} busy={busy} />}
      {dialog === 'export' && <ExportDialog plan={plan} session={session} onClose={close} />}
      {dialog === 'import' && (
        <ImportDialog plan={plan} session={session} onSave={commit} onClose={close} busy={busy} />
      )}
      {dialog === 'delete' && selectedEntry && (
        <ConfirmDialog
          title="Delete this balance?"
          onClose={close}
          busy={busy}
          onConfirm={() =>
            commit({
              ...plan,
              entries: plan.entries.filter((entry) => entry.id !== selectedEntry.id),
            })
          }
        >
          <p>
            The {formatMoney(selectedEntry.balance, plan.goal.currency)} balance from{' '}
            {selectedEntry.date} will be removed. Your projections will be recalculated.
          </p>
        </ConfirmDialog>
      )}
      {dialog === 'auth' && (
        <Modal title="Your private space" onClose={close}>
          <AuthForm initialUsername={rememberedUsername()} onUnlock={unlock} onCancel={close} />
        </Modal>
      )}
      {dialog === 'privacy' && (
        <Modal title="Your numbers stay yours." onClose={close}>
          <div className="privacy-details">
            <ShieldCheck size={32} />
            <h3>Private by design. Local by default.</h3>
            <p>
              Your goal and balance history are encrypted with AES-256-GCM before being stored on
              this browser. Your password derives the encryption key using PBKDF2-SHA-256 with
              600,000 iterations. The password and decrypted plan are not saved.
            </p>
            <h3>Your vault, your responsibility</h3>
            <p>
              There is no server account or password reset. A username identifies a vault on this
              browser, or, if you set up a sync code under Export &amp; backup, the same vault
              kept in step across your devices. The server storing a synced vault only ever holds
              your already-encrypted data — never your password or a decrypted plan. Clearing
              browser storage (and any synced copy) without a backup loses your data. Download
              encrypted backups regularly.
            </p>
            <h3>While you're signed in</h3>
            <p>
              Your data is visible on this device until you lock the vault. It locks automatically
              after 10 minutes of inactivity. This does not protect against malware, compromised
              browser extensions, or someone using an unlocked session.
            </p>
            <h3>Projections, not promises</h3>
            <p>
              The deposit is your cash contribution, not the amount borrowed. Forecasts use net
              savings across your latest six months of recorded history, requiring at least three
              entries spanning 60 days. They do not account for inflation, returns, or fees.
              Mortgage results assume a fixed rate and are not financial advice.
            </p>
            <button className="button secondary" onClick={() => setDialog('export')}>
              <ArrowDownToLine size={16} />
              Export & backup
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            title="Dismiss notification"
            onClick={() => setToast('')}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

export default App
