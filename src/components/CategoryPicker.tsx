import { Check, ChevronDown, Tag, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Category } from '../api/types'
import { inputClass } from '../lib/styles'
import { categoryColor, tint } from '../lib/theme'
import CategoryIcon from './CategoryIcon'

/**
 * Selector de categoria: un campo como un desplegable que abre una hoja con todas las categorias en rejilla
 * (sube desde abajo en movil, centrada en PC), con iconos grandes para el dedo.
 */
export function CategoryPicker({
  categories,
  value,
  onChange,
  emptyText,
  'aria-label': ariaLabel = 'Categoría',
}: {
  categories: Category[]
  value: number | null
  onChange: (id: number | null) => void
  emptyText: string
  'aria-label'?: string
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  if (categories.length === 0) return <p className="py-2.5 text-sm text-slate-500">{emptyText}</p>

  const selected = categories.find((c) => c.id === value)
  const color = selected ? categoryColor(selected) : null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`${inputClass} flex items-center gap-2.5 text-left`}
      >
        <span
          className="-my-1 -ml-2 grid size-7 shrink-0 place-items-center rounded-lg"
          style={color ? { backgroundColor: tint(color, 0.2), color } : { backgroundColor: 'rgb(255 255 255 / 0.05)', color: '#64748b' }}
        >
          {selected ? <CategoryIcon name={selected.name} className="size-4" /> : <Tag className="size-4" />}
        </span>
        <span className={`min-w-0 flex-1 truncate ${selected ? 'text-slate-100' : 'text-slate-500'}`}>{selected?.name ?? 'Sin categoría'}</span>
        <ChevronDown className="size-4 shrink-0 text-slate-500" />
      </button>

      {open && (
        <CategorySheet
          categories={categories}
          value={value}
          onChoose={(id) => {
            onChange(id)
            setOpen(false)
          }}
          onClose={() => {
            setOpen(false)
            triggerRef.current?.focus()
          }}
        />
      )}
    </>
  )
}

/** Todas las categorias en rejilla. Escape, tocar fuera o la X la cierran sin cambiar nada. */
function CategorySheet({
  categories,
  value,
  onChoose,
  onClose,
}: {
  categories: Category[]
  value: number | null
  onChoose: (id: number | null) => void
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    // En document (antes que window): asi Escape cierra solo la hoja y no tambien el panel del formulario
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    const selected = panelRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    ;(selected ?? panelRef.current?.querySelector<HTMLElement>('button[data-tile]'))?.focus({ preventScroll: true })
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center sm:justify-center sm:p-6" onMouseDown={onClose}>
      <div aria-hidden className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-[2px]" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Elegir categoría"
        onMouseDown={(e) => e.stopPropagation()}
        className="relative flex max-h-[82vh] w-full animate-sheet-in flex-col rounded-t-3xl border-t border-white/10 bg-[#161618] shadow-2xl shadow-black/60 sm:max-w-md sm:animate-pop-in sm:rounded-3xl sm:border"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/15 sm:hidden" aria-hidden />
        <header className="flex shrink-0 items-center justify-between px-5 pt-3 pb-2 sm:pt-5">
          <h3 className="text-base font-semibold text-white">Categoría</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <X className="size-5" />
          </button>
        </header>
        <div className="grid grid-cols-3 gap-2 overflow-y-auto overscroll-contain px-4 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:grid-cols-4 sm:pb-5">
          {categories.map((c) => {
            const selected = c.id === value
            const color = categoryColor(c)
            return (
              <button
                key={c.id}
                data-tile
                type="button"
                aria-pressed={selected}
                onClick={() => onChoose(c.id)}
                className={`relative flex min-w-0 flex-col items-center gap-2 rounded-2xl px-1 py-3 transition-colors active:scale-[0.97] ${
                  selected ? '' : 'hover:bg-white/[0.04] focus-visible:bg-white/[0.04]'
                }`}
                style={selected ? { backgroundColor: tint(color, 0.14), boxShadow: `inset 0 0 0 1.5px ${tint(color, 0.6)}` } : undefined}
              >
                <span className="grid size-12 place-items-center rounded-full" style={{ backgroundColor: tint(color, 0.18), color }}>
                  <CategoryIcon name={c.name} className="size-[22px]" />
                </span>
                <span className={`w-full truncate text-center text-xs ${selected ? 'font-semibold text-white' : 'text-slate-300'}`}>{c.name}</span>
                {selected && (
                  <span className="absolute top-2 right-2 grid size-4 place-items-center rounded-full text-slate-950" style={{ backgroundColor: color }}>
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {value != null && (
          <div className="shrink-0 border-t border-white/[0.07] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3">
            <button type="button" onClick={() => onChoose(null)} className="w-full rounded-xl py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-white">
              Quitar categoría
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
