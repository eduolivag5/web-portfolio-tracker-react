import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Transaction } from '../api/types'
import { formatMoney } from '../lib/format'
import { selectionTotal } from '../lib/groups'

/**
 * Barra flotante del modo seleccion: cuantos hay marcados, lo que suman y las acciones. En movil va encima de la
 * barra de navegacion; en PC, abajo en el centro del contenido.
 */
export function SelectionBar({ selected, onCancel, children }: { selected: Transaction[]; onCancel: () => void; children: ReactNode }) {
  const total = selectionTotal(selected)
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex animate-rise justify-center px-4 lg:bottom-6 lg:left-60">
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full bg-[#1c1c1f]/95 py-2 pr-2 pl-2 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.1] backdrop-blur-xl">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Salir de la selección"
          title="Salir de la selección"
          className="grid size-9 shrink-0 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <X className="size-4" />
        </button>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold text-white">
            {selected.length === 0 ? 'Toca para elegir' : `${selected.length} ${selected.length === 1 ? 'elegido' : 'elegidos'}`}
          </p>
          {selected.length > 0 && (
            <p className="truncate text-xs text-slate-400 tabular-nums">
              Suman {total < 0 ? '−' : total > 0 ? '+' : ''}
              {formatMoney(Math.abs(total))}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-1.5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Boton de accion de la barra de seleccion. */
export function SelectionAction({
  onClick,
  disabled,
  tone = 'primary',
  children,
}: {
  onClick: () => void
  disabled?: boolean
  tone?: 'primary' | 'neutral'
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-[background-color,opacity,transform] active:scale-[0.97] disabled:opacity-40 ${
        tone === 'primary' ? 'bg-primary-400 text-slate-950 hover:bg-primary-300' : 'bg-white/[0.08] text-slate-100 hover:bg-white/[0.12]'
      }`}
    >
      {children}
    </button>
  )
}
