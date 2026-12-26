import { ChevronDown, Plus } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { inputClass } from '../lib/styles'
import { measurePopover, popoverStyle, usePopoverDismiss, type PopoverPosition } from './popover'

export interface ComboboxOption {
  value: string
  /** Texto secundario a la derecha (p. ej. "3 envíos"). */
  hint?: string
  icon?: ReactNode
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Campo de texto con sugerencias (lista con el estilo de la web) que tambien admite valores nuevos.
 * - Al escribir, filtra las sugerencias (sin tildes ni mayusculas) manteniendo su orden.
 * - Si lo escrito no esta en la lista, ofrece "Añadir «…»" como primera opcion.
 * Teclado: flechas para moverse, Enter para elegir, Escape para cerrar la lista.
 */
export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  maxLength,
  newLabel = 'Añadir',
  'aria-label': ariaLabel,
}: {
  value: string
  onChange: (value: string) => void
  options: ComboboxOption[]
  placeholder?: string
  maxLength?: number
  /** Texto de la opcion para crear un valor nuevo ("Añadir «Andrea»"). */
  newLabel?: string
  'aria-label'?: string
}) {
  const id = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const open = position !== null

  const query = normalize(value)
  const matches = query ? options.filter((o) => normalize(o.value).includes(query)) : options
  const exact = options.some((o) => normalize(o.value) === query)
  // Primera fila: crear el valor escrito, si es nuevo
  const rows: { value: string; isNew: boolean; option?: ComboboxOption }[] = [
    ...(query && !exact ? [{ value: value.trim(), isNew: true }] : []),
    ...matches.map((o) => ({ value: o.value, isNew: false, option: o })),
  ]

  const measure = () => anchorRef.current && setPosition(measurePopover(anchorRef.current, { maxHeight: 264 }))

  function openList() {
    setActiveIndex(0)
    measure()
  }

  function close() {
    setPosition(null)
  }

  function choose(index: number) {
    const row = rows[index]
    if (row) onChange(row.value)
    close()
  }

  usePopoverDismiss(open, anchorRef, listRef, close, measure)

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return openList()
      const next = Math.max(0, Math.min(rows.length - 1, activeIndex + (e.key === 'ArrowDown' ? 1 : -1)))
      setActiveIndex(next)
      requestAnimationFrame(() => document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' }))
    } else if (e.key === 'Enter' && open && rows.length > 0) {
      // Elegir la sugerencia resaltada en lugar de enviar el formulario
      e.preventDefault()
      choose(activeIndex)
    } else if (e.key === 'Escape' && open) {
      // Que no cierre tambien el panel en el que esta el campo
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      close()
    }
  }

  return (
    <div ref={anchorRef} className="relative">
      <input
        ref={inputRef}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && rows.length > 0 ? `${id}-${activeIndex}` : undefined}
        autoComplete="off"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setActiveIndex(0)
          if (!open) measure()
        }}
        onFocus={() => !open && options.length > 0 && openList()}
        onClick={() => !open && openList()}
        onKeyDown={handleKeyDown}
        className={`${inputClass} pr-9 ${open && rows.length > 0 ? 'bg-slate-950/80 ring-primary-400/50' : ''}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={open ? 'Cerrar sugerencias' : 'Ver sugerencias'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          inputRef.current?.focus()
          if (open) close()
          else openList()
        }}
        className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-slate-500 hover:text-slate-200"
      >
        <ChevronDown className={`size-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        rows.length > 0 &&
        createPortal(
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={ariaLabel}
            className="fixed z-[70] animate-dropdown overflow-y-auto overscroll-contain rounded-xl bg-[#0f1524]/95 p-1 shadow-2xl ring-1 shadow-black/50 ring-white/10 backdrop-blur-xl"
            style={popoverStyle(position)}
          >
            {rows.map((row, i) => (
              <li
                key={`${row.isNew ? 'new' : 'opt'}-${row.value}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={!row.isNew && normalize(row.value) === query}
                // Sin quitar el foco al campo de texto
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => choose(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                  i === activeIndex ? 'bg-white/[0.07] text-white' : 'text-slate-300'
                }`}
              >
                {row.isNew ? (
                  <>
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary-500/20 text-primary-300">
                      <Plus className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {newLabel} <span className="font-semibold text-white">«{row.value}»</span>
                    </span>
                  </>
                ) : (
                  <>
                    {row.option?.icon && <span className="flex shrink-0 items-center">{row.option.icon}</span>}
                    <span className="min-w-0 flex-1 truncate">{row.value}</span>
                    {row.option?.hint && <span className="shrink-0 text-xs text-slate-500 tabular-nums">{row.option.hint}</span>}
                  </>
                )}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  )
}
