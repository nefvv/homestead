import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useI18n } from '../lib/i18n'

export function Modal({
  title,
  subtitle,
  onClose,
  busy = false,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}) {
  const { t } = useI18n()
  const reference = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = reference.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={reference}
      className="modal"
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <div className="modal-heading">
        <div>
          <h2 id="modal-title">{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t.common.close}
          title={t.common.close}
          disabled={busy}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Progress({
  value,
  label,
  warm = false,
}: {
  value: number
  label: string
  warm?: boolean
}) {
  return (
    <div
      className={`progress-track ${warm ? 'warm' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
    >
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function FormError({ error }: { error: string }) {
  return error ? (
    <p className="form-error" role="alert">
      {error}
    </p>
  ) : null
}
