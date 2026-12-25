import { ArrowDownRight, ArrowUpRight, CircleAlert, Inbox, X, type LucideIcon } from 'lucide-react'
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ApiError } from '../api/client'

// ---------- Botones ----------

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const variants: Record<Variant, string> = {
  primary: 'bg-primary-400 text-slate-950 hover:bg-primary-300 active:scale-[0.98]',
  secondary: 'bg-white/[0.04] text-slate-200 ring-1 ring-white/10 hover:bg-white/[0.08] active:scale-[0.98]',
  danger: 'bg-rose-500/90 text-white hover:bg-rose-500 active:scale-[0.98]',
  ghost: 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
}

export function Button({
  variant = 'primary',
  icon: Icon,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4.5 py-2.5 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {Icon && <Icon className="size-4" strokeWidth={2.25} />}
      {children}
    </button>
  )
}

/** Boton pequeño solo con icono (editar, borrar...). */
export function IconButton({
  icon: Icon,
  label,
  tone = 'default',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; tone?: 'default' | 'danger' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`grid size-8 place-items-center rounded-full text-slate-500 transition-colors hover:bg-white/5 ${
        tone === 'danger' ? 'hover:text-rose-400' : 'hover:text-slate-100'
      } ${className}`}
    >
      <Icon className="size-4" />
    </button>
  )
}

// ---------- Estructura ----------

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div>
        {eyebrow && <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-primary-300 uppercase">{eyebrow}</p>}
        <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">{title}</h1>
        {description && <p className="mt-3 max-w-xl text-sm text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Bloque de contenido sin caja: titulo pequeño en versalitas sobre una linea fina. */
export function Section({
  title,
  subtitle,
  actions,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`animate-rise border-t border-white/[0.07] pt-5 ${className}`}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xs font-semibold tracking-[0.16em] text-slate-300 uppercase">{title}</h2>
          {subtitle && <span className="text-xs text-slate-500">{subtitle}</span>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

// ---------- Cifras ----------

/**
 * Variacion respecto a un periodo anterior, con flecha y signo (no solo color).
 * `upIsGood`: si subir es bueno (ingresos, ahorro) o malo (gastos).
 */
export function Delta({ current, previous, upIsGood, label }: { current: number; previous: number; upIsGood: boolean; label: string }) {
  if (!previous) return <span className="text-xs text-slate-500">Sin datos de {label}</span>
  const change = ((current - previous) / Math.abs(previous)) * 100
  const flat = Math.abs(change) < 0.5
  const up = change > 0
  const good = up === upIsGood
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      {flat ? (
        <span className="text-slate-400">= igual que {label}</span>
      ) : (
        <>
          <span className={`inline-flex items-center gap-0.5 font-semibold ${good ? 'text-emerald-300' : 'text-rose-300'}`}>
            <Icon className="size-3.5" strokeWidth={2.5} />
            {Math.abs(change).toLocaleString('es-ES', { maximumFractionDigits: 0 })}%
          </span>
          <span className="text-slate-500">vs {label}</span>
        </>
      )}
    </span>
  )
}

/** Franja de indicadores separados por lineas verticales. */
export function KpiStrip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`grid animate-rise grid-cols-2 gap-y-6 border-t border-white/[0.07] pt-6 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:divide-x lg:divide-white/[0.07] ${className}`}
    >
      {children}
    </div>
  )
}

export function Kpi({
  label,
  value,
  marker,
  footer,
}: {
  label: string
  value: string
  /** Color de la marca que acompaña a la etiqueta (identifica la serie en los graficos). */
  marker?: string
  footer?: ReactNode
}) {
  return (
    <div className="px-0 lg:px-6 lg:first:pl-0">
      <p className="flex items-center gap-2 text-xs font-medium text-slate-400">
        {marker && <span className="size-2 rounded-full" style={{ backgroundColor: marker }} />}
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[1.75rem]">{value}</p>
      {footer && <div className="mt-1.5">{footer}</div>}
    </div>
  )
}

// ---------- Selectores ----------

/** Pestañas subrayadas (navegacion de nivel de pagina). */
export function Tabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="flex gap-6 border-b border-white/[0.07]" role="tablist">
      {options.map((o) => {
        const active = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`relative -mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors ${
              active ? 'border-primary-400 text-white' : 'border-transparent text-slate-500 hover:text-slate-200'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${active ? 'bg-primary-400/15 text-primary-200' : 'bg-white/5 text-slate-500'}`}>
                {o.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Selector compacto en forma de pastillas. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="inline-flex rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.07]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${
            value === o.value ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- Estados ----------

export function Loading({ className = 'h-40' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-white/[0.025] ${className}`} />
}

export function EmptyState({ title, children, icon: Icon = Inbox }: { title: string; children?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-white/[0.04] text-slate-500 ring-1 ring-white/[0.07]">
        <Icon className="size-5" />
      </span>
      <p className="font-medium text-slate-200">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  )
}

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null
  const message = error instanceof Error ? error.message : String(error)
  const fieldErrors = error instanceof ApiError ? Object.entries(error.fieldErrors) : []
  return (
    <div className="flex gap-3 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200 ring-1 ring-rose-500/20">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-rose-400" />
      <div>
        <p>{message}</p>
        {fieldErrors.length > 0 && (
          <ul className="mt-1 list-inside list-disc text-rose-300/90">
            {fieldErrors.map(([field, msg]) => (
              <li key={field}>
                <span className="font-medium">{field}</span>: {msg}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

// ---------- Formularios ----------

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{label}</span>
      {children}
    </label>
  )
}

// ---------- Modal ----------

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg animate-pop-in rounded-3xl bg-[#0c111c] shadow-2xl shadow-black/60 ring-1 ring-white/10"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-7 pt-6 pb-2">
          <h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2>
          <IconButton icon={X} label="Cerrar" onClick={onClose} />
        </div>
        <div className="px-7 pt-2 pb-7">{children}</div>
      </div>
    </div>
  )
}

/** Pie estandar de los formularios en modal. */
export function FormActions({ onCancel, saving, submitLabel = 'Guardar' }: { onCancel: () => void; saving: boolean; submitLabel?: string }) {
  return (
    <div className="mt-7 flex justify-end gap-2">
      <Button variant="ghost" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={saving}>
        {saving ? 'Guardando…' : submitLabel}
      </Button>
    </div>
  )
}
