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
import { PreferencesBar } from './components/Preferences'
import { demoPlan, formatMoney, planSchema, type Entry, type Plan } from './lib/finance'
import { forgetDevice, restoreRememberedSession, saveVault, type Session } from './lib/vault'
import { useI18n } from './lib/i18n'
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

// Set only when this tab's session idle-locks, so a reload can't silently
// bypass that walk-away protection by re-running the remembered-device
// auto-unlock. Cleared when the browser/tab session ends, so a genuinely
// new visit still unlocks automatically.
const idleLockedKey = 'homestead:idle-locked'
function idleLockActive() {
  try {
    return sessionStorage.getItem(idleLockedKey) === '1'
  } catch {
    return false
  }
}

function twoLines(text: string) {
  const [first, second] = text.split('\n')
  return (
    <>
      {first}
      <br />
      {second}
    </>
  )
}

function App() {
  const { t, intlLocale } = useI18n()
  const [plan, setPlan] = useState<Plan>(demoPlan)
  const [session, setSession] = useState<Session | null>(null)
  const [locked, setLocked] = useState(() => !!rememberedUsername())
  const [checkingDevice, setCheckingDevice] = useState(() => !idleLockActive())
  const [view, setView] = useState<View>('overview')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [selectedEntry, setSelectedEntry] = useState<Entry | undefined>()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const saveInProgress = useRef(false)
  const epoch = useRef(0)
  const sample = !session

  const lock = (reason: 'manual' | 'idle' = 'manual') => {
    epoch.current += 1
    setSession(null)
    setPlan(demoPlan())
    setLocked(true)
    setDialog(null)
    setSelectedEntry(undefined)
    setToast('')
    setMenuOpen(false)
    if (reason === 'manual') {
      void forgetDevice()
    } else {
      try {
        sessionStorage.setItem(idleLockedKey, '1')
      } catch {
        // Storage unavailable; the remembered device may auto-unlock on reload.
      }
    }
  }
  const lockOnIdle = useEffectEvent(() => lock('idle'))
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
      ? t.app.titleLocked
      : t.app.titleView(
          view === 'overview' ? t.nav.overview : view === 'history' ? t.nav.history : t.nav.mortgage,
        )
  }, [view, locked, t])

  const commit = async (next: Plan) => {
    if (saveInProgress.current) throw new Error(t.app.saveInProgress)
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
            ? t.app.toastSyncedSaved
            : t.app.toastSaved
          : t.app.toastSampleUpdated,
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
    setToast(t.app.toastUnlocked)
  }
  const demo = () => {
    epoch.current += 1
    setPlan(demoPlan())
    setSession(null)
    setLocked(false)
    setDialog(null)
  }
  const finishDeviceCheck = useEffectEvent(
    (restored: { plan: Plan; session: Session } | null) => {
      if (restored) unlock(restored.plan, restored.session)
      setCheckingDevice(false)
    },
  )
  useEffect(() => {
    if (!checkingDevice) return
    let cancelled = false
    void restoreRememberedSession().then((restored) => {
      if (!cancelled) finishDeviceCheck(restored)
    })
    return () => {
      cancelled = true
    }
  }, [checkingDevice])
  const navigation = [
    { id: 'overview', label: t.nav.overview, icon: LayoutDashboard },
    { id: 'history', label: t.nav.history, icon: ChartNoAxesCombined },
    { id: 'mortgage', label: t.nav.mortgage, icon: House },
  ] as const

  if (checkingDevice)
    return (
      <div className="locked-page">
        <PreferencesBar />
        <div className="locked-brand">
          <span className="brand-symbol">
            <House size={22} strokeWidth={1.7} />
          </span>
          homestead<span className="brand-period">.</span>
        </div>
        <span className="locked-footer">{t.app.checkingDevice}</span>
      </div>
    )

  if (locked)
    return (
      <div className="locked-page">
        <PreferencesBar />
        <div className="locked-brand">
          <span className="brand-symbol">
            <House size={22} strokeWidth={1.7} />
          </span>
          homestead<span className="brand-period">.</span>
        </div>
        <AuthForm initialUsername={rememberedUsername()} onUnlock={unlock} onCancel={demo} />
        <span className="locked-footer">
          <ShieldCheck size={15} />
          {t.app.yourNumbersStayYours}.
        </span>
      </div>
    )

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {t.app.skipToContent}
      </a>
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label={t.nav.closeNavigation}
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label={t.nav.mainNavigation}>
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
            <strong>{t.app.workspaceName}</strong>
            <small>{t.app.workspaceSubtitle}</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <span className="nav-eyebrow">{t.app.financesEyebrow}</span>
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
          {t.nav.goalSettings}
        </button>
        <button className="nav-item" onClick={() => open('export')}>
          <ArrowDownToLine size={18} strokeWidth={1.7} />
          {t.nav.exportBackup}
        </button>
        <div className="sidebar-bottom">
          <div className="sidebar-message">
            <span className="message-icon">
              <Sparkles size={19} strokeWidth={1.5} />
            </span>
            <h3>{twoLines(t.app.sidebarMessageTitle)}</h3>
            <p>{twoLines(t.app.sidebarMessageBody)}</p>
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
            {t.nav.privacyInfo}
          </button>
          <div className="profile">
            <span className="avatar">
              {session ? session.username.slice(0, 2).toUpperCase() : 'JD'}
            </span>
            <div>
              <strong>{session?.username ?? t.app.sampleName}</strong>
              <span>{sample ? t.app.sampleAccount : t.app.privateAccount}</span>
            </div>
            <button
              className="icon-button"
              title={sample ? t.app.signInToVault : t.app.lockVault}
              aria-label={sample ? t.app.signInToVault : t.app.lockVault}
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
              aria-label={t.nav.openNavigation}
              title={t.nav.openNavigation}
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={20} />
            </button>
            <House size={15} />
            <span>{t.app.personalSpace}</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{navigation.find((item) => item.id === view)?.label}</strong>
          </div>
          <div className="topbar-actions">
            <button className="privacy-status" onClick={() => open(sample ? 'auth' : 'privacy')}>
              <ShieldCheck size={14} />
              {sample ? t.app.yourNumbersStayYours : t.app.encryptedAndPrivate}
            </button>
            <PreferencesBar fixed={false} />
          </div>
        </header>
        {sample && (
          <div className="demo-banner">
            <span>
              <span className="sample-badge">{t.app.sampleBadge}</span>
              <span>{t.app.demoBannerText}</span>
            </span>
            <button onClick={() => open('auth')}>
              {t.app.createPrivateSpace}
              <ArrowRight size={14} />
            </button>
          </div>
        )}
        <main id="main-content" className="main-content">
          <div className="page-heading">
            <div>
              <div className="page-eyebrow">{t.pageHeading.eyebrow}</div>
              <h1>
                {view === 'overview'
                  ? t.pageHeading.overviewTitle
                  : view === 'history'
                    ? t.pageHeading.historyTitle
                    : t.pageHeading.mortgageTitle}
              </h1>
              <p>
                {view === 'overview'
                  ? t.pageHeading.overviewSubtitle
                  : view === 'history'
                    ? t.pageHeading.historySubtitle
                    : t.pageHeading.mortgageSubtitle}
              </p>
            </div>
            <button
              className="button primary add-balance"
              disabled={busy}
              onClick={() => open('balance')}
            >
              <Plus size={17} />
              {t.app.addBalance}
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
          title={t.app.deleteBalanceTitle}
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
            {t.app.deleteBalanceBody(
              formatMoney(selectedEntry.balance, plan.goal.currency, false, intlLocale),
              selectedEntry.date,
            )}
          </p>
        </ConfirmDialog>
      )}
      {dialog === 'auth' && (
        <Modal title={t.app.yourPrivateSpace} onClose={close}>
          <AuthForm initialUsername={rememberedUsername()} onUnlock={unlock} onCancel={close} />
        </Modal>
      )}
      {dialog === 'privacy' && (
        <Modal title={t.privacy.title} onClose={close}>
          <div className="privacy-details">
            <ShieldCheck size={32} />
            <h3>{t.privacy.designTitle}</h3>
            <p>{t.privacy.designBody}</p>
            <h3>{t.privacy.vaultTitle}</h3>
            <p>{t.privacy.vaultBody}</p>
            <h3>{t.privacy.sessionTitle}</h3>
            <p>{t.privacy.sessionBody}</p>
            <h3>{t.privacy.projectionsTitle}</h3>
            <p>{t.privacy.projectionsBody}</p>
            <button className="button secondary" onClick={() => setDialog('export')}>
              <ArrowDownToLine size={16} />
              {t.nav.exportBackup}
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
            aria-label={t.app.dismissNotification}
            title={t.app.dismissNotification}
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
